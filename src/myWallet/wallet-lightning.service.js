import {
  connect,
  defaultConfig,
  Network,
  Seed,
  ReceivePaymentMethod,
  SendPaymentMethod,
  SendPaymentMethod_Tags,
  PaymentRequest,
  InputType_Tags,
  SendPaymentOptions,
  OnchainConfirmationSpeed,
  MaxFee,
  Fee,
  PaymentStatus,
  AssetFilter,
} from '@breeztech/breez-sdk-spark-react-native';

import {IS_SANDBOX} from 'dok-wallet-blockchain-networks/config/config';
import {mkdir} from 'react-native-fs';
import {sha256, toUtf8Bytes} from 'ethers';
import {
  convertToSmallAmount,
  parseBalance,
} from 'dok-wallet-blockchain-networks/helper';
import {
  createPreparedPayments,
  isLightningRefusal,
} from 'dok-wallet-blockchain-networks/helper/preparedPayments';
import {
  alreadySentError,
  broadcastStep,
  isMaybeSent,
} from 'dok-wallet-blockchain-networks/helper/sendErrors';
import {captureError} from 'services/logger';
import {
  lightningStorageDir,
  registerLightningSessions,
} from 'myWallet/lightningSessions';

// Map keys must not be the mnemonic itself: a Map key is a live string that
// survives for the process lifetime. A SHA-256 of it is enough to tell
// wallets apart (same as web).
const sdkKeyOf = mnemonic => sha256(toUtf8Bytes(String(mnemonic ?? '')));

// Callers pass the wallet's phrase from the store, which is absent while the
// wallet is hidden or after sign-out. Such a call is refused: answering it
// with another wallet's connection would act on the wrong wallet.
export const LIGHTNING_NO_PHRASE_MESSAGE =
  'Lightning is not available: the recovery phrase of this wallet is not loaded.';
const LIGHTNING_SESSION_ENDED_MESSAGE =
  'Lightning connection closed: the session ended while it was opening.';

// Prepared (priced) payments, per wallet (sdkKeyOf), recipient and amount.
const preparedPayments = createPreparedPayments();
// Connected instances, keyed by sdkKeyOf(mnemonic). This is the single source
// of truth: never gate a lookup on a mutable "current instance" global, or a
// failed connect for one wallet makes the next call re-connect an already-live
// one.
const sdkMap = new Map();
// In-flight connects, keyed by sdkKeyOf(mnemonic). Keying matters: a single
// shared promise would hand wallet B the SDK of whichever wallet connected
// first.
const connectingMap = new Map();
// Every connect until it has finished, also after a disconnectAllLightning
// cleared connectingMap: each later sign-out waits for them too.
const opening = new Set();
// Counts disconnectAllLightning calls: a connect that started before one is
// closed again when it finishes instead of being kept.
let session = 0;

// A connect still opening when the session ends closes itself when it
// finishes. Sign-out and "delete all data" wait for that (at most this long,
// so a slow network cannot hold them), so nothing of it is left after them.
const OPENING_WAIT_MS = 10000;
const settleOpening = async () => {
  if (!opening.size) {
    return;
  }
  let timer;
  await Promise.race([
    Promise.allSettled([...opening]),
    new Promise(resolve => {
      timer = setTimeout(resolve, OPENING_WAIT_MS);
    }),
  ]);
  clearTimeout(timer);
};

const closeSdk = async sdk => {
  try {
    await sdk?.disconnect?.();
  } catch (error) {
    captureError(error, {
      level: 'warning',
      tags: {area: 'lightning', op: 'disconnect'},
    });
  }
};

/**
 * Closes every Lightning connection and forgets the prices asked with them
 * (sign-out, hiding a wallet, delete all data). The next call with a phrase
 * connects again.
 */
export const disconnectAllLightning = async () => {
  session += 1;
  const sdks = [...sdkMap.values()];
  sdkMap.clear();
  connectingMap.clear();
  preparedPayments.forgetPrices();
  await Promise.all([...sdks.map(closeSdk), settleOpening()]);
};
registerLightningSessions(disconnectAllLightning);

const commonConnectSdk = async mnemonic => {
  const workingDir = lightningStorageDir();
  const startedIn = session;
  let sdk;
  try {
    const network = IS_SANDBOX ? Network.Regtest : Network.Mainnet;
    let config = defaultConfig(network);
    config.apiKey = process.env.BREEZ_API_KEY;
    // Disable automatic claiming
    config.maxDepositClaimFee = undefined;
    await mkdir(workingDir, {NSURLIsExcludedFromBackupKey: true});
    if (startedIn !== session) {
      throw new Error(LIGHTNING_SESSION_ENDED_MESSAGE);
    }

    const seed = new Seed.Mnemonic({mnemonic});

    sdk = await connect({
      config,
      seed,
      storageDir: workingDir,
    });
  } catch (err) {
    if (startedIn !== session) {
      // Signed out (or a wallet hidden) meanwhile: nothing to report.
      throw err;
    }
    // Breez errors are UniFFI variants: the cause lives in .tag/.inner, which
    // a bare console.error drops -- leaving only "Error" with no message.
    console.error('❌ Connection error:', {
      name: err?.constructor?.name,
      message: err?.message,
      tag: err?.tag,
      inner: err?.inner,
      storageDir: workingDir,
      raw: JSON.stringify(err, Object.getOwnPropertyNames(err || {})),
    });
    // Deliberately no shared state cleared here: one wallet's failure must
    // not invalidate another wallet's working instance.
    throw err;
  }
  if (startedIn !== session) {
    // Signed out (or a wallet hidden) while this was connecting.
    await closeSdk(sdk);
    throw new Error(LIGHTNING_SESSION_ENDED_MESSAGE);
  }
  sdkMap.set(sdkKeyOf(mnemonic), sdk);
  return sdk;
};

async function connectToSdk(phrase) {
  const mnemonic = phrase;
  if (!mnemonic) {
    throw new Error(LIGHTNING_NO_PHRASE_MESSAGE);
  }
  const key = sdkKeyOf(mnemonic);
  const existing = sdkMap.get(key);
  if (existing) {
    return existing;
  }
  // Per mnemonic, so a concurrent connect for a DIFFERENT wallet is never
  // handed this wallet's in-flight promise.
  const inflight = connectingMap.get(key);
  if (inflight) {
    return inflight;
  }
  const promise = commonConnectSdk(mnemonic);
  connectingMap.set(key, promise);
  opening.add(promise);
  try {
    return await promise;
  } finally {
    opening.delete(promise);
    // Only this connect's own entry: after a disconnectAllLightning a newer
    // connect for the same wallet may be in the map.
    if (connectingMap.get(key) === promise) {
      connectingMap.delete(key);
    }
  }
}

async function prepareAndSendPayment(phrase, paymentRequest, amount) {
  try {
    const sdk = await connectToSdk(phrase);
    if (!sdk || !paymentRequest) {
      // Must throw, not return: the fee estimate is only reported as failed
      // when this rejects, and a bare `return` would leave prepareLightning
      // destructuring undefined.
      throw new Error('SDK not connected or no payment request');
    }
    const startedIn = session;
    const prepareResponse = await sdk.prepareSendPayment({
      // 0.23.0 changed `paymentRequest` from a string to the PaymentRequest
      // tagged union; a bare string has no `.tag`, so lowering it over the FFI
      // throws "Raw enum value doesn't match any cases" before the native call.
      paymentRequest: new PaymentRequest.Input({input: paymentRequest}),
      amount: BigInt(convertToSmallAmount(amount, 8)),
    });
    // A price of a connection that was closed meanwhile is not for the next one.
    if (startedIn === session) {
      preparedPayments.remember(
        sdkKeyOf(phrase),
        paymentRequest,
        amount,
        prepareResponse,
      );
    }
    if (
      prepareResponse.paymentMethod instanceof SendPaymentMethod.Bolt11Invoice
    ) {
      const lightningFee = prepareResponse.paymentMethod.inner.lightningFeeSats;
      const sparkFee = prepareResponse.paymentMethod.inner.sparkTransferFeeSats;

      return {
        lightningFee: lightningFee,
        sparkFee: sparkFee,
      };
    }
    if (
      prepareResponse.paymentMethod?.tag === SendPaymentMethod_Tags.SparkAddress
    ) {
      const feeSats = prepareResponse.paymentMethod.inner.fee;
      return {
        lightningFee: feeSats,
        sparkFee: '',
      };
    }
    if (
      prepareResponse.paymentMethod?.tag ===
      SendPaymentMethod_Tags.BitcoinAddress
    ) {
      const feeQuote = prepareResponse.paymentMethod.inner.feeQuote;
      const fastFeeSats =
        feeQuote.speedFast.userFeeSat + feeQuote.speedFast.l1BroadcastFeeSat;
      return {
        lightningFee: fastFeeSats,
        sparkFee: '',
      };
    }
    // No known payment method matched, so the payment cannot be priced. Never
    // fall through to an empty object: the estimate would look successful and
    // the Transfer screen would show a 0 fee instead of its error state.
    throw new Error(
      `Unsupported lightning payment method: ${prepareResponse.paymentMethod?.tag}`,
    );
  } catch (err) {
    console.error('Error preparing payment:', err);
    throw err;
  }
}

export const getLightningBalance = async phrase => {
  try {
    const sdk = await connectToSdk(phrase);
    const info = await sdk.getInfo({});
    return info.balanceSats;
  } catch (error) {
    console.log(error);
  }
};

export const isLightningAddressValid = async (address, phrase) => {
  try {
    const sdk = await connectToSdk(phrase);
    if (!sdk) {
      console.log('Error', 'SDK not connected or no payment request');
      return;
    }
    const input = await sdk.parse(address);
    if (input.tag === InputType_Tags.BitcoinAddress) {
      return true;
    } else if (input.tag === InputType_Tags.Bolt11Invoice) {
      return true;
    } else if (input.tag === InputType_Tags.SparkAddress) {
      return true;
    }
    return false;
  } catch (error) {
    console.log(error);
    return false;
  }
};

export const generateLightningInvoiceViaBolt11 = async phrase => {
  try {
    const sdk = await connectToSdk(phrase);
    if (!sdk) {
      console.log('Error', 'SDK not connected');
      return;
    }
    const response = await sdk.receivePayment({
      paymentMethod: new ReceivePaymentMethod.Bolt11Invoice({
        description: 'Payment',
      }),
    });
    return {
      address: response.paymentRequest,
      receiveFeeSats: response.fee,
    };
  } catch (error) {
    console.error('Error generating invoice:', error);
    console.log('Invoice Error', error.message);
  }
};

export const generateLightningSparkAddress = async phrase => {
  try {
    const sdk = await connectToSdk(phrase);
    if (!sdk) {
      console.log('Error', 'SDK not connected');
      return;
    }
    const response = await sdk.receivePayment({
      paymentMethod: new ReceivePaymentMethod.SparkAddress(),
    });

    return {
      address: response.paymentRequest,
      privateKey: null,
      publicKey: null,
      receiveFeeSats: response.fee,
    };
  } catch (error) {
    console.error('Error generating invoice:', error);
    console.log('Invoice Error', error.message);
  }
};

export const generateLightningInvoiceViaBitcoinAddress = async phrase => {
  try {
    const sdk = await connectToSdk(phrase);
    if (!sdk) {
      console.log('Error', 'SDK not connected');
      return;
    }
    const response = await sdk.receivePayment({
      paymentMethod: new ReceivePaymentMethod.BitcoinAddress(),
    });
    return {
      address: response.paymentRequest,
      receiveFeeSats: response.fee,
    };
  } catch (err) {
    console.error('Error generating invoice:', err);
    console.log('Invoice Error', err.message);
  }
};

export const prepareLightning = async (phrase, toAddress, amount) => {
  try {
    const {lightningFee} = await prepareAndSendPayment(
      phrase,
      toAddress,
      amount,
    );
    const fee = parseBalance(lightningFee, 8);
    return {
      fee: fee,
      estimateGas: 0,
      feesOptions: [],
    };
  } catch (error) {
    console.error('Error in bitcoin gas fee', error);
    throw error;
  }
};

// Bitcoin only: a Spark address also receives tokens, and their amount is not in
// satoshis.
const listBitcoinPayments = sdk =>
  sdk.listPayments({
    offset: undefined,
    limit: 20,
    assetFilter: new AssetFilter.Bitcoin(),
  });

// The payments the history knows. Without an answer: none.
const listPaymentIds = async sdk => {
  try {
    const {payments} = await listBitcoinPayments(sdk);
    return payments.map(({id}) => id);
  } catch (e) {
    console.warn('Lightning payments could not be listed', e);
    return [];
  }
};

// Sends the payment prepared for exactly this wallet, recipient and amount.
// When the estimate on file is for something else (the fee is re-estimated on
// a timer, and another wallet or amount may have been priced meanwhile) it is
// prepared again for what the user confirmed.
export const sendLightning = async (phrase, toAddress, amount) => {
  try {
    let options;
    const sdk = await connectToSdk(phrase);
    if (!sdk || !toAddress) {
      console.log('Error', 'SDK not connected or no payment request');
      return;
    }
    const payer = sdkKeyOf(phrase);
    let prepared = preparedPayments.find(payer, toAddress, amount);
    if (!prepared?.response) {
      await prepareAndSendPayment(phrase, toAddress, amount);
      prepared = preparedPayments.find(payer, toAddress, amount);
    }
    if (!prepared?.response) {
      // The connection was closed while this was prepared.
      throw new Error(LIGHTNING_SESSION_ENDED_MESSAGE);
    }
    const prepareSendResponse = prepared.response;

    if (
      prepareSendResponse.paymentMethod?.tag ===
      SendPaymentMethod_Tags.SparkAddress
    ) {
      console.log(
        `Fees: ${prepareSendResponse.paymentMethod.inner.fee} token base units`,
      );
    }
    if (
      prepareSendResponse.paymentMethod?.tag ===
      SendPaymentMethod_Tags.SparkInvoice
    ) {
      console.log(
        `Fees: ${prepareSendResponse.paymentMethod.inner.fee} token base units`,
      );
    }
    if (
      prepareSendResponse.paymentMethod?.tag ===
      SendPaymentMethod_Tags.BitcoinAddress
    ) {
      options = new SendPaymentOptions.BitcoinAddress({
        confirmationSpeed: OnchainConfirmationSpeed.Fast,
      });
    }

    // Send the token payment. The key is the same for every attempt at this
    // payment, so a repeat after an attempt that got no answer is the same
    // payment to the SDK, not a second one.
    const isRepeat = prepared.openTries > 0;
    const knownIds = isRepeat ? await listPaymentIds(sdk) : [];
    preparedPayments.startTry(payer, toAddress, amount);
    const sendResponse = await broadcastStep(
      () =>
        sdk.sendPayment({
          prepareResponse: prepareSendResponse,
          options,
          idempotencyKey: prepared.idempotencyKey,
        }),
      // After an attempt without an answer a refusal says nothing about that
      // one: it may be what took the money.
      e => isLightningRefusal(e) && !isRepeat,
    ).catch(e => {
      if (!isMaybeSent(e)) {
        preparedPayments.endRefusedTry(payer, toAddress, amount);
      }
      throw e;
    });
    preparedPayments.forget(payer, toAddress, amount);
    const payment = sendResponse.payment;
    // An answer, not a lost one: the SDK says this payment failed. Reported
    // now rather than as sent; a retry is a new payment (new key).
    if (payment?.status === PaymentStatus.Failed) {
      throw new Error('The Lightning payment failed. Please try again.');
    }
    // The payment of an earlier try, already in the history: nothing new was
    // paid, and the next press is a new payment.
    if (knownIds.includes(payment?.id)) {
      throw alreadySentError(payment.id);
    }
    return payment.id;
  } catch (error) {
    console.error('Error:  ', error);
    throw error;
  }
};

export const waitForLightningConfirmation = async (phrase, txData) => {
  const sdk = await connectToSdk(phrase);

  if (!sdk) {
    console.error('Error', 'SDK not connected');
    return;
  }
  const {transaction, interval, retries} = txData || {};

  if (!transaction) {
    console.error('No transaction id found for bitcoin lightning');
    return null;
  }
  return new Promise(resolve => {
    let numberOfRetries = 0;
    let timer = setInterval(async () => {
      try {
        numberOfRetries += 1;
        const response = await sdk.getPayment({
          paymentId: transaction,
        });
        const status = response.payment.status;
        if (status === PaymentStatus.Completed) {
          clearInterval(timer);
          resolve(response);
        } else if (status === PaymentStatus.Failed) {
          clearInterval(timer);
          resolve({status: 'failed'});
        } else if (numberOfRetries >= retries) {
          clearInterval(timer);
          resolve('pending');
        }
      } catch (e) {
        // The payment is out: one lost answer is asked for again.
        console.error('Error in get transaction for lightning chain', e);
        if (numberOfRetries >= retries) {
          clearInterval(timer);
          resolve('pending');
        }
      }
    }, interval);
  });
};

const PAYMENT_STATUSES = {
  [PaymentStatus.Completed]: 'SUCCESS',
  [PaymentStatus.Failed]: 'FAILED',
};
const readPaymentStatus = payment =>
  PAYMENT_STATUSES[payment?.status] ?? 'Pending';

export const getLightningTransactions = async phrase => {
  try {
    const sdk = await connectToSdk(phrase);
    if (!sdk) return;
    const response = await listBitcoinPayments(sdk);
    let address;
    if (response.payments.length) {
      const response2 = await sdk.receivePayment({
        paymentMethod: new ReceivePaymentMethod.SparkAddress(),
      });
      address = response2.paymentRequest;
    }

    const transactions = response.payments;
    if (Array.isArray(transactions)) {
      return transactions.map(item => {
        return {
          amount: item.amount,
          // The page asks for the payment by this id.
          link: item.id,
          url: null,
          status: readPaymentStatus(item),
          date: Number(item?.timestamp) * 1000,
          from: item.paymentType === 1 ? null : address,
          to: item.paymentType === 1 ? address : null,
          paymentType: item.paymentType,
          totalCourse: '0$',
          transactionType: 'regular',
        };
      });
    }
    return [];
  } catch (error) {
    console.error(`error getting transactions for bitcoin lightning ${error}`);
    return null;
  }
};

export const getLightningTransaction = async (phrase, txHash) => {
  try {
    const sdk = await connectToSdk(phrase);
    if (!sdk || !txHash) return null;
    const response = await sdk.getPayment({paymentId: txHash});
    const item = response?.payment;
    if (!item) return null;

    // The page keeps the rest of the row it was opened with.
    return {
      data: {isStatusOnly: true, link: txHash, status: readPaymentStatus(item)},
    };
  } catch (error) {
    console.error(
      `error getting transaction by hash for bitcoin lightning ${error}`,
    );
    return null;
  }
};

export const claimOnchainDeposit = async phrase => {
  try {
    const sdk = await connectToSdk(phrase);
    if (!sdk) {
      throw new Error('SDK not connected');
    }
    const request = {};
    const result = [];
    const response = await sdk.listUnclaimedDeposits(request);
    for (const deposit of response.deposits) {
      // claimError is optional, and only its MaxDepositClaimFeeExceeded
      // variant carries requiredFeeSats; one deposit without it must not
      // empty the whole list.
      const requiredFeeRate =
        deposit.claimError?.inner?.requiredFeeSats ?? BigInt(0);

      const amountReceive = deposit.amountSats - requiredFeeRate;
      result.push({
        txid: deposit.txid,
        vout: deposit.vout,
        amount: parseBalance(deposit.amountSats, 8),
        fees: parseBalance(requiredFeeRate, 8),
        receivedAmount: parseBalance(amountReceive, 8),
      });
    }
    return result;
  } catch (error) {
    console.error(`error getting deposits for bitcoin lightning ${error}`);
    throw error;
  }
};

export const approveClaimDepositRequest = async (phrase, txData) => {
  try {
    const {txid, vout, fees} = txData || {};
    const sdk = await connectToSdk(phrase);
    if (!sdk) return;

    const claimRequest = {
      txid: txid,
      vout: vout,
      // The fee the user agreed to, as a fixed amount in sats (not a rate).
      maxFee: new MaxFee.Fixed({
        amount: BigInt(convertToSmallAmount(fees, 8)),
      }),
    };
    await sdk.claimDeposit(claimRequest);
    return true;
  } catch (error) {
    console.error(
      `error approving deposit request for bitcoin lightning ${error}`,
    );
    return false;
  }
};

export const refundClaimRequest = async (phrase, txData) => {
  try {
    const {txid, vout, destinationAddress} = txData || {};
    const sdk = await connectToSdk(phrase);
    if (!sdk) return;
    const recommendedFees = await sdk.recommendedFees();
    const fee = new Fee.Rate({satPerVbyte: recommendedFees.halfHourFee});
    const request = {
      txid,
      vout,
      destinationAddress,
      fee,
    };
    await sdk.refundDeposit(request);
    return true;
  } catch (error) {
    console.log(JSON.stringify(error));
    console.error(`error refund transactions for bitcoin lightning ${error}`);
    return false;
  }
};
