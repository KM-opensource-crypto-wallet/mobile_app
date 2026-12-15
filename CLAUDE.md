# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/claude-code) when working with this codebase.

## Project Overview

DOK Wallet is a non-custodial cryptocurrency wallet mobile application built with React Native. It supports multiple blockchain networks and has two app variants: **dokwallet** and **kimlwallet**.

## Tech Stack

- **React Native**: 0.86
- **React**: 19.2.3
- **State Management**: Redux Toolkit + Redux Saga
- **Persistence**: Redux Persist with sensitive storage
- **Navigation**: React Navigation (drawer, stack, native-stack)
- **UI Components**: React Native Paper, RNEUI
- **Camera**: react-native-vision-camera (QR scanning)
- **Node Version**: >=22

## Project Structure

```
src/
├── assets/          # Images, fonts, and static assets
├── components/      # Reusable UI components (100+ components)
├── data/            # Static data (aboutList, currency, data)
├── hooks/           # Custom React hooks
│   ├── useBottomSheetBackHandler.js
│   ├── useFloatingWidth.js
│   ├── useGroupCoins.js
│   └── useKeyboardHeight.js
├── myWallet/        # Wallet-related utilities
├── redux/           # Redux store configuration (store.js)
├── routers/         # Navigation configuration (router.js)
├── screens/         # Screen components
│   ├── auth/        # Authentication screens
│   ├── main/        # Main app screens
│   └── temp/        # Temporary/utility screens
├── shims/           # Polyfills for Node.js modules
├── theme/           # Theme configuration (ThemeContext)
└── utils/           # Utility functions
    ├── asyncStorage.js
    ├── common.js
    ├── dimensions.js
    ├── hapticFeedback.js
    ├── navigation.js
    ├── toast.js
    ├── validationSchema.js
    └── xmtp.js        # XMTP messaging utilities
```

## Main Screens

```
screens/main/
├── About/           # App information
├── BuyCrypto/       # Fiat on-ramp
├── ContactUs/       # Support contact
├── Exchange/        # Token swaps
├── Home/            # Main dashboard
│   ├── HomeScreen/
│   ├── ManageCoins/
│   ├── SendFunds/
│   ├── RecieveFunds/
│   ├── Transfer/         # Send transactions with advanced fees
│   ├── TransactionList/
│   ├── SelectUTXOsScreen/
│   ├── CreateStaking/
│   ├── StakingList/
│   ├── VoteStaking/
│   ├── WithdrawStaking/
│   ├── Message/         # XMTP messaging
│   ├── MessageList/
│   └── NewMessage/
├── Scanner/         # QR code scanning (react-native-vision-camera)
├── SellCrypto/      # Fiat off-ramp
├── Settings/        # App settings
├── ResetWallet/     # Wallet reset flow
├── WalletConnect/   # dApp connections
└── Wallets/         # Wallet management
    ├── CreateWallet/
    └── SelectCoins/     # Coin selection during wallet creation
```

## Key Components

- **AdvancedFeesSheet**: Bottom sheet for custom gas/fee configuration
  - Supports fee presets (Recommended, Fast, Rapid)
  - Custom gas price input
  - Custom nonce input for EVM chains
  - Uses `@gorhom/bottom-sheet` with `BottomSheetTextInput`
- **DokBottomSheet**: Reusable bottom sheet wrapper component
- **SelectCoins**: Screen for selecting coins when creating a new wallet
  - SectionList with search functionality
  - Supports chain validation via `validateSupportedChain`
- **WalletsPicker/WalletsPickerSheet**: Wallet selection UI
- **CoinItem/CoinIcon/CoinGroupList**: Coin display and grouping
- **AddCoins/ModalAddCoins**: Add new tokens to wallet
- **WalletConnect***: dApp connection components
- **BatchTransaction***: Batch transaction handling
- **AddressBook***: Contact management

## Common Commands

```bash
# Install dependencies
yarn install

# iOS setup
cd ios && pod install && cd ..

# Run iOS
yarn dokwallet:ios       # DOK Wallet variant
yarn kimlwallet:ios      # KIML Wallet variant

# Run Android
yarn dokwallet:android   # DOK Wallet variant
yarn kimlwallet:android  # KIML Wallet variant

# Start Metro bundler
yarn start
yarn clean:start         # Start with cache reset

# Linting
yarn lint

# Testing
yarn test

# Build Android
yarn build:android:apk   # Build APK
yarn build:android:aab   # Build AAB

# Clean builds
yarn clean:android
yarn clean:ios
yarn clean:all

# Update git submodules
yarn git:update
```

## Supported Blockchains

The app integrates with multiple blockchain networks via `dok-wallet-blockchain-networks` submodule:

- **Bitcoin-based**: Bitcoin, Bitcoin Cash (bitcoinjs-lib, bchaddrjs)
- **EVM Chains**: Ethereum, BSC, Polygon, etc. (ethers.js)
- **Solana**: SOL and SPL tokens (@solana/web3.js)
- **Cosmos Ecosystem**: Cosmos, Osmosis, etc. (@cosmjs)
- **XRP/Ripple**: (xrpl)
- **TON**: (@ton/ton)
- **Tezos**: (@taquito)
- **Polkadot**: (@polkadot/api)
- **Stellar**: (@stellar/stellar-sdk)
- **Filecoin**: (filecoin.js)
- **Hedera**: (@hashgraph/sdk)
- **Aptos**: (@aptos-labs/ts-sdk)
- **Cardano**: (@meshsdk/core)
- **THORChain**: (@xchainjs/xchain-thorchain)
- **Tron**: (tronweb)

## Key Features

- **Multi-wallet support**: Create and manage multiple wallets with coin selection
- **WalletConnect v2**: Connect to dApps via @reown/walletkit
- **Staking**: Create, vote, and withdraw staking positions
- **XMTP Messaging**: In-app encrypted messaging
- **Advanced Fees**: Custom gas price, gas limit, and nonce for EVM chains
  - Fee presets: Recommended, Fast, Rapid
  - Integrated in Transfer screen via AdvancedFeesSheet
- **UTXO Selection**: Manual UTXO selection for Bitcoin-based chains
- **Batch Transactions**: Group multiple transactions
- **QR Scanner**: Camera-based QR code scanning with react-native-vision-camera
- **Biometric Auth**: Fingerprint/Face ID authentication
- **Address Book**: Save and manage contacts

## Architecture Notes

- **Submodule**: `dok-wallet-blockchain-networks` contains:
  - Blockchain ABIs (`abis/` folder)
  - Network configurations
  - Redux slices for currency, wallets, transfers, exchange, settings
  - Helper functions (`helper.js`): `isEVMChain`, `isBitcoinChain`, `validateSupportedChain`, `isFeesOptionChain`, `GAS_CURRENCY`
- **Bitcoin address types**: `bitcoin` (BIP-84 `bc1q`), `bitcoin_segwit` (BIP-49 `3…`), `bitcoin_legacy` (BIP-44 `1…`), `bitcoin_taproot` (BIP-86 `bc1p`, key-path P2TR, BIP-322 message signing). All share `BitcoinChain.js`; per-type purpose / extended-key version bytes / legacy-window flag live in `BITCOIN_ADDRESS_TYPES` in `dok-wallet-blockchain-networks/service/bitcoinHdAddress.js`, and `buildAddressByChain` is the one place that maps a pubkey to an address. Mnemonic derivation (20 receive + 20 change) is native via TrustWalletCore: `ios/Bitcoin*Coin.swift` and `android/.../coins/Bitcoin*Coin.java`; each coin's `accountBasePath` must match `getAccountBasePath`.
- **Sensitive Storage**: Uses `react-native-sensitive-info` 6.1.5 (Nitro Modules, New Architecture) for the vault items, the MMKV key and the App Attest state
- **Secure storage / vault (Phases 1–5 landed; QA + R9b measurement pending)**: spec in `docs/superpowers/specs/2026-09-19-secure-storage-final-plan.md` (identical copy in the web repo). Shared, platform-free code lives in the submodule and reaches platform code only through two bare aliases each app resolves to its own file, exactly like `myWallet/wallet.service`: `security/vaultCrypto` (mobile `src/security/vaultCrypto.js` on react-native-quick-crypto; web on WebCrypto + a KDF worker) and `security/secureStore` (mobile on react-native-sensitive-info 6.1.5 under `SECURE_STORE_KEYCHAIN_NAME`; web on IndexedDB). Submodule: `security/vaultCore.js` (envelope v1, PBKDF2-SHA256 600k → AES-256-GCM, `ct` carries the tag, AAD per purpose), `security/vault.js` (DEK in memory, `createVault`/`unlockWithPassword`/`verifyPassword`/`changePassword`/biometric/`saveSecrets`/`getStateKey`/`destroy`), `redux/wallets/walletSecrets.js` (`SECRET_WALLET_FIELDS`, strip/extract/hydrate/`assertNoSecrets`), `walletsSlice.hydrateWalletSecrets`, `auth.hasAccount` + `getHasAccount` (the `password` field and `getUserPassword` are gone: `signUpSuccess`/`logInSuccess`/`changePasswordSuccess` take no payload), `redux/storage/legacyRootMigration.js` (pure split/verify helpers). Mobile Tier 1 = `react-native-mmkv` 4.3.2 AES-256 with a 32-char key in the secure store (`src/redux/storage/{bootstrap,mmkvStorage,wipe}.js`, reinstall detection); web Tier 1 = IndexedDB with `plain` and DEK-sealed `sealed` stores. `security/__fixtures__/vault.v1.json` is asserted in both repos' Jest runs and is the cross-platform envelope proof; never edit it in place. `src/redux/storage/persistTiming.js` is the dev-only R9a baseline hook (`serialize` in the persist config). Never branch on platform inside the submodule; every submodule change must be checked against both apps.
- **Secure storage runtime (Phase 2)**: The migrator never enrols biometrics: on Android react-native-sensitive-info shows the BiometricPrompt on every biometric-protected *write*, and on both platforms its 6.x resolver silently downgrades to a weaker policy (`devicePasscode`, even `none`) when biometrics cannot be used — never a boot-time prompt, never a DEK behind a weaker gate. Enrolment happens after the first password unlock (`unlockFlow.ensureBiometricEnrolled`) and only when `vault.isBiometricAvailable()` (adapter: `FingerprintScanner.isSensorAvailable()`) is true. RNSI 6 API: `service` (not `keychainService`), `authenticationPrompt` on reads and writes, `getItem` → `{value, metadata} | null` on both platforms, `deleteItem` → boolean, `setItem` → `{metadata}` with the policy actually applied, writes capped at 1 MiB, default `accessControl` is `secureEnclaveBiometry` so the adapter always sends one; `secureStore.set` deletes and throws `unavailable` when a protected write came back downgraded; the adapter maps the prompt for iOS (`{title, description}` — RNSI 6 puts `subtitle` on the fallback button). Errors are typed (`react-native-sensitive-info/errors` predicates); Android reports an invalidated Keystore key as a plain message (`/key (invalidated|unavailable)/`), which the adapter maps to `KEY_INVALIDATED`. There is no lockout code in 6.x: lockout reaches Login's default branch ("Biometric unlock is not available right now"); `LOCKED_OUT`/`BIOMETRIC_LOCKED_OUT` remain for the web adapter. No patch-package patch is needed any more. **iOS device move (DOKWALLET-K)**: RNSI 6 signs each item's metadata with an HMAC key kept `AfterFirstUnlockThisDeviceOnly`, while our `none` items are `AfterFirstUnlock`, so a backup restore / Quick Start brings the items without the key and every read fails `E_INTEGRITY_VIOLATION` (bootstrap never got past `StorageErrorScreen`, and a reinstall keeps the Keychain). `secureStore.get`/`getFromService` then call `CustomMethods.clearKeychainIntegrityTag` (iOS, never prompts), which drops the stale `integrityTag` from the item's `kSecAttrGeneric` metadata with one `SecItemUpdate` (RNSI accepts an untagged entry as legacy and stamps it on its next write), and read again (log `storage.integrity_repaired`, failures `storage.integrity_repair_failed` with the native code / OSStatus). Never rewrite such an item with RNSI `setItem`: on iOS that is delete + add, the window the vault's staged copies guard. Unprotected reads only; the native side also refuses (`protected`) an item whose stored policy is not `none`; otherwise the error maps to `integrity_violation`. **Android 5.6.2 → 6 store**: `android/app/src/main/java/com/coinswallet/SensitiveInfoV6Migration.kt` (run from `MainApplication.onCreate`, JUnit test under `android/app/src/test`) re-shapes every unprotected 5.6.2 entry (`sensitive_info.xml`, key `service::key`) into the 6.x file `sensitive_info_<sha256(service)[0:8]>.xml` — same ciphertext/IV/Keystore alias, nothing decrypted, no prompt; protected entries are skipped and re-enrolled after the password unlock; marker `rnsi_v6_migration.xml` (boolean `done`, string `state`=`done` / `error`, and a per-entry `entry.<service>::<key>` = `migrated` | `exists` | `skipped`, all committed only after the re-shaped data; read from JS through `NativeKeygen.getLegacySecureValue`); a failed run never blocks `loadReactNative` — it records `error`, and `readLegacyRoot` refuses to treat a still-present 5.6.2 `persist:root2` entry as "no legacy blob" unless its own entry status is `migrated`/`exists` (no status → `migrate_native_store`, retried natively on the next launch; `skipped` → `migrate_parse`, both → StorageErrorScreen); the 5.6.2 file is retained (remove with the other legacy readers). iOS needs no migration (identical Keychain item shape). The iOS simulator does not enforce Keychain access-control flags, so biometric unlock must be QA'd on a physical device. Emulator: `adb emu finger touch <id>` drives the prompt. `src/redux/store.js` is `combineReducers` of one `persistReducer` per persisted slice (`persist:<slice>` in MMKV, `timeout: 0`, NO `throttle` — redux-persist serialises one top-level field per throttle tick and writes a slice only after every changed field, so `throttle: 1000` delayed the first wallets write by ~9 s and a quick quit lost a new wallet — plus a `persistFlush` listener that calls `persistor.flush()` on `IMMEDIATE_VAULT_WRITE_ACTIONS` and `resetWallet`, field-level transforms from `redux/storage/persistTransforms.js`), plus the `vaultSync` listener (`security/vaultSync.js`: immediate vault write for wallet-creating actions, debounced otherwise; `resetWallet` empties the vault, `logOutSuccess` destroys it). Boot: `App.js` awaits `bootstrapStorage()` (reinstall detection, MMKV key, open, `migrateLegacyRoot2` when `storage.schemaVersion` is 0 — `readLegacyRoot` reads the pre-RNSI-5 Android SharedPreferences blob directly instead of copying it through RNSI, whose 6.x writes are capped at 1 MiB; a migration failure keeps the promise rejected and shows `StorageErrorScreen`), then lazily requires `MainApp`, which wraps `Main` in `PersistGate`. `index.js` sets `setBootstrapContext('headless')` before requiring the store so the notifee task never runs the 600k KDF (partial migration, redone on the next foreground launch). Login goes through `src/security/unlockFlow.js` thunks (`unlockWithPassword` / `unlockWithBiometric` → `hydrateWalletSecrets` → refuse wallets without keys → `vaultUnlocked` → finalize migration 2→3 → enrol biometric copy if the setting is on); every former `=== password` check is `vault.verifyPassword`, ChangePassword is `vault.changePassword`, Registration is `vault.createVault`, Delete-all-data is `wipeAllLocalData`. Routing uses `getHasAccount`; WalletConnect starts only once `auth.isVaultUnlocked` (transient, blacklisted) is true; the WC transaction modal signs with `selectLivePrivateKey`. Web mirrors this with plain (`auth`, `settings`) and DEK-sealed IndexedDB slices: `unlockFlow.js` there unseals reads, `getStoredState` + `persist/REHYDRATE` per sealed slice, then enables writes. Legacy blobs are retained until the first unlock finalises them.
- **Secure storage — ordering rules learned from the regression audit**: `resetCoinsToDefaultAddressForPrivacyMode` and `reassignCurrentWalletIfHidden` run AFTER `hydrateWalletSecrets` (both apps, in `unlockFlow`), never pre-unlock: the privacy reset moves a coin's address and key together, and with keys stripped it would pair the default address with the previously selected address's key once the vault fills it in. The reducers now refuse to re-point an address whose derive key is absent. WalletConnect `walletData[*].address` is the ledger account id for native Hedera sessions, so `selectLivePrivateKey` also matches `accountId`.
- **Secure storage — hardening (Phase 5)**: `vault.unlockWithPassword` re-wraps the DEK in place when the stored KDF parameters are below the current constant (upgrade path, blob untouched). Android `res/xml/{backup_rules,data_extraction_rules}.xml` exclude `files/mmkv/` and all SharedPreferences (incl. `sensitive_info.xml`) from backup and device transfer; iOS app entitlements carry `com.apple.developer.default-data-protection = NSFileProtectionComplete` (the Data Protection capability must be enabled for both bundle ids in the developer portal, and files are unreadable while the device is locked — only `remote-notification` background mode is declared, so no background writer depends on them). `hooks/usePreventScreenshot` guards Login and CustomDerivation (VerifyCreate keeps its inline version). WalletConnect approve (both apps) now goes through `ModalConfirmTransaction` (D2). Web zeroise-on-lock: `lockSession()` (idle timeout + logout) flushes the vault listener, dispatches `walletsSlice.clearWalletSecrets`, seals the storage adapter and locks the vault; re-login hydrates. Mobile keeps secrets in memory behind the lock modal on purpose: pending-tx sending/polling, refresh intervals and WalletConnect requests sign while locked and would need queueing first (spec §6.3). Web `wallet-lightning.service.js` keys its SDK maps by SHA-256 of the mnemonic (W5). Not done: WebAuthn-PRF biometric on web, sealing mobile Tier 1 under the state key.
- **Secure storage — slimming (Phase 4)**: the shared wallets transform (`redux/storage/persistTransforms.js`) persists at most the 200 most recent `coins[*].transactions` per coin (by `date`; a refresh replaces the list wholesale), never persists the `nft` cache (refetched by `fetchNft`), strips list-shaped fields (`transactions`, `deriveAddresses`, `UTXOs`, `staking`, `nft`) from WalletConnect `walletData` entries, and `stripWalletSecrets` also strips the `selectedNft.coin` snapshot (a full live-coin copy with every derive key that `setSelectedNft` stores; cleared by `resetNfts` on launch and never re-hydrated — it was one source of the `secrets left in migrated wallets … under privateKey` self-check failure). `chain_existing_coin` entries are reduced to `CHAIN_EXISTING_PUBLIC_FIELDS` by the strip. `syncAllCoins` and `setWalletChainExistingCoin` build them through `toChainExistingEntry`; `extractChainExistingCoins` builds new entries directly from the six explicit fields and runs existing ones through `toChainExistingEntry`. `syncAllCoins` used to store the whole coin there (every Bitcoin derive key), the other source of that failure (KIMLWALLET-APP-8). Two more live-coin copies outside the wallets slice are stripped by the shared sanitizers in `legacyRootMigration.js`, which the runtime transforms now delegate to: `sellCrypto.requestDetails.selectedFromAsset` (`initiateSellCryptoTransfer` re-resolves the live wallet + coin before signing) and `batchTransaction.filteredData.filteredTransactions[*].coinInfo` (derived state, recomputed by `initializeFilters`). `splitLegacyRoot` additionally key-name-scans every non-wallet slice, deep-strips any hit and returns `residualSecrets`, which the mobile migrator reports as a Sentry warning (`step=sanitize_other_slices`), never a failure — the session UI only reads address/symbol/chain fields, and nothing rebuilds `walletData` from sessions, so it must stay persisted. `createMessagePersistTransform` (mobile only) keeps the newest 100 messages per XMTP conversation inside the encrypted store; there is no plaintext message cache by design. Limits live in `WALLET_PERSIST_LIMITS`. Measuring R9b: Settings › "Log persist timing" (dev / `SENTRY_DEV_TOOLS`) on mobile, `window.__dokPersistTiming()` in a dev web build; compare against the Phase 1 baseline on the same wallet set and put the numbers in the PR.
- **Secure storage — deliberately still present until migration coverage is confirmed**: `crypto-js` and the inlined `REDUX_WEB_KEY` on web (the only way to decrypt an un-migrated `persist:root`), the pre-RNSI-5 Android SharedPreferences fallback in `migrateLegacyRoot2.readLegacyRoot` / `wipe.removeLegacyRootBlob`, the legacy `persist:root2` reader in `migrateLegacyRoot2.js`, and the retained 5.6.2 `sensitive_info.xml` left by `SensitiveInfoV6Migration.kt`. Remove them only when Sentry shows `storage.migration` finalised for ~100 % of the active installs that send reports (error reports are opt-in since #154, so Sentry sees only users who agreed; compare against installs that report, not all installs); removing earlier makes every un-migrated user's upgrade fail with the storage error screen. `redux-persist-sensitive-storage` (mobile) and `redux-persist-transform-encrypt` (web) are already removed.
- **Hidden wallets (keys sealed with the code)**: hiding with a code seals the wallet's vault entry (`security/hiddenWalletVault.js`): a random per-wallet key wrapped with the code in the vault envelope (PBKDF2 600k, `AAD.hiddenWallet`), stored under `payload.sealed[clientId]`. While hidden the keys are not in memory (`walletsSlice.clearWalletKeys`), `selectLivePrivateKey` skips the wallet and its WalletConnect requests get 4001 before any UI. `revealHiddenWallet` opens it with the normalised code (a wallet hidden before this existed is sealed then). While revealed `vaultSync` re-seals on every write and writes the open wallet key next to the plain keys (`payload.openKeys`, only while the plain keys are written); on the hiding actions (`HIDING_ACTIONS`) it re-seals, lets writes settle, then clears the keys and closes the wallet key. Unlock (`loadSealedWallets` + `prepareHiddenWalletsForUnlock`) gives a revealed wallet its keys back only when its saved key decrypts its sealed copy, otherwise hides it again; sealed hidden wallets do not count as missing keys. Restore-from-vault never rebuilds a sealed wallet from a plain copy: it comes back as an `isHiddenPlaceholder` entry, rebuilt from its own keys on reveal. Fail closed: a vault write never drops `payload.sealed`; the key-drop guard counts sealed ids.
- **Pending EVM payments (Speed up / Cancel)**: each pending tx keeps the signed fields it was sent with (`sent`, `helper/pendingPayment.js`); Speed up and Cancel re-sign that saved copy, refuse a node copy whose `from` differs, show receiver and amount from the signed fields, and block anything but a plain coin or exact ERC-20 transfer. The backend RPC list is deliberate and stays; `helper/rpcUrlFilter.js` only drops non-https/wss URLs.
- **Google Drive backup**: both apps read `v3-gcm:` (600k rounds) and still write v2 (writing v3 is a later release, so older builds can read new backups). Restore rebuilds addresses and keys from each wallet's phrase or key (`helper/restoreRebuild.js`) instead of trusting the file's coin list; passwordless legacy backups open with a notice and a re-backup prompt. The Drive file is updated in place; older copies are deleted only after a successful write.
- **Wallets only in the vault**: at unlock `findVaultOnlyWallets` (`security/vaultOnlyWallets.js`) finds wallets the vault has but the persisted list lost (a failed `persist:wallets` write); vault writes carry them forward and `recoverVaultOnlyWallets` rebuilds them. Deleted ids are remembered (`wallets.deletedWalletIds`, limit 50) so a deleted wallet never comes back; web's store sets `keepUnknownWallets` (another tab's wallets).
- **Integrity / Attestation**: Dok API integrity is centralized in `dok-wallet-blockchain-networks/config/dokApi.js`
  - Shared `DokApi` request interception attaches platform integrity headers
  - Android uses Play Integrity standard requests
  - iOS uses App Attest registration + assertion generation
  - Secure storage is used only for persisting the iOS App Attest key registration state
  - iOS registration failures back off (30 s doubling to 5 min, `iosRegistrationRetryAt`) instead of latching for the session; the old latch left App Review devices (Cupertino, `attestKey` → `ATTESTATION_ERROR` on every new build) on 403 `PROOF_MISSING` for the whole session. Per Apple, a failed `attestKey` or `/attest/register` discards the stored keyId unless `userInfo.error` says `serverUnavailable` (DCError 4, matched as `devicecheck.error error 4`; codes per `DCError.h`: unknownSystemFailure 0, featureUnsupported 1, invalidInput 2, invalidKey 3, serverUnavailable 4 — so error 3 `invalidKey`, e.g. re-attesting an already attested key, discards it). `describeIntegrityError` logs Apple's text from `err.userInfo.error` (the library's `message` is only its own code). Keychain items survive an uninstall but App Attest keys do not, so the first requests after a reinstall fail their assertion and re-register; that is expected. Tests: `src/utils/apiIntegrity.test.js`.
- **Support ID**: `getSupportId()` (`services/logger`) is the full Sentry `user.id`: `supportIdOf(masterClientId)` (`helper/supportId.js`, SHA-256, first 32 hex; one-way, same derivation on web). The raw masterClientId is never shown: it still keys the backend price alerts, whose updates check the owner. Contact Us (tap to copy), `ErrorComponent` and `DisableComponent` show it, and `utils/contactSupport.js` prefills it in the support email body and as the Telegram draft (`t.me/<username>?text=`, which works because @dokwallet / @kimlwallet are contacts, not channels); find the user in Sentry with `user.id:<id>`. Logs and events also carry `device_model` (`DeviceInfo.getModel()`, e.g. "iPhone Air"). The user-assigned device name is not an option: iOS 16+ returns "iPhone" without an entitlement Apple forbids passing to third-party SDKs.
- **Hedera accounts**: No operator/admin key. The wallet's ECDSA key (Ethereum path) gives the EVM address, which is the coin's `address` everywhere and never changes. The first deposit auto-creates the ledger account (HIP-583, sender pays); its `0.0.N` is stored in a separate `accountId` field and shown only on the Receive screen and in the Send flow. `isHederaUnactivated` / `getHederaLedgerAddress` in `helper/index.js` gate and feed exchange, on-ramp and WalletConnect, which need `0.0.N`. SDK is `@hiero-ledger/sdk`. Fees come from the mirror node fee estimator (`FeeEstimateQuery`, HIP-1261) plus the live exchange rate, never from constants; `estimatedFee` is what is charged, `fee` is the max-fee cap. `send` refuses accounts whose on-chain key is not the wallet's (legacy operator-keyed accounts) with `HEDERA_KEY_MISMATCH_MESSAGE`. Mirror `GET /transactions/{id}` lists child records first; `HEDERA.getTransaction` must pick the `nonce === 0` parent.
- **Hedera WalletConnect**: one coin serves two CAIP-2 ids. `hedera:<net>` (HIP-820 `hedera_*` methods except `hedera_signTransaction`, which is not supported and gets -32601 before any UI; account `0.0.N`, wire shapes match `@hashgraph/hedera-wallet-connect` — prefixed `signMessage`, base64 protobuf `SignatureMap`, `TransactionResponse.toJSON()`, node rejections as JSON-RPC error 9000) and `eip155:<chain_id>` (295/296 via the hashio JSON-RPC relay, account `0x…`). `CHAIN_CONFIG.hedera.wallet_connect_evm` adds the second key; `WALLET_CONNECT_SUPPORTED_CHAIN` entries carry `namespace`. `HederaChain().evm` is the `EVMChain('hedera')` executor, chosen by `getWalletConnectExecutor` in `helper/walletConnectCoin.js` from the request `chainId`. Session building lives in `helper/walletConnectSession.js`; approved namespaces always carry `chains` (Reown AppKit reads `session.namespaces.eip155.chains` to pick the active chain and falls back to `eip155:1` without it). `hedera_getNodeAddresses`, `wallet_switchEthereumChain` (EIP-3326: `null` / 4902) and `wallet_addEthereumChain` (EIP-3085: `null` only for chains we serve) are auto-answered in `service/walletconnect.js` via `helper/walletConnectEvmChain.js`. `wallet_getCallsStatus` (EIP-5792) is auto-answered too: the batch id is the hash `wallet_sendCalls` answered with (the single EIP-7702 `execute()` tx). The `walletConnect` thunk records it per session topic with its CAIP-2 chain and the signing wallet's `clientId` (`recordIssuedBatch`, in memory, dropped on `session_delete`) before replying; a poll for an id not recorded for that session gets 5730 without any RPC call. A recorded batch's receipt is read on the chain it was sent on, through that wallet's custom RPC when it has one (`selectCustomRpcUrlByChainAndWallet`, as `getNativeCoin` does for the send) (`EVMChain.getBatchCallsStatus`, first receipt across RPC urls, throws only when all fail → -32603) and `helper/walletConnectCallsStatus.js` maps it to 200 / 500, or 100 when no receipt yet (also on a partial RPC outage); `atomic: true`. After an app restart older ids answer 5730. `@hiero-ledger/proto` is a direct dependency for `SignatureMap`/`TransactionBody` encoding.
- **Batch sending (EIP-7702) / delegation notice**:
  - **Contract.** The delegate is `BatchExecutor` (`BatchAndSponsor.sol` in the repo root). Only the account itself can call `execute(Call[])`: there is no signature path, no storage and no fallback. It caps a batch at 32 calls, rejects calls to itself or address 0, and fails on ERC-20 calls that return false. It adds receiver hooks, `isValidSignature` (own key, 65-byte low-s only) and `supportsInterface`; the implementation address itself refuses ETH and tokens.
    - Compile settings: solc 0.8.38, optimizer off. The `SELF` immutable makes the runtime bytecode differ per deployment address.
    - v1 (`execute(calls, signature)`, a personal_sign bound to neither chain nor account) is drainable and lives on as `old_batch_contract`.
  - **Config.** `batch_contract` holds the v2 address per chain and environment; `BATCH_TRANSACTION_CONTRACT_ADDRESS` has an entry only where one is configured.
    - Production entries are added only after each mainnet deployment's bytecode has been compared.
    - `isBatchSupportedChain` (helper) gates SendFunds "Add to batch" in both apps; `BatchTransactionBanner` stays on Home.
    - `supportsAtomicBatch` in `service/walletconnect.js` decides `wallet_getCapabilities`.
    - "Remove Delegation" stays on `isEip7702SupportedChain`, so every 7702 chain can revoke.
  - **Signing.** `EVMChain.createAuthorization` is the only signer of authorizations. It always passes `CHAIN_ID[chain]` (never 0, which would be valid on every chain) and refuses any target but the chain's `batch_contract` or the zero address.
    - Every batch is a type-4 tx carrying a fresh authorization to `batch_contract`; that authorization is what moves accounts off v1.
    - Revoke uses a fixed 50000 gas limit (measured 46,382 on L1, OP chains and Arbitrum).
  - **WalletConnect `wallet_sendCalls`.** It gets the KIML-002 treatment via `helper/evmTxReview.js`.
    - `buildWalletSendCallsBatch` builds the canonical `{from, chainId, calls[{to, value, data}]}`. `account` stands in for an omitted `from`.
    - It throws with EIP-5792 codes on `code`: 5710 for a chain mismatch, 5700 for a required capability, -32602 for bad fields or a call to the account itself or address 0 (the contract reverts those).
    - `getWalletSendCallsDigest` lists the nested keys. The single-tx digest's replacer array would serialize every call as `{}`.
    - `reviewWalletSendCalls` runs `classifyEvmTxRisk` per call.
    - `service/walletconnect.js` answers invalid batches before any UI.
    - Both modals render one `TxCalldataView` per call, require "I understand" when any call is danger, and send the batch digest.
    - The thunk rebuilds the batch from the store, refuses with 5000 on mismatch, and sends only the rebuilt calls.
  - **Delegation notice.** `BATCH_DELEGATION_NOTICE_ADDRESSES` lists the Ethereum accounts still delegated to the ethereum `old_batch_contract`.
    - `walletsSlice.checkBatchDelegation` (dispatched by Home on launch and wallet switch) compares against `OLD_BATCH_CONTRACT_ADDRESS.ethereum`.
    - It makes no network call unless the current wallet's Ethereum address is listed and not in the persisted `wallets.batchDelegationCleared`, and checks a wallet address at most once per 10 minutes (in memory, `force` skips it).
    - It returns the notice data with the revoke fee (`EVMChain.estimateRevokeDelegationFee`) and sends one Sentry event (`Batch delegation notice shown`).
    - An address is marked cleared only when `checkDelegation` reads it as no longer delegated to the old contract. `checkDelegation` sets `error: true` when the RPC could not be read, so an outage never clears an address.
    - `revokeDelegation({coinId})` resolves `{status}` and throws when nothing was sent or the tx failed.
    - UI: mobile `components/ModalBatchDelegation`, web `components/ModalBatchDelegation`.
- **WalletConnect EVM transaction review (KIML-002)**: single `eth_sendTransaction` / `eth_signTransaction` approvals go through `dok-wallet-blockchain-networks/helper/evmTxReview.js` (pure, tested): `buildEvmWalletConnectTx(params0, {chainId})` is the ONE allow-listed canonical tx (`from,to,data,value,nonce,gasLimit(=gas),gasPrice|maxFeePerGas/maxPriorityFeePerGas,type 0-2,chainId`; type 3/4 / `authorizationList` / blobs are refused, `gasPrice` is dropped only when `maxFeePerGas` is present; a lone `maxPriorityFeePerGas` keeps it), `getEvmWalletConnectTxDigest` is keccak of its sorted JSON, `classifyEvmTxRisk` yields `{level:none|warn|danger, kind, reasons, rows}` (danger = unlimited/≥2^128 approve, `setApprovalForAll(true)`, unknown selector, contract creation, malformed; bounded `approve` is only warn because ERC-20 and ERC-721 share the selector), `reviewEvmWalletConnectTx` never throws. Both modals (mobile `src/components/WalletConnectTransactionModal.js`, web `WalletConnectTransactionModal/index.jsx`) snapshot the request on open (web keys the modal by request id in `Sidebar`), render the request screen described in the next note, and gate Confirm behind an "I understand" checkbox for danger. The approval payload carries `reviewedTxDigest` + `reviewedRequestId`; the `walletConnect` thunk rebuilds the tx from `state.walletConnect.transactionRequestData`, refuses with code 5000 "Request changed after review" on any mismatch, uses `tx.from` for the wrong-account check, hands the executor the store-derived object, and always dispatches `clearWalletConnectTransactionData({id})`. `EVMChain.signRawTransaction` populates then signs `toEthersTransactionRequest(tx)` (so eth_signTransaction returns a broadcastable raw tx); `sendRawTransaction` feeds the same object to `createSendTransaction`. `service/walletconnect.js` answers any new `session_request` with JSON-RPC `-32002` ("A request is already pending in the wallet", log `session_request.busy_rejected`) while `transactionModalVisible` is true; auto-answered methods still reply, and a redelivery of the id already on screen is ignored. `subscribeWalletConnectEvent` is idempotent per WalletKit client (module-level `subscribedClient`/`requestIds`, old listeners removed with `off` on re-init): it is called on every pairing (`createWalletConnection`) and once per restored session (`subscribeWalletConnect`), and before the guard each call stacked another handler set, so one request was processed N times and its own duplicates busy-rejected it (`walletconnect.subscribe.test.js`). The thunk suite `walletsSlice.walletConnect.test.js` needs mobile mocks and is excluded from web jest like `walletSlice.test.js`.
- **WalletConnect request screen + preview**: what the request screen shows is built once by `helper/walletConnectRequestView.js` (`buildWalletConnectRequestView`, pure, tested) from the reviews the modal already computes (`evmReview` with the fee check, `batchReview`, `signReview`, `requestReview`), the signing wallet's coins (`selectWalletConnectSignerCoins`) and the preview: title, `assets`, `details` (`first` + Show more `more`, one set per call for `wallet_sendCalls`), `warning` (the reviews' own levels and reasons), `raw`. Mobile renders it with `src/components/WalletConnectRequest/*` (header ✕ = reject, banner, Assets, Details, message card for signatures, Network fee, Raw transaction view, tick, one Confirm). The view never decides risk: the modal still computes `needsAcknowledgement` / `approveDisabled` and passes them in as `gate`; the one wording change is that, once a preview is ready, the undecodable-call reason says the balance changes come from a simulation (the tick stays). The preview (`service/walletConnectSimulation.js`, display only, never changes what is signed) runs on our own nodes: EVM `eth_simulateV1` with `traceTransfers` over `allRpcUrls` (a node answering -32601 / "not available" is skipped and remembered per chain+url in memory; free public nodes cover ~11 EVM chains), Solana `simulateTransaction` with the writable accounts' jsonParsed before/after state (raw JSON-RPC: web3.js refuses that option; lookup tables resolved; `finalized`), Tron `wallet/triggerconstantcontract` (with any TRC-10 `call_token_value`); `helper/walletConnectAssetChanges.js` turns each answer into the signer's net changes (tests use recorded mainnet answers in `helper/__fixtures__/simulation`). States: `ready`, `unavailable` (no node has the call / chain not covered), `failed` (nodes errored or 8 s), `unreadable` (the node answered but the answer or one of its events could not be read — the parsers return status `unreadable`, never "nothing moved", so a made-up event cannot hide the real changes beside it) — while loading, unavailable, failed or unreadable the card shows what the request itself sends (coin value, ERC-20 / TRC-20 `transfer`, TRX / TRC-10), grey, marked "From the request, not simulated", and `failed` offers Try again (the modal's effect is keyed by request id + a retry counter). Solana counts a token account handed to another owner, or the wallet account given to a program, as its whole balance leaving. The preview reads balances only: an empty one says "No balance changes found. Approvals and permission changes are not shown here.", and the unknown-call reason it replaces says the same and that a contract can act differently when sent (simulations are detectable: we send only from/to/data/value). An approval has no Assets card once a successful preview shows it moves nothing (until then the card shows the state), unless it also sends coin; a token call (approve, transfer, transferFrom, setApprovalForAll) that sends coin always has a Value row in Details. The Site row shows the host Verify reported (confirmed, another domain, or a scam) over the site's own URL, and "Not verified" for anything Verify did not confirm. Tokens not in the signing wallet's coins are never shown verified or priced; one our active coin list names by chain + exact contract (`service/catalogTokens.js`: `/list-crypto` read once an hour in memory, a lookup waits at most 3 s; EVM hex in any case, other chains exact) shows the list's symbol, name and icon, tagged "Not in this wallet" (`listed: true`); a symbol the contract reports never brings an icon. Fiat only for coins we have a rate for. **Tron network fee**: Tron burns the TRX a failed transaction used, so `service/walletConnectNetworkFee.js` → `TronChain.estimateWalletConnectFee` → `helper/tronNetworkFee.js` works out the exact fee: energy from `triggerconstantcontract` (penalty included), the contract creator's share per `consume_user_resource_percent` capped by its free energy and `origin_energy_limit`, the wallet's staked energy first, its whole share (staked included) capped by `fee_limit`; bandwidth from staked or free only when either covers every byte; a send to an address the node answers `{}` for pays the 1 TRX system fee + 0.1 TRX unless staked bandwidth covers it (not `checkNewAccount`: a contract's account has no `create_time`). The view's `networkFee` fills the fee card; `getWalletConnectNetworkFeeGate` holds Confirm until the answer (8 s cap) and blocks it when the wallet cannot pay or the fee limit is too low; no answer only warns on Tron. **EVM and Solana network fee** (same card, same gate): EVM single tx — `EVMChain.estimateWalletConnectFee` gives the node's gas estimate (always, so a site limit below it shows), `getFeeData` and the sender's balance; the view prices them with `helper/evmNetworkFee.js` the way ethers `populateTransaction` fills in what the site left out (likely fee = gas used × min(max fee, base fee + tip), "Up to" = limit × max fee; base fee = (maxFeePerGas − tip) / 2 from ethers), with the saved Advanced settings (`customFee`) applied, so the gate re-checks a custom fee; blocked on `gas_limit` (site limit < estimate: runs out of gas, still pays) or `balance` (value + max fee > balance; the node would refuse it); no answer → the site's own limit × price ("Max set by the site") or "Could not be worked out", no warning. L1 data fees of OP-stack chains are not included. Solana — `SolanaChain.estimateWalletConnectFee` (raw JSON-RPC over premium + free nodes) adds the node's `getFeeForMessage` per transaction (the fee worked out from the transaction, `getSolanaFeeFacts`, when the node has none for that blockhash) for the transactions the wallet pays, plus SOL its System transfers / new accounts send (a lower bound), against `getBalance`; `helper/solanaNetworkFee.js`; "Paid by the site" when another account pays; the review's "Network fee (max)" row moves out of Details into the card. `wallet_sendCalls` has no fee card. Log `walletconnect.network_fee` {chain, method, state, problem, ms}. Log: `walletconnect.simulation` {chain, method, state, status, ms}. **Advanced (⚙, single EVM tx only, `view.canEditFees`)**: fee, nonce and gas limit, never receiver/amount/data. The sheet is the Transfer `AdvancedFeesSheet` with optional `showGasLimit` / `noncePlaceholder` / `doneLabel` / `onDone` (mobile state in `src/components/WalletConnectRequest/useWalletConnectFeeSettings.js`); presets and input checks are `helper/walletConnectFeeSettings.js` (Site, Recommended = max(gasPrice, maxFeePerGas) like Transfer, Custom; defaults from `fetchEvmWalletConnectFeeDefaults`, incl. the pending nonce). Only a Save counts; the approval carries `feeOverrides`, which the thunk validates (`helper/walletConnectFeeOverrides.js`: five keys, non-negative integers, gas limit 21000–30000000, nonce ≤ 2^64−2, the tx's own fee family, tip ≤ max fee, nothing for batches/signatures) and applies to the store-rebuilt tx only AFTER the digest check; anything else → 5000 "Fee settings not valid", nothing signed. The digest and the risk/tick rules stay on the dApp's own request; the fee card then shows "Custom" with the recomputed max fee. **Approval amount (Edit on the Amount row)**: `helper/walletConnectApprovalEdit.js` finds the editable shapes — a 68-byte EVM `approve(address,uint256)`, EIP-2612 `Permit` with a declared uint256 `value` (not DAI's `allowed`), Permit2 `PermitSingle` (uint160), an unsigned single-`TriggerSmartContract` Tron approve whose JSON rebuilds to its own hex — never a revoke, `PermitBatch`, transfer permit or a call in a batch; `service/walletConnectApprovalToken.js` offers it only for a fungible token (in the signer's coins, else `decimals()` and ERC-165 not ERC-721 via `isNftContract`; no answer in 8 s = no edit, ERC-20 and ERC-721 share the selector). The screen (`useWalletConnectApprovalEdit` + `ApprovalAmountSheet`: site's amount or custom in token units) re-reviews the edited request for the banner, the tick and Raw; the digest stays the dApp's. The approval carries `approvalAmount` (decimal string); the thunk applies it to the store's copy only after the digest check and before the fee overrides — typed data and the Tron tx are re-read from the pending request (topic, id, chain and method must match, and it must equal the copy the screen reviewed — parsed typed data, Tron `raw_data_hex` + `txID` — via `isSameReviewedRequest`, else 5000 "Request changed after review"), the token is checked again, Tron gets a new `raw_data_hex`/`txID` from TronWeb's encoder (`helper/tronTxRebuild.js`) — and refuses anything else with 5000 "Approval amount not valid" (log `walletconnect.approval_edit_refused` {method, chain_name, reason}).
- **Solana broadcast** (`cryptoChain/chains/SolanaChain.js`, see `docs/solana-dropped-transactions.md`): Solana has no mempool, so the RPC that receives a transaction is its only route to the leader; QuickNode (premium, via the proxy) accepted and then dropped ~50 % of our sends. Root cause per QuickNode docs: only non-duplicate transactions paying ≥ their `recommended` fee go through their staked (SWQoS) route, and ours always paid the 5,000 µL/CU fallback because `getRecentPrioritizationFees` returns per-slot MINIMUM fees (0 on mainnet). `getPriorityFee` now calls `qn_estimatePriorityFees` (`api_version: 2`, needs the Priority Fee API add-on) on the premium URL and uses `recommended` +10 % (fallback `PRIORITY_FEE_FALLBACK_MICRO_LAMPORTS` 100k with log `solana.priority_fee_fallback`, cap `PRIORITY_FEE_MAX_MICRO_LAMPORTS` 2M trims only the buffer; when `recommended` itself is above 2M it throws a "The Solana network is congested…" error, logged `solana.priority_fee_above_cap`, which the estimate thunk shows on Transfer, rather than paying below the staked-route threshold); `getSimulationUnits` adds a 10 % CU margin (integer percent, floats round 495 up to 496) and returns no price when no units were simulated. Since 9 Oct 2026 slots are 200 ms (blockhash lives ~30 s) and since 21 Oct Alpenglow makes `confirmed` ≡ `finalized` (`confirmed` is slated for removal), so blockhash, `preflightCommitment` and `getBlockHeight` all use `finalized`. `broadcastRawTransaction` sends the SAME signed bytes to premium + every free RPC at once (`Promise.allSettled`; one acceptance or "already been processed" = sent; all JSON-RPC rejections → throws `preflightRejected` (+ `blockhashNotFound`), any transport error → throws `maybeSent`, never re-sign). `signAndBroadcastMessage` (send/sendToken/NFT/staking) refreshes the blockhash right before signing, runs the first round with preflight (error prefix `SOLANA_PREFLIGHT_REJECTED_PREFIX` → "Transaction not sent" toast), re-signs once only when every RPC said "Blockhash not found" (a second such round is sent without preflight), then `rebroadcastUntilSettled` re-sends the same bytes every 1 s until the signature shows up or the blockhash expires. A module-level map signature → `lastValidBlockHeight` lets `waitForConfirmation` turn an expired, never-seen send into `{status: 'dropped'}` as soon as the height is past it (`isPastBroadcastDeadline`), not after sendFunds' 75 s poll (`sendFunds`: "No funds were sent" toast, status 1, `send.dropped` log). Swap legs share the fan-out + rebroadcast but not the map; WalletConnect `sendRawTransaction` is still single-RPC. The proxy worker (`dokwallet-worker`, `src/services/chains/solanaChain.js`) also fans every `sendTransaction` body out to all premium Solana upstreams (QuickNode first; a JSON-RPC `result` wins, else the first entry's answer); everything else, incl. `qn_estimatePriorityFees`, stays on failover, so QuickNode must stay first in `PREMIUM_RPC_URLS.solana`. Tests: `SolanaChain.broadcast.test.js` (node jest config; web3.js assigns `getBlockHeight` per instance, so the test subclasses `Connection` to stub it).
- **Error reporting (Sentry)**: `@sentry/react-native`, one project per variant (`DOK_WALLET_SENTRY_DSN` / `KIML_WALLET_SENTRY_DSN`, selected by `wlName` in `src/utils/wlData.js`). All observability goes through `src/services/logger` (`setSentryEnabled` — Sentry starts only once `settings.errorReporting` is `true`, set by the consent modal or Settings; called from `Main`, it also mirrors the choice into a plain MMKV instance `dok.errorReporting` (key `enabled`) that `index.js` reads through `startSentryIfChosen()` before `require('./App')`, so users who agreed get startup and storage-bootstrap errors reported (`StorageErrorScreen` never mounts `Main`); `wipeAllLocalData` clears it with `clearErrorReportingChoice` — `logger.{debug,info,warn,error}`, `captureError(err, {tags, extra, level})`, `addBreadcrumb`, `setUserContext`); never import `@sentry/*` elsewhere. Captured: uncaught errors + unhandled rejections, native crashes, both ErrorBoundaries, every `console.*` as a Sentry Log, and structured logs at chokepoints (send, wallet create/import, WalletConnect, `dokapi.failed`, every `*/rejected` thunk via a store middleware, navigation/lifecycle/toast breadcrumbs). `user.id` is the persisted `masterClientId`; tag/attribute `variant`. `scrub.js` redacts mnemonics, hex/WIF/xprv keys, sensitive JSON keys and axios bodies in `beforeSend`/`beforeBreadcrumb`/`beforeSendLog`; call sites must still not pass addresses or amounts (only `tx_hash` is allow-listed). Disabled in debug builds unless `SENTRY_ENABLE_IN_DEV=true`; `SENTRY_DEV_TOOLS=true` shows a "Send Sentry test event" row in Settings. No source-map upload yet (JS frames are minified in the dashboard). Migration verify/parse failures (`step=verify` / `step=parse`) carry structure-only diagnostics in `extra`: `leakedPathPatterns` (normalized paths such as `allWallets[*].selectedNft.coin.privateKey x151`), `walletsDiff` / `vaultDiff` (first differing paths with value-free shapes), `walletFieldInventory`, `counts`, `slice`. Dynamic keys (addresses, uuids, derive paths) become `<key>`, strings appear only as `string(len)`; everything is a string VALUE under a neutral key because `scrubObject` drops any key that looks sensitive (`secretPathPatterns` would have been silently removed). Secret field names are also aliased in every diagnostic string (`privateKey`→`PK`, `extendedPrivateKey`→`XPRV`, `phrase`→`MNEM`, `secretCode*`→`SC_*`, other matches → `<sens>`; `SECRET_FIELD_ALIASES` / `SENTRY_SENSITIVE_VALUE_RE`) and problem messages avoid the word "secret": Sentry's server-side `@password:filter` replaces any string VALUE containing `privatekey`/`secret`/`password`/`auth` with `[Filtered]` (it wiped KIMLWALLET-APP-8's patterns); `_meta` on the raw event (`/api/0/organizations/<org>/issues/<id>/events/latest/`) names the rule and the original length. `verify` failures also carry `leakContext` (aliased parent/grandparent shapes per pattern) and `sliceRootInventory`.
- **Node Polyfills**: Uses `rn-nodeify` for crypto, stream, etc.
- **CI/CD**: Codemagic configuration in `codemagic.yaml`
- **Theming**: Context-based theming via `ThemeContext`
- **Splash Screen**: Handled via `react-native-bootsplash` (initialized in `src/components/main.js`)

## Redux Structure

Key selectors and slices from `dok-wallet-blockchain-networks/redux/`:
- `currency/currencySlice`: `fetchAllCoins`, `fetchAllSearchCoins`
- `currency/currencySelectors`: `selectAllCoins`, `selectAllActiveCurrencies`, `isAllCoinsLoading`
- `wallets/walletsSlice`: `createWallet`, `setCurrentCoin`, `sendFunds`
- `wallets/walletsSelector`: `selectUserCoins`, `selectCurrentWallet`, `getCurrentWalletPhrase`
- `currentTransfer/`: Transfer state management with fee options
- `settings/settingsSelectors`: `getLocalCurrency`

## Development Notes

- After switching branches that add or remove native deps, let `yarn install` finish before starting the Android build. The RN settings plugin re-runs `react-native config` only when the SHA of `yarn.lock`/`package.json`/`react-native.config.js` changes, and stamps the new SHAs even if `node_modules` is still the old branch's; a build that starts mid-install pins a config missing the new module (symptom: Nitro "HybridObject X has not yet been registered", e.g. `MMKVFactory`, and `StorageErrorScreen` at launch). Fix: `rm -rf android/build/generated/autolinking` and rebuild.
- When running locally on Android, set `android:usesCleartextTraffic="true"` in AndroidManifest.xml (both main and debug). Set to false for release builds.
- The postinstall script runs `rn-nodeify` and `patch-package` automatically
- Patches are stored in the `patches/` directory
- Component imports use path aliases (e.g., `import X from 'components/X'`)
- Bottom sheets use `@gorhom/bottom-sheet` with `DokBottomSheet` wrapper
- New app services should prefer small feature folders under `src/` instead of adding more code into the blockchain submodule unless the concern is truly shared chain logic.
- `DokApi` is the app/backend seam. Cross-cutting backend request headers should be attached there rather than scattered across individual service calls.
