# WalletConnect request screen redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the long, hard-to-read WalletConnect request screen (mobile and web) with a Trust Wallet–style screen: a title, an Assets card showing balance changes simulated on our own RPC nodes, a Details card with Show more, a Network fee card, a Raw transaction view, and Advanced fees (fees and nonce only) for EVM transactions.

**Architecture:** All decisions are made in pure, platform-free submodule helpers: a simulation parser, a view model, and fee-override validation. Both apps render the same view model with their own components. Simulation runs only on display and never changes what is signed, the risk level, or the digest check. Fee overrides are merged into the store-rebuilt transaction only after the digest check.

**Tech Stack:** React Native 0.86 / React 19 (mobile), Next.js + MUI (web), Redux Toolkit, ethers v6, @solana/web3.js 1.98, TronWeb, BigNumber.js, Jest 29.

**Spec:** `docs/superpowers/specs/2026-12-15-walletconnect-request-redesign-design.md`. The section "Decisions after approval" overrides the body where they differ.

## Global Constraints

- **What gets signed never changes because of a preview.** The simulation is display only. `reviewedTxDigest` and `reviewedRequestId` are still computed from the dApp's request. The thunk's digest check (`walletsSlice.walletConnect`, ~line 1537) is unchanged, and fee overrides are merged after it.
- **Risk rules are unchanged.** Levels, reasons, the "I understand" tick and `blocked` stay exactly as the existing reviews produce them. The one copy change is the unknown-call reason when a preview is ready (Task 3).
- **No changes to the existing review helpers' outputs** (`evmTxReview`, `evmTypedDataReview`, `walletConnectRequestReview`, the per-chain reviews). New exports of existing internal functions are allowed.
- **The submodule stays platform-free.** No `react-native`, MUI or DOM imports, and no platform branches. Every submodule change must work in both apps.
- **No new npm dependencies.**
- **Simulation is read-only.** It needs no keys and no signing, uses the RPC URLs the chain already uses, and calls no paid service. The limit is 8 s; Confirm is never disabled while it runs.
- **Logging goes through `services/logger` only.** Log the chain, method and outcome (`ready` / `unavailable` / `failed` / `reverted`). Never log addresses, amounts or calldata.
- **Colours** come from `ThemeContext` on mobile and the existing CSS variables/classes on web. Check DOK and KIML in light and dark mode.
- **Branch and commits:** all work is on `divyang/security-fixes-dec` in the submodule, mobile and web.
  - Per batch: commit and push the submodule first, then pin that same commit in both apps and push them. No pull requests.
  - End commit messages with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Fixed copy:**
  - Assets loading: "Checking what this transaction does…"
  - No preview on the chain: "Preview not available on this network"
  - Timeout or node error: "Preview not available right now"
  - Simulated failure: "This transaction would fail. You would still pay the network fee."
  - Nothing moves: "No balance changes"
  - Total row: "Balance change"
  - Buttons and links: "Show more" / "Show less", "Raw transaction", "Copy", "Confirm", "Advanced", "Save"
  - Unknown-call reason with a preview: "The wallet could not read this call. The balance changes above come from a simulation; check them before you approve."
  - Fallback note (no preview, items read from the request): "From the request, not simulated. Other tokens may also move."
  - Retry link: "Try again"

## Review Focus

1. **A slow node, or a node without the method (user requirement, 15 Dec: "handle the case where simulate is not working").** Confirm stays usable throughout. The Assets card falls back to what the request itself says (`fallbackItems`), marked as not simulated. A timeout or node error offers "Try again". The risk banner and tick are unchanged. Tests: Task 2 (timeout → `failed` within 8 s; error answer for the whole request → `failed`, not `reverted`) and Task 3 (fallback items per state; `assets.state` never changes `needsAcknowledgement` or `blocked`).
2. **A new request arrives while the previous one is still simulating.** The old result must not be shown on the new request. Test: Task 3 ignores a simulation whose `requestId` differs from the request's id.
3. **A token claiming a known symbol from an unknown contract** (spoofed "USDT"). It must not get our icon or a verified look, and it must be labelled unverified. Test: Task 3.
4. **Amounts that break formatting:** the 2^256−1 approval, 0-decimal tokens, 1 wei, and 30-digit raw values. Show "Unlimited", plain decimals and no exponent notation. Tests: Task 3.
5. **Solana token accounts created or closed in the same transaction** (no pre-state or no post-state), and Tron TRX received through a contract. Treat a missing side as zero. TRX from `internal_transactions` must count. Tests: Task 1, plus the live probe in Task 2.

---

## File map

| File | Responsibility |
|---|---|
| `dok-wallet-blockchain-networks/helper/walletConnectAssetChanges.js` (new) | Pure parsers: raw simulation result → net balance changes of the signing account |
| `dok-wallet-blockchain-networks/helper/__fixtures__/simulation/*.json` (new) | Recorded node answers used by the parser tests |
| `dok-wallet-blockchain-networks/cryptoChain/chains/{EVMChain,SolanaChain,TronChain}.js` | One read-only simulation call each; `estimateWalletConnectTx` also returns `nonce` (Task 6) |
| `dok-wallet-blockchain-networks/service/walletConnectSimulation.js` (new) | Picks the chain call by method, 8 s limit, token metadata for unknown contracts; the one place a vendor would plug in |
| `dok-wallet-blockchain-networks/helper/walletConnectRequestView.js` (new) | View model: title, assets, details (first / more), warning, raw, canEditFees |
| `dok-wallet-blockchain-networks/helper/walletConnectFeeOverrides.js` (new) | Validate and apply Advanced fee values |
| `dok-wallet-blockchain-networks/redux/wallets/walletsSelector.js` | `selectWalletConnectSignerCoins(sessionId)` |
| `dok-wallet-blockchain-networks/redux/wallets/walletsSlice.js` | `walletConnect` thunk accepts `feeOverrides` |
| `src/components/WalletConnectRequest/*` (mobile, new) | Cards and views rendering the view model |
| `src/components/WalletConnectTransactionModal.js` (mobile) | Container: keeps request snapshot, reviews, fee check, approve/reject, `ModalConfirmTransaction` |
| `src/components/AdvancedFeesSheet/index.js` (mobile) | Optional gas-limit input |
| `dokwallet_web/src/components/WalletConnectRequest/*` (web, new) | Same cards in MUI + module CSS |
| `dokwallet_web/src/components/WalletConnectTransactionModal/index.jsx` (web) | Same container role as on mobile |
| `dokwallet_web/src/components/AdvancedFeesSheet/index.jsx` (web) | Optional gas-limit input |

Test commands (run from `/Users/divyangkhatri/Developer/ReactNative/dokwallet_app`):
- Pure helper or `src/` test: `npx jest <path>`
- Solana chain test: `npx jest --config '{"testEnvironment":"node","testMatch":["**/<file>"]}'`
- Baseline before starting: run `npx jest 2>&1 | tail -5` once and save it to the scratchpad. The known failures are the 9 suites in memory `project_jest_setup_broken`.

---

## Batch 1 — submodule logic (Tasks 1–3)

### Task 1: Simulation parsers

**Files:**
- Create: `dok-wallet-blockchain-networks/helper/walletConnectAssetChanges.js`
- Create fixtures: `dok-wallet-blockchain-networks/helper/__fixtures__/simulation/{evm-bsc-usdt-transfer,evm-native-and-erc721,solana-usdc-transfer,solana-ata-create-close,tron-usdt-transfer,tron-internal-trx}.json`
- Modify: `dok-wallet-blockchain-networks/helper/tronTxReview.js` (export `toTronAddress`; no behaviour change)
- Test: `dok-wallet-blockchain-networks/helper/walletConnectAssetChanges.test.js`

**Interfaces:**
- Produces:
  - `Change = {asset: {type: 'native'|'erc20'|'erc721'|'erc1155'|'spl'|'trc20', contract: string|null, tokenId?: string, decimals?: number}, delta: string}`.
    - `delta` is a signed integer string in the smallest unit; zero changes are dropped.
    - `contract` is lowercase 0x for EVM, base58 for Tron and the mint for Solana.
  - `SimResult = {status: 'success'|'reverted', error: string|null, changes: Change[]}`
  - `parseEvmSimulation(result: object[], {account: string}): SimResult`. `result` is the eth_simulateV1 answer (`[{calls: [{status, logs, error?}]}]`). Any call with status `0x0` means `reverted`.
  - `parseSolanaSimulation(items: {err: any, pre: (AccountView|null)[], post: (AccountView|null)[], feeLamports: string|null}[], {account: string}): SimResult`
    - `AccountView = {address, lamports, owner, parsed}` from `jsonParsed`.
    - SOL delta = Σ(post − pre) of `account`, plus `feeLamports` added back when known, so the Assets card excludes the fee (the Fee card shows it).
    - Token deltas are by mint, for token accounts whose `parsed.info.owner === account`. A missing side counts as 0.
  - `parseTronSimulation(response: object|null, {account: string, transaction: object}): SimResult`
    - Outgoing TRX comes from `call_value`, `TransferContract.amount` and `TransferAssetContract` (asset type `native` / `trc10` → treat TRC-10 as `trc20` with `contract` = asset id).
    - TRC-20 changes come from `Transfer` logs (hex log address → base58 via `toTronAddress`).
    - Incoming TRX comes from `internal_transactions[*].callValueInfo` where `transferTo_address` is the account.
    - `response` is null for a plain TRX/TRC-10 transfer.

- [ ] **Step 1: Record the fixtures.**
  - Reuse the probe scripts in `/private/tmp/claude-501/s/502217398157/scratchpad/` (`probe.sh`, `chainprobe/sol.js`, `chainprobe/tron.js`). Save each raw node answer unchanged under the fixture names above.
  - `evm-native-and-erc721`: call eth_simulateV1 on `ethereum-rpc.publicnode.com` with one call that sends value and one ERC-721 `transferFrom` from a known holder.
  - `solana-ata-create-close`: take a real tx that creates the receiver's token account.
  - `tron-internal-trx`: simulate a SunSwap `swapExactTokensForETH` (token → TRX) from a holder with allowance. If `internal_transactions` is absent from TronGrid's answer, record that and write the TRX-in test against a hand-built fixture copying the documented field shape. Also add "TRX received from a contract is not shown on Tron" to the Task 3 `assets.note` for Tron.
- [ ] **Step 2: Write the failing tests.** Expected values:

```js
// evm-bsc-usdt-transfer, account = sender
expect(parseEvmSimulation(fx, {account: SENDER})).toEqual({
  status: 'success', error: null,
  changes: [{asset: {type: 'erc20', contract: '0x55d398326f99059ff775485246999027b3197955'}, delta: '-1000000000000000000'}],
});
// receiver's view of the same fixture: delta '1000000000000000000'
// native 0xeeee… synthetic log → {type: 'native', contract: null}
// ERC-721 (4 topics) → {type: 'erc721', contract, tokenId: '<id>'}, delta '-1'
// a call with status '0x0' → status 'reverted', error = call.error.message ?? 'reverted'
// solana-usdc-transfer with feeLamports '5000' → SOL delta '-1', USDC delta '-1000000' (decimals 6)
// solana-ata-create-close: receiver token account pre = null → treated as 0
// tron-usdt-transfer → trc20 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t', delta '-1000000'
// tron-internal-trx (account = transferTo) → native delta '+' from callValueInfo
// parseTronSimulation(null, {account, transaction: TransferContract amount 5}) → native '-5'
// parseEvmSimulation(undefined, …) and garbage input → {status: 'success', changes: []} never throws
```

- [ ] **Step 3: Run and see them fail.** Run `npx jest dok-wallet-blockchain-networks/helper/walletConnectAssetChanges.test.js`. Expected: FAIL (module not found).
- [ ] **Step 4: Implement the three parsers.** Use BigInt for all sums. Topic `0xddf252ad…` is ERC-20/721 Transfer, `0xc3d58168…` is ERC-1155 TransferSingle and `0x4a39dc06…` is TransferBatch. Compare addresses lowercase (EVM) or base58 (Tron).
- [ ] **Step 5: Run the tests and the existing Tron review test.** Run `npx jest dok-wallet-blockchain-networks/helper/walletConnectAssetChanges.test.js dok-wallet-blockchain-networks/helper/tronTxReview.test.js`. Expected: PASS.

### Task 2: Simulation calls and service

**Files:**
- Modify: `dok-wallet-blockchain-networks/cryptoChain/chains/EVMChain.js`, `SolanaChain.js`, `TronChain.js`
- Modify: `dok-wallet-blockchain-networks/helper/solanaTxReview.js` (export `decode` as `decodeSolanaWalletConnectTx`; no behaviour change)
- Create: `dok-wallet-blockchain-networks/service/walletConnectSimulation.js`
- Test: `dok-wallet-blockchain-networks/service/walletConnectSimulation.test.js`, `dok-wallet-blockchain-networks/cryptoChain/chains/EVMChain.simulate.test.js`

**Interfaces:**
- Consumes: Task 1 parsers.
- Produces:
  - `EVMChain(chain).simulateWalletConnectCalls({from: string, calls: {to, data, value}[]}): Promise<object[]|null>`
    - Sends `eth_simulateV1` with params `[{blockStateCalls: [{calls}], traceTransfers: true, validation: false}, 'latest']`.
    - Walks `allRpcUrls` directly, not `retryFunc`: no toast, no throw.
    - A URL that answers code -32601, or a message matching `/not (available|supported|found)|does not exist|method .*not/i`, is added to a module-level `Set` keyed `${chain}|${url}` and skipped from then on.
    - Returns null when no URL answers.
  - `SolanaChain().simulateWalletConnectTransactions({transactions: string[], account: string}): Promise<{err, pre, post, feeLamports}[]|null>`
    - Uses raw JSON-RPC `fetch` over the same RPC list (premium first) with `withRpcSessionFetch`, because web3.js rejects `accounts: jsonParsed`.
    - Addresses = the writable keys of the message: static keys, plus lookup-table keys resolved with `getAddressLookupTable`.
    - `pre` comes from `getMultipleAccounts(addresses, {encoding: 'jsonParsed'})`.
    - `post` comes from `simulateTransaction(tx, {encoding: 'base64', sigVerify: false, replaceRecentBlockhash: true, accounts: {encoding: 'jsonParsed', addresses}})`.
    - `feeLamports` comes from `getFeeForMessage`, or null.
  - `TronChain().simulateWalletConnectTransaction({transaction: object}): Promise<object|null>`
    - For `TriggerSmartContract`, POST `wallet/triggerconstantcontract` with `owner_address, contract_address, data, call_value` and the transaction's `visible` flag.
    - `TransferContract` / `TransferAssetContract` → `{}` (no call needed). Any other type → null.
  - `fetchWalletConnectSimulation({requestId, method, chainName, evmTx?, evmBatch?, signTypeData?, account, knownContracts: string[]}): Promise<Simulation>`
    - `Simulation = {requestId, state: 'ready'|'unavailable'|'failed', result: SimResult|null, tokenMeta: {[contract]: {symbol, name, decimals}}}`.
    - Methods: `eth_sendTransaction`, `eth_signTransaction` (from `evmTx`, the canonical tx from `reviewEvmWalletConnectTx`), `wallet_sendCalls` (from `evmBatch` = `reviewWalletSendCalls(...).batch`), the three Solana methods (`signTypeData` as `reviewSolanaRequest` takes it), and `tron_signTransaction` / `tron_sendTransaction`.
    - Any other method or chain → `unavailable` with no network call. A null from the chain → `unavailable`. Timeout (8 s) or a throw → `failed`.
    - A node error for the whole request (JSON-RPC `error`, HTTP 429/5xx, or an EVM answer without `calls`) moves on to the next URL; when every URL fails this way the result is `failed`, never `reverted`. `reverted` comes only from a per-call status `0x0`, a Solana `err` or Tron `result.result !== true` in an otherwise valid answer.
    - Logs `walletconnect.simulation` through `services/logger` with `{chain, method, state, status, ms}` only.
    - `tokenMeta`: the chain's existing `getContract({contractAddress})` (EVM, Tron) for up to 5 erc20/trc20 contracts not in `knownContracts`, each failure ignored.

- [ ] **Step 1: Write the failing service tests.** Mock the three chain modules:

```js
it('times out to failed after 8 s without blocking', async () => { /* fake timers; never-resolving chain call → state 'failed' at 8000 ms */ });
it('returns unavailable without a network call for personal_sign', ...);
it('returns unavailable when the chain answers null', ...);
it('carries requestId through', ...);
it('fetches metadata only for unknown contracts, max 5', ...);
it('treats a chain throw as failed, not reverted', ...);
it('logs chain, method, state and ms only', ...);
```

  And `EVMChain.simulate.test.js`: the first URL answers -32601, so the second is used; a second simulation call skips the first URL. Every URL fails → null, and no toast is shown.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement the three chain functions and the service.**
- [ ] **Step 4: Run the new tests, then the existing chain suites.** Run `npx jest dok-wallet-blockchain-networks/service/walletConnectSimulation.test.js dok-wallet-blockchain-networks/cryptoChain/chains/EVMChain.simulate.test.js dok-wallet-blockchain-networks/cryptoChain/chains/tronchain.test.js`, then the Solana suites with the node config. Expected: PASS; Solana is still 12/12 plus any new tests.
- [ ] **Step 5: Live probe (not committed).** Write a scratchpad script that calls `fetchWalletConnectSimulation` against mainnet for BSC USDT, Solana USDC and Tron USDT using the Task 1 holders. Expected: `state: 'ready'` and the same deltas as the fixtures. An Avalanche tx → `unavailable` within 8 s.

### Task 3: View model

**Files:**
- Create: `dok-wallet-blockchain-networks/helper/walletConnectRequestView.js`
- Modify: `dok-wallet-blockchain-networks/redux/wallets/walletsSelector.js`: add `selectWalletConnectSignerCoins(sessionId) => state => coins[]`. It returns the owning wallet's `coins` array reference unchanged (or `EMPTY_ARRAY`), found the same way as `selectWalletConnectSignerName`.
- Test: `dok-wallet-blockchain-networks/helper/walletConnectRequestView.test.js`

**Interfaces:**
- Consumes: `Simulation` (Task 2), the existing reviews, and `parseEvmTypedDataParam`.
- Produces: `buildWalletConnectRequestView(input): RequestView`

```
input = {
  requestId, method, chainId,
  nativeCoin,            // the session's walletData entry: {symbol, name, icon, chain_name, chain_display_name, chain_symbol, address, currencyRate, decimal}
  coins,                 // selectWalletConnectSignerCoins result (filter by chain_name inside)
  signerName, peer: {name, url, icon}, verifyContext,
  evmReview, batchReview, signReview, requestReview,   // as the modal computes them today
  signTypeData, transactionData,                       // raw request, for subject reading and raw view
  simulation,            // Simulation | undefined (undefined = still loading)
  fiatSymbol,            // e.g. '$', from currencySymbol[localCurrency]
}
RequestView = {
  title: string,
  assets: {state: 'loading'|'ready'|'unavailable'|'failed'|'none', items: AssetItem[], totalFiat: string|null, note: string|null, simulated: boolean, canRetry: boolean},
  details: {first: Row[], more: Row[]},
  calls: {title: string, details: {first: Row[], more: Row[]}}[],   // wallet_sendCalls only, else []
  warning: {level: 'none'|'warn'|'danger', reasons: string[]},
  needsAcknowledgement: boolean, blocked: boolean,
  raw: string,           // JSON.stringify(request params, null, 2) or the message text
  canEditFees: boolean,  // EVM eth_sendTransaction / eth_signTransaction with a tx
}
AssetItem = {direction: 'out'|'in', amount: string, symbol: string, name: string, icon: string|null, fiat: string|null, verified: boolean, isNft: boolean}
Row = {key: string, label: string, kind: 'text'|'address'|'amount'|'date'|'site'|'wallet'|'token', value: string, copy?: string, danger?: boolean, icon?: string|null, verified?: boolean}
```

Rules the tests pin down:
- **Title:**
  - `approve` / `permit` / `approveForAll` → "Approve"; `revoke` → "Remove approval"; `order` → "Sign order".
  - Other typed data → "Sign"; `personal_sign` / `eth_sign` / non-EVM message signing → "Sign message".
  - `nativeTransfer` / `erc20Transfer` → "Send"; `wallet_sendCalls` → "Batch transaction"; other transactions → "Transaction".
- **`details.first` order:** Site (peer name + host, verify state) → the subject rows (Spender / Operator / To, Token, Amount, Signature valid until / Allowance expires) → "From" (`signerName`, short address, copy = full address) → "Your balance" (when the subject token or native coin is in `coins`) → "Network" (`chain_display_name`).
- **`details.more`:** every other row from the review (gas limit, selector, method, site fee rows), in the review's order, then "Method" (`method`).
- **Subject reading:**
  - EVM tx: the token is `evmReview.tx.to` for approve/transfer, and the args come from `evmReview.decoded.args`.
  - Typed data: read it again through `parseEvmTypedDataParam` (token from `domain.verifyingContract`, Permit2 `details.token`). Raw amounts are formatted with the token's `decimal` from `coins`.
  - Unknown token: a short address with `verified: false` and no icon. The amount stays raw, followed by " (raw)".
  - An amount ≥ 2^128 or unreadable → "Unlimited" with `danger: true`. Dates are formatted like `describeTime` with `kind: 'date'`.
- **Non-EVM requests:** `requestReview.rows` go to `first` unchanged as `text` rows, except values matching the chain's address shape, which become `address` rows.
- **Assets:**
  - `simulation` undefined → `loading`. If `simulation.requestId !== requestId`, treat it as `loading`.
  - `ready`: one item per change, `out` for negative. `amount` = |delta| / 10^decimals as a plain decimal string (BigNumber `toFixed()`, trailing zeros trimmed, never exponent notation).
  - Metadata comes from `coins` by contract (case-insensitive, base58 for Tron), then `simulation.tokenMeta` (`verified: false`, no icon), then a short address.
  - The native coin uses `nativeCoin`. `fiat` is only for items whose coin has a `currencyRate`. `totalFiat` is only set when every item has fiat.
  - Status `reverted` → `note` = the failure copy and items = []. No changes → `note` = "No balance changes".
  - Methods with nothing to simulate (messages, typed data) → `none`.
  - **When simulation is not working** (`loading`, `unavailable`, `failed`): `items` = the fallback items read from the request itself, `simulated: false`, `note` = the state's copy plus, when there are fallback items, the fallback note. `canRetry` = `state === 'failed'`. Fallback items: EVM native `value` > 0 → out native; EVM `transfer(to, amount)` decoded on `tx.to` → out token; `wallet_sendCalls` → the same per call, summed per asset; Tron `TransferContract` → out TRX, `TriggerSmartContract` with `call_value` > 0 → out TRX, TRC-20 `transfer` (`readTronCallData`) → out token. Approvals and anything else add nothing (they are in Details). `totalFiat` is computed the same way as for simulated items. `ready` → `simulated: true`, `canRetry: false`.
- **Unknown-call reason:** when the state is `ready` and the EVM risk kind is `unknown`, replace the `UNDECODABLE_CALLDATA_WARNING` reason with the fixed copy from Global Constraints. The level is unchanged.
- **`needsAcknowledgement` and `blocked`** are exactly what the modal computes today: danger in any review, `requestReview.blocked`.

- [ ] **Step 1: Write the failing tests.** One `it` per rule above. Use these cases:
  - Permit2 single unlimited (title Approve, Spender first, Amount "Unlimited" danger, expiry date row, From = signer name, Network).
  - ERC-20 approve of a known coin (amount formatted with decimals, Your balance row).
  - USDT → BNB swap with a ready simulation (Assets −2 USDT / +0.004646 BNB, totalFiat set, unknown-call reason replaced, level still danger).
  - Native send; personal_sign (title Sign message, assets none).
  - Spoofed token: contract not in `coins`, tokenMeta symbol "USDT" → `verified: false`, icon null.
  - Simulation not working: an ERC-20 `transfer` with `unavailable` → one out item, `simulated: false`, note = "Preview not available on this network" + fallback note; the same with `failed` → `canRetry: true`; a native send while `loading` → one out item; an approve with `failed` → no items, note without the fallback sentence; a Tron TRC-20 transfer with `unavailable` → one out token item.
  - Amounts: 2^256−1, a 0-decimal token, 1 wei → "0.000000000000000001", and a 30-digit raw value with no "e+".
  - A simulation with another requestId → `loading`.
  - Loading never changes `needsAcknowledgement` / `blocked`.
  - A Solana review row with an address becomes an `address` row.
  - `wallet_sendCalls` → `calls.length === batch.calls.length`.
- [ ] **Step 2: Run and see them fail.** Run `npx jest dok-wallet-blockchain-networks/helper/walletConnectRequestView.test.js`.
- [ ] **Step 3: Implement `buildWalletConnectRequestView` and the selector.**
- [ ] **Step 4: Run the new test plus the existing review suites.** Run `npx jest dok-wallet-blockchain-networks/helper/walletConnectRequestView.test.js dok-wallet-blockchain-networks/helper/evmTxReview.test.js dok-wallet-blockchain-networks/helper/evmTypedDataReview.test.js`, plus `walletConnectRequestReview.test.js` with the node config. Expected: PASS, with the existing suites unchanged.
- [ ] **Step 5: Commit and push the submodule (Batch 1).**

```bash
cd dok-wallet-blockchain-networks
git add helper/walletConnectAssetChanges.js helper/walletConnectAssetChanges.test.js helper/__fixtures__/simulation helper/tronTxReview.js helper/solanaTxReview.js cryptoChain/chains/EVMChain.js cryptoChain/chains/EVMChain.simulate.test.js cryptoChain/chains/SolanaChain.js cryptoChain/chains/TronChain.js service/walletConnectSimulation.js service/walletConnectSimulation.test.js helper/walletConnectRequestView.js helper/walletConnectRequestView.test.js redux/wallets/walletsSelector.js
git commit -m "WalletConnect: transaction preview on our own nodes and a shared request view"
git push
```

## Batch 2 — new screens (Tasks 4–5)

### Task 4: Mobile screen

**Files:**
- Create: `src/components/WalletConnectRequest/{RequestHeader,RiskBanner,AssetsCard,DetailsCard,FeeCard,AcknowledgeRow,ConfirmBar,RawTransactionView,index}.js`
- Modify: `src/components/WalletConnectTransactionModal.js`
- Modify: `CLAUDE.md` (WalletConnect section: one paragraph on the view model and simulation)
- Test: `src/components/WalletConnectRequest/DetailsCard.test.js`, `src/components/WalletConnectRequest/AssetsCard.test.js`

**Interfaces:**
- Consumes:
  - `buildWalletConnectRequestView` and `fetchWalletConnectSimulation` (Batch 1).
  - `selectWalletConnectSignerCoins`.
- Produces: the components, with these props:
  - `RequestHeader({title, onClose, onAdvanced?})`: the ⚙ button is shown only when `onAdvanced` is given.
  - `RiskBanner({warning})`
  - `AssetsCard({assets, onRetry})`: shows the items and the note in all states; when `simulated` is false the items are drawn in the secondary text colour under the note; a "Try again" link when `assets.canRetry`.
  - `DetailsCard({details, onRaw?})`: Show more / Show less; `address` rows copy on tap; a "Raw transaction" link when `onRaw` is given.
  - `FeeCard({native, symbol, icon, fiat, note})`
  - `AcknowledgeRow({checked, onToggle})`
  - `ConfirmBar({disabled, onConfirm})`
  - `RawTransactionView({raw, onBack})`: the in-screen view, with Copy.

- [ ] **Step 1: Write the failing render tests** (react-test-renderer):
  - DetailsCard shows `first` rows only, and pressing "Show more" shows `more` with the label becoming "Show less".
  - A `danger` amount row uses `theme.error`.
  - AssetsCard renders the copy for `loading` / `unavailable` / `failed`, the `note`, and an `out` item prefixed "−" and an `in` item "+".
  - AssetsCard with `simulated: false` and items shows both the items and the note; with `canRetry` pressing "Try again" calls `onRetry`.
- [ ] **Step 2: Run them and see them fail.** Run `npx jest src/components/WalletConnectRequest`.
- [ ] **Step 3: Implement the components.**
- [ ] **Step 4: Rewire the modal so it renders, top to bottom:** header, RiskBanner, AssetsCard (transactions only), DetailsCard (or one per call for a batch), the existing message view inside a card for message signing, FeeCard, AcknowledgeRow (when `needsAcknowledgement`), ConfirmBar.
  - ✕ calls the existing reject path.
  - Start `fetchWalletConnectSimulation` in an effect keyed by the request id and a retry counter, and store the result in state with its `requestId`. `onRetry` clears the result (back to `loading`) and bumps the counter. A result that arrives after the modal closed or for another id is dropped.
  - The fee card takes the values the modal computes today (`finalTransactionFee`, the fiat amount, `chain_symbol`).
  - Remove the old blocks the new cards replace: the WalletConnect logo, the −value line, the Chain/Asset/From/To box, and `TxCalldataView` in the main flow. The raw data moves to `RawTransactionView`.
  - Keep: the request snapshot, `evmReview` / `feeEstimate` / `batchReview` / `signReview` / `requestReview`, `approveRequest` and its payload, `ModalConfirmTransaction`, BackHandler, and the busy guard.
- [ ] **Step 5: Run the tests and the bundle.** Run `npx jest src/components/WalletConnectRequest dok-wallet-blockchain-networks/redux/wallets/walletsSlice.walletConnect.test.js` (expected: PASS). Then run `npx react-native bundle --platform ios --dev false --entry-file index.js --bundle-output /private/tmp/claude-501/s/502217398157/scratchpad/wc.bundle` (expected: the bundle builds).
- [ ] **Step 6: Simulator check.**
  - Run the app (iOS simulator, DOK) and connect app.uniswap.org on BSC with the test wallet.
  - Check the Permit2 approve screen and a small USDT → BNB swap against the IMG_0215 / IMG_0217 screenshots, in light and dark.
  - An Avalanche request shows "Preview not available on this network" with the amount read from the request.
  - With the network off (airplane mode) the card shows "Preview not available right now", the amount from the request and "Try again"; Confirm still works.
  - ✕ rejects in the dApp. A danger request still needs the tick.
- [ ] **Step 7: Commit and push mobile, pinning the submodule.**

```bash
git add dok-wallet-blockchain-networks src/components/WalletConnectRequest src/components/WalletConnectTransactionModal.js CLAUDE.md docs/superpowers
git commit -m "WalletConnect: clearer request screen with balance preview"
git push
```

### Task 5: Web screen

**Files:**
- Create: `dokwallet_web/src/components/WalletConnectRequest/{RequestHeader,RiskBanner,AssetsCard,DetailsCard,FeeCard,AcknowledgeRow,ConfirmBar,RawTransactionView}.jsx` + `WalletConnectRequest.module.css`
- Modify: `dokwallet_web/src/components/WalletConnectTransactionModal/index.jsx` and its module CSS
- Modify: `dokwallet_web` submodule pin

**Interfaces:**
- Consumes: the same as Task 4, with the same component props.

- [ ] **Step 1: Pin the submodule.** Check out the Batch 1 commit in `dokwallet_web/dok-wallet-blockchain-networks`.
- [ ] **Step 2: Implement the components and rewire the modal.** Mirror Task 4 Step 4: keep the web container logic (request snapshot keyed by request id in `Sidebar`, reviews, approve payload, `ModalConfirmTransaction`).
- [ ] **Step 3: Build.** Run `cd /Users/divyangkhatri/Developer/React/dokwallet_web && npx next build --webpack`. Expected: the build succeeds.
- [ ] **Step 4: Browser check.** Run the dev server and connect app.uniswap.org on BSC. Check the same cases as Task 4 Step 6.
- [ ] **Step 5: Commit and push web.** Message: "WalletConnect: clearer request screen with balance preview".

## Batch 3 — Advanced fees (Tasks 6–8)

### Task 6: Fee overrides in the submodule

**Files:**
- Create: `dok-wallet-blockchain-networks/helper/walletConnectFeeOverrides.js`
- Modify: `dok-wallet-blockchain-networks/cryptoChain/chains/EVMChain.js` (`estimateWalletConnectTx` also returns `nonce`: the pending transaction count of `request.from` as a string, or null)
- Modify: `dok-wallet-blockchain-networks/service/walletConnectFee.js`: add `fetchEvmWalletConnectFeeDefaults({chain_name, tx})`. It is like `fetchEvmWalletConnectFeeEstimate` without the `isEvmFeeSetBySite` gate, has the same 6 s limit, and returns null on failure.
- Modify: `dok-wallet-blockchain-networks/redux/wallets/walletsSlice.js` (`walletConnect` thunk)
- Test: `dok-wallet-blockchain-networks/helper/walletConnectFeeOverrides.test.js`, plus new cases in `redux/wallets/walletsSlice.walletConnect.test.js`

**Interfaces:**
- Produces:
  - `validateWalletConnectFeeOverrides(overrides: object, tx: object): {gasLimit?, gasPrice?, maxFeePerGas?, maxPriorityFeePerGas?, nonce?}`
    - Returns hex quantities. On failure it throws `EvmWalletConnectTxError` with code -32602 and a message naming the field.
  - `applyWalletConnectFeeOverrides(tx: object, valid: object): object`
    - Returns a new tx; `from`, `to`, `data`, `value`, `chainId` and `type` are copied unchanged.
  - The approve payload gains an optional `feeOverrides`.
- Rules:
  - Allowed keys: exactly the five above. Values are decimal strings, hex strings or safe integers of non-negative integers.
  - `gasLimit` must be between 21000 and 30000000. `nonce` must be ≤ 2^64−2.
  - A tx with `gasPrice` or `type` 0/1 accepts only `gasPrice`.
  - A tx with `maxFeePerGas` or `type` 2 accepts only `maxFeePerGas` / `maxPriorityFeePerGas`.
  - A tx with no fee fields accepts one family, not both. `maxPriorityFeePerGas` must be ≤ `maxFeePerGas` when both are known.
  - `wallet_sendCalls` with overrides → error.
  - In the thunk, validate and apply after the digest check passes, on the store-rebuilt `canonicalTx`. Invalid → answer the dApp with error code 5000 "Fee settings not valid" and do not sign.

- [ ] **Step 1: Write the failing tests:**
  - Accepted legacy and EIP-1559 overrides.
  - An extra key (`to`) refused.
  - A negative value refused.
  - A family mismatch refused.
  - Gas limit 20999 refused.
  - Apply keeps `to`, `data` and `value` byte-identical.
  - Thunk: with a valid override the executor receives the overridden fields; with an invalid one the response is error 5000 and the executor is not called.
  - Thunk: the digest check still runs against the dApp's tx (a tampered request with overrides → "Request changed after review").
- [ ] **Step 2: Run and see them fail.**
- [ ] **Step 3: Implement the helper, the thunk change, the `nonce` field and `fetchEvmWalletConnectFeeDefaults`.**
- [ ] **Step 4: Run the tests.** Run `npx jest dok-wallet-blockchain-networks/helper/walletConnectFeeOverrides.test.js dok-wallet-blockchain-networks/redux/wallets/walletsSlice.walletConnect.test.js dok-wallet-blockchain-networks/helper/evmTxReview.test.js`. Expected: PASS.
- [ ] **Step 5: Commit and push the submodule.** Message: "WalletConnect: fee and nonce settings for dApp transactions".

### Task 7: Mobile Advanced sheet

**Files:**
- Modify: `src/components/AdvancedFeesSheet/index.js`: optional props `customGasLimit`, `onChangeCustomGasLimit`, `gasLimitPlaceholder`, `showGasLimit` (default `false`, so the Transfer screen is unchanged)
- Modify: `src/components/WalletConnectTransactionModal.js`
- Modify: the `dok-wallet-blockchain-networks` pin

- [ ] **Step 1: Wire it up.**
  - ⚙ (shown when `view.canEditFees`) opens `AdvancedFeesSheet` with `showGasLimit`.
  - The defaults come from `fetchEvmWalletConnectFeeDefaults`: presets as on Transfer, the nonce placeholder from `nonce`, and the gas limit from the tx or the estimate.
  - Save stores `feeOverrides` in modal state. The FeeCard shows "Custom", and its amount is recomputed from the overrides.
  - `approveRequest` passes `feeOverrides`. Invalid input uses the sheet's existing `customFeesError`, and Save stays disabled.
- [ ] **Step 2: Run the tests and the bundle.** Run `npx jest src/components dok-wallet-blockchain-networks/redux/wallets/walletsSlice.walletConnect.test.js` and the bundle command from Task 4. Expected: PASS and the bundle builds.
- [ ] **Step 3: Device check.**
  - On Sepolia, with a test dApp `eth_sendTransaction`, set the nonce and the priority fee, confirm, and check on the explorer that the sent tx carries them.
  - The receiver, amount and data are not editable anywhere.
  - The Transfer screen's Advanced sheet looks unchanged.
- [ ] **Step 4: Commit and push mobile.** Message: "WalletConnect: Advanced fee and nonce settings".

### Task 8: Web Advanced dialog

**Files:**
- Modify: `dokwallet_web/src/components/AdvancedFeesSheet/index.jsx` (the same optional gas-limit props as Task 7)
- Modify: `dokwallet_web/src/components/WalletConnectTransactionModal/index.jsx`
- Modify: the `dok-wallet-blockchain-networks` pin (same commit as Task 7)

- [ ] **Step 1: Wire it up like Task 7 Step 1.**
- [ ] **Step 2: Build and check.** Run `npx next build --webpack`, then repeat the Sepolia check in the browser.
- [ ] **Step 3: Commit and push web.** Message: "WalletConnect: Advanced fee and nonce settings".

---

## After all batches

- Full `npx jest` in mobile compared against the saved baseline: no new failures.
- Update memory `project_wc_request_redesign.md` with the commit hashes and what is still open (device QA on Android and KIML).
- Report to the user: what changed, what was checked on the simulator and in the browser, and what still needs a physical device.
