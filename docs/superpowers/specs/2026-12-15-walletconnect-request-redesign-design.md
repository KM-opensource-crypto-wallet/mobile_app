# WalletConnect request screen redesign (Trust Wallet / SafePal style)

## Context

Users find the WalletConnect request screen hard to understand. The user shared four Trust
Wallet screenshots (`~/Downloads/IMG_0215–0218.PNG`) as the target: an **Approve** screen
(Permit2: dApp, Spender, "Unlimited" in red, deadline, From = wallet name, Your balance,
Network, Show more/less), a **Raw transaction** sub-screen (JSON + Copy), a **Transaction**
screen (Assets card with simulated balance changes, Details card, Network fee card, gear),
and **Advanced** (tip, max fee, gas limit, nonce, Save). One Confirm button, ✕ to close.

User decisions so far (15 Dec): **mobile and web together**; **Advanced = fees and nonce
only** (receiver, amount, data locked); simulation source: **wants a comparison page first**.

### Why it is confusing today

- Mobile `src/components/WalletConnectTransactionModal.js` (1,443 lines) and web
  `dokwallet_web/src/components/WalletConnectTransactionModal/index.jsx` (786 lines, MUI)
  show one long screen: WalletConnect logo, dApp, "Signing with", then "−{native value}"
  (**"−0 BNB / $0.00" for a token swap**), Chain/Asset/From/To, a generic label/value list,
  raw calldata inline, fee box, Reject/Approve.
- A Uniswap Universal Router swap (`execute`, 0x3593564c) is not decoded → red "unknown
  function" banner + "I understand" tick on a normal swap.
- The decoding is already good (`helper/evmTypedDataReview.js`: Permit, Permit2
  single/batch, Seaport, ERC-3009; `helper/evmTxReview.js`; per-chain reviews for Solana,
  TON, Tron, XRP, Stellar, Polkadot, Aptos, Tezos, PSBT, Hedera) but rows are plain text:
  raw token addresses and raw amounts, no symbol/decimals/icon/balance.
- No transaction simulation exists anywhere.

## Step 1 — publish the comparison page, then wait for the choice

Publish a private artifact "Transaction preview: own nodes vs a paid service" with:

**Measured on 15 Dec** (eth_simulateV1 with `traceTransfers`, dummy addresses, from this
machine): a 1 USDT transfer on BSC came back with its Transfer log and gas used (34,503).

| Chain | Our free nodes simulate? |
|---|---|
| Ethereum, BSC, Polygon, Base, Optimism, Arbitrum, Gnosis | yes (publicnode + drpc) |
| Linea | yes on publicnode/drpc, not on rpc.linea.build |
| Ink, Robinhood | yes (official RPCs) |
| HyperEVM | yes on drpc, not on the official RPC |
| Avalanche, opBNB, Fantom, zkSync, Viction, Kava, ETC, EthPoW | no |
| Sei | drpc: paid plan only |
| Non-EVM (Solana, Tron, TON, …) | not this method (Solana has its own `simulateTransaction`; later) |

Our premium (QuickNode etc.) EVM upstreams were not tested: their URLs are secrets.

| | Own nodes (eth_simulateV1) | Paid service (Blockaid / Tenderly / Alchemy) |
|---|---|---|
| Cost | free (existing nodes) | Blockaid: no public price, volume contract. Tenderly: plans by simulations/month (third-party figure: 1,500 free, 50,000 Pro; verify). Alchemy `alchemy_simulateAssetChanges`: 2,500 CU per call, 30M CU free/month ≈ 12,000 calls (verify chains) |
| Coverage | ~11 EVM chains above | Blockaid 50+ chains incl. Solana; Tenderly 100+ EVM |
| What we build | log parsing, token names/decimals, prices from our own data | mostly formatted (USD values, logos) |
| Scam / malicious-site flags | no (we keep our own risk rules) | Blockaid yes (Trust-style warnings) |
| Privacy | unsigned tx goes to the same nodes we already use | unsigned tx (+ site for Blockaid) goes to the vendor |
| Dependency | none new | contract, API key in the worker, outage = no preview |

Recommendation on the page: own nodes now, behind one `simulate()` function, so a paid
service can be plugged in later for the chains we can't cover or for scam flags.
Sources to list: docs.tenderly.co/simulations, blog.tenderly.co asset-changes changelog,
trustwallet.com security-scanner post, stablecoininsider.org/best-transaction-security-apis-wallets,
guardian.security/blog/blockaid-alternatives, alchemy compute-unit pages.

**Stop after publishing** and get the user's choice. Steps 2–3 don't depend on it; step 4
is written for "own nodes" and changes only in its data source if they pick a vendor.

## Step 2 — shared view model (submodule, platform-free, both apps)

New `helper/walletConnectRequestView.js` (pure, tested) turns what the screen already
computes into display blocks, so mobile and web render the same thing:

- `title`: "Approve" (approve / Permit / Permit2 / setApprovalForAll), "Transaction",
  "Sign message", "Send", per-chain names.
- `assets[]`: `{direction: out|in, amount, symbol, name, icon, fiat}` + `balanceChangeFiat`
  (step 4); without a simulation: native value and decoded transfers only, else
  "Preview not available on this network".
- `details`: first rows (dApp + verify state, Spender/Contract, Approval amount, deadline,
  From = wallet name, Your balance, Network) and `more` rows (method, arguments, nonce…).
  Row kinds: `address` (short + copy), `amount` (`danger: true` for Unlimited), `date`
  (format `Signature valid until` / `Allowance expires`), `token` (contract → symbol/icon/
  decimals from the user's coins on that chain; unknown → short address + "Unverified").
- `fee`: `{symbol, icon, native, fiat, estimated, setBySite}` from today's fee logic.
- `warnings`: today's danger/warn reasons, unchanged wording; `needsAcknowledgement`.
- `raw`: the exact JSON / calldata for the Raw transaction screen.

Inputs are the existing reviews (`reviewEvmWalletConnectTx`, `withEvmFeeEstimate`,
`reviewWalletSendCalls`, `reviewEvmTypedData` via `reviewWalletConnectRequest`,
`reviewEvmSignMessage`, `reviewNonEvmSignMessage`), `walletData`, signer name, peer meta.
No risk rule changes. Universal Router stays "unknown" in the details, but once a
simulation shows the balance changes the banner wording becomes "The wallet could not read
this call; the preview above is a simulation" (still needs the tick — rule unchanged).

## Step 3 — new screens (mobile + web)

Mobile: split the modal into `src/components/WalletConnectRequest/` — `RequestHeader`
(✕ = reject, title, ⚙ only for EVM eth_sendTransaction/eth_signTransaction),
`RiskBanner`, `AssetsCard`, `DetailsCard` (Show more/less), `FeeCard` (coin icon, fiat,
native, ⓘ), `AcknowledgeRow`, `ConfirmBar` (one Confirm), `RawTransactionView` (in-screen
view with back + Copy). `WalletConnectTransactionModal.js` keeps the container logic:
request snapshot, fee check, `decodedRequest`, digest/approve, `ModalConfirmTransaction`,
BackHandler. Our theme colours (DOK and KIML, light and dark), not Trust's.
Web: same cards in `WalletConnectTransactionModal/` (MUI + module CSS), same view model.
Batch (`wallet_sendCalls`): one Details card per call, each with its own Show more.
Out of scope: the connect (session proposal) screen `WalletConnectRequestModal.js`.

## Step 4 — Assets card from a simulation (EVM)

- `EVMChain(chain).simulateWalletConnectTx({tx})`: `eth_simulateV1` with
  `traceTransfers: true, validation: false`, over the chain's RPC list; a URL that answers
  -32601 / "not available" is skipped and remembered in memory; 8 s limit like the fee
  check; returns null on any failure. Read-only, no keys, no signing.
- `service/walletConnectSimulation.js` wraps it (timeout, null on error) — the one place a
  paid vendor would plug in.
- `helper/walletConnectAssetChanges.js` (pure, tested with recorded responses): ERC-20 /
  ERC-721 Transfer, ERC-1155 TransferSingle/Batch, native transfers (log address
  0xeeee…eeee), keep only those to/from the signing address, net per token; status 0 →
  "This transaction would fail" warning. Token names/decimals from the user's coins, else
  read-only `symbol()`/`decimals()` calls; fiat only for tokens we have a rate for.
- The simulation is display only: it never changes what is signed or the risk level.

## Step 5 — Advanced fees for dApp transactions (EVM)

- Reuse `src/components/AdvancedFeesSheet` (prop-driven: presets, custom fee, EIP-1559
  priority fee, nonce); add a gas-limit input. Web: matching dialog.
- The approve payload gains `feeOverrides: {gasLimit?, maxFeePerGas?,
  maxPriorityFeePerGas?, gasPrice?, nonce?}`. In `walletsSlice.walletConnect` (digest
  check ~line 1537 stays as is, against the dApp's request), validate the overrides
  (allow-listed keys only, non-negative integers, EIP-1559 vs legacy matches the tx type)
  and merge them into the rebuilt `canonicalTx` after the check; anything else → refuse.
  Not offered for `wallet_sendCalls`. The site-fee warnings (3x / 10x) apply to the
  user's values too.

## Files

- Submodule: `helper/walletConnectRequestView.js`, `helper/walletConnectAssetChanges.js`,
  `service/walletConnectSimulation.js`, `cryptoChain/chains/EVMChain.js` (simulate),
  `redux/wallets/walletsSlice.js` (feeOverrides), tests beside each.
- Mobile: `src/components/WalletConnectTransactionModal.js`, new
  `src/components/WalletConnectRequest/*`, `src/components/AdvancedFeesSheet/index.js`.
- Web: `src/components/WalletConnectTransactionModal/index.jsx` + module CSS, new card
  components, fees dialog.
- One submodule commit pinned in both apps; branch from main per repo (not on
  `divyang/security-fixes-dec`) unless the user says otherwise.

## Verification

- Jest: new helper tests (view model per request type: Permit2 approve, ERC-20 approve,
  swap, transfer, personal_sign, typed data, Solana/TON/Tron rows; asset-change parser with
  recorded `eth_simulateV1` responses; feeOverrides accepted/refused), plus existing
  `evmTxReview`, `evmTypedDataReview`, `walletConnectRequestReview`,
  `walletsSlice.walletConnect.test.js` unchanged and passing in both apps (compare against
  the saved baseline as in the security batches).
- Builds: mobile `react-native bundle` both variants; web `next build --webpack`.
- Device: connect app.uniswap.org on BSC with a small test wallet: Permit2 approve and a
  USDT→BNB swap side by side with the Trust screenshots; Avalanche request shows
  "Preview not available"; danger request still needs the tick; ✕ rejects in the dApp;
  Advanced: change nonce/fee on Sepolia and confirm the sent tx carries them; changing
  anything else is impossible. Light/dark, DOK/KIML, iOS/Android, and the web wallet.

## Decisions after approval (15 Dec)

- Preview source: **our own RPC nodes** (comparison page "Transaction preview: own nodes
  or a paid service", claude.ai/artifact/WY5WfVxJbuH1TMbRDL7BeK). No vendor.
- Solana and Tron get the Assets card too: Solana `simulateTransaction` with
  `accounts: {encoding: 'jsonParsed', addresses}` (tested: 1 USDC transfer, exact USDC and
  SOL changes, 255 CU); Tron `wallet/triggerconstantcontract` (tested: 1 USDT transfer,
  Transfer log + 64,285 energy). TRX received through a contract (internal transactions)
  is not verified yet.
- EVM coverage with eth_simulateV1 on our nodes: Ethereum, BSC, Polygon, Base, Optimism,
  Arbitrum, Gnosis, Linea, Ink, Robinhood, HyperEVM. The others show "Preview not
  available on this network".
- Work goes on `divyang/security-fixes-dec` in the submodule, mobile and web (not new
  branches); commit and push after each tested batch, no pull requests.
- The fee card keeps each app's existing fee calculation; the view model does not
  recompute fees.
- The site-fee 3x / 10x warnings stay for site-set fees only; the user's own values in
  Advanced are checked by the sheet's existing validation (the site wording would be wrong
  for them).
