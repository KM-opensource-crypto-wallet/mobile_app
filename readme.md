# KIML Wallet

A non-custodial, multi-chain cryptocurrency wallet for iOS and Android, built with React Native.

Keys never leave the device.

## Features

- **Multi-wallet, multi-chain**: create or import several wallets and pick the coins each one tracks
- **Bitcoin address types**: native SegWit (`bc1q`), nested SegWit (`3…`), legacy (`1…`) and Taproot (`bc1p`), with manual UTXO selection
- **WalletConnect v2**: connect to dApps via Reown WalletKit, including Hedera (HIP-820) and EVM sessions
- **Staking**: create, vote on and withdraw staking positions on supported chains
- **Buy / sell / swap**: fiat on-ramp, off-ramp and token exchange
- **Advanced fees**: fee presets plus custom gas price, gas limit and nonce on EVM chains
- **Batch transactions** and **scheduled payments**
- **Address book** and **QR scanning**
- **Security**: password-derived encrypted vault (PBKDF2 + AES-256-GCM), biometric unlock, encrypted on-device storage, screenshot protection on sensitive screens, Play Integrity / App Attest for backend calls

## Supported networks

Bitcoin, Bitcoin Cash, Zcash, Ethereum and EVM chains (BSC, Polygon, Arc and others), Solana, Cosmos ecosystem, XRP, TON, Tezos, Polkadot, Stellar, Filecoin, Hedera, Aptos, Cardano, THORChain, Tron and Lightning.

Chain integrations live in the [`blockchains`](https://github.com/KM-opensource-crypto-wallet/blockchains) repository, consumed here as the `dok-wallet-blockchain-networks` git submodule and shared with the web wallet.

## Tech stack

| Area | Library |
| --- | --- |
| Framework | React Native 0.86, React 19 |
| State | Redux Toolkit, Redux Saga, Redux Persist |
| Navigation | React Navigation |
| UI | React Native Paper, RNEUI, `@gorhom/bottom-sheet` |
| Storage | `react-native-mmkv` (AES-256), `react-native-sensitive-info` (Keychain / Keystore) |
| Crypto | `react-native-quick-crypto`, TrustWalletCore (native key derivation) |
| Camera | `react-native-vision-camera` |

## Requirements

- Node.js >= 22.11
- Yarn
- Xcode with CocoaPods (iOS)
- Android Studio with an SDK and JDK 17 (Android)
- Watchman (recommended on macOS)

## Getting started

```bash
git clone --recurse-submodules git@github.com:KM-opensource-crypto-wallet/mobile_app.git
cd mobile_app
yarn install            # also runs rn-nodeify and patch-package
cp .env.example .env    # fill in the values you need
```

If you cloned without submodules:

```bash
git submodule update --init --recursive
```

### Shared code

The code for the networks is in the submodule `dok-wallet-blockchain-networks`, which the web wallet uses too. Every commit of this repository names the commit of the shared code it belongs to; the command above takes exactly that one. Run it again after a pull or a change of branch.

`yarn git:update` takes the newest shared code instead, which can be newer than this repository expects. The release builds use it too, so move the link here to the commit of a build before the build is tagged.

The link must name a commit on `main` of [blockchains](https://github.com/KM-opensource-crypto-wallet/blockchains): a commit that is only on a branch can no longer be fetched once that branch is deleted. After a pull request there is merged by squash, move the link here to the commit on `main`.

### iOS

```bash
cd ios && pod install && cd ..
yarn kimlwallet:ios
```

### Android

```bash
yarn kimlwallet:android
```

For local Android builds set `android:usesCleartextTraffic="true"` in both `android/app/src/main/AndroidManifest.xml` and `android/app/src/debug/AndroidManifest.xml`. Set it back to `false` for release builds.

### Environment variables

All configuration comes from `.env` (see `.env.example` for the full list with comments). Values are inlined at bundle time by `react-native-dotenv`. The backend URL, WalletConnect project ids, OneSignal and the secure-storage keychain names are all configured there. Firebase config files (`google-services.json`, `GoogleService-Info.plist`) are not committed; add your own or run `yarn setup:google-services` if you have access to the private config repo.

## Scripts

```bash
yarn start               # Metro bundler
yarn clean:start         # Metro with cache reset
yarn lint                # ESLint (auto-fix)
yarn test                # Jest
yarn build:android:apk   # Release APK
yarn build:android:aab   # Release AAB
yarn clean:android       # Clean Android build
yarn clean:ios           # Clean iOS build
yarn git:update          # Update git submodules
```

## Releases

Every release build has a tag and a page under [Releases](https://github.com/KM-opensource-crypto-wallet/mobile_app/releases). The tag is named `<app>-<platform>-v<version>-build<number>`, for example `kimlwallet-ios-v0.0.46-build1`.

To get the exact code of a build, with the shared code it was built with:

```bash
git fetch --tags
git checkout kimlwallet-ios-v0.0.46-build1
git submodule update --init --recursive
```

Do not run `yarn git:update` after this: it takes the newest shared code instead of the code of the tag.

## Project structure

```
src/
├── assets/        # Images, fonts
├── components/    # Reusable UI components
├── hooks/         # Custom hooks
├── redux/         # Store, persistence and storage bootstrap
├── routers/       # Navigation
├── screens/       # auth/ and main/ screens
├── security/      # Vault crypto and secure store adapters
├── services/      # Logger (developer builds only) and other app services
├── shims/         # Node polyfills for Hermes
├── theme/         # Theming
└── utils/         # Helpers
dok-wallet-blockchain-networks/   # Shared chain logic, redux slices, vault core (submodule)
```

Path aliases resolve from `src/` (for example `import X from 'components/X'`). See `CLAUDE.md` for detailed architecture notes.

## Contributing

Issues and pull requests are welcome. Please run `yarn lint` and `yarn test` before opening a PR. Changes to the submodule must be checked against both the mobile app and the web wallet, and platform-specific code must stay out of the submodule.

## Reporting issues

Open a new issue from the [Issues](https://github.com/KM-opensource-crypto-wallet/mobile_app/issues/new/choose) tab and pick the template that fits:

- **Bug report**: something in the app is not working as expected.
- **Feature request**: an improvement you would like to see in the app.
- **General issue**: anything else, such as a question about the code or the documentation.

Fill in every field the template asks for. For a bug, that includes the platform and version, the steps that lead to the problem, what you expected, and the transaction hash if a transaction is involved.

Never put your recovery phrase, private keys, wallet password or backup file in an issue, a screenshot or a log.

Security problems do not belong in an issue: report them privately as described in [SECURITY.md](./SECURITY.md#reporting-a-vulnerability).

For help with your own wallet, funds or account, contact [KIML Wallet](https://kimlwallet.com/contact) support instead.

## Security

How the app protects keys and funds, and how to report a vulnerability privately, is described in [SECURITY.md](./SECURITY.md). Valid reports are rewarded by our [bug bounty](#bug-bounty).

## Bug bounty

KIML Wallet (KIML View Ltd) pays for valid security reports by severity: see [Rewards](#rewards). Report every security issue privately as described in [SECURITY.md](./SECURITY.md#reporting-a-vulnerability), never in a public issue.

### Scope

Everything that KIML Wallet runs is in scope:

- The iOS and Android apps ([mobile_app](https://github.com/KM-opensource-crypto-wallet/mobile_app)).
- The web wallet at app.kimlwallet.com ([web_wallet](https://github.com/KM-opensource-crypto-wallet/web_wallet)).
- The shared chain code ([blockchains](https://github.com/KM-opensource-crypto-wallet/blockchains)).
- Our backend APIs and the RPC proxy the apps call.
- Our smart contracts, including the EIP-7702 batch contract (`BatchExecutor`).

We are most interested in issues that could:

- expose a recovery phrase, private key, password or backup;
- move funds or sign a transaction the user did not approve;
- show the user a different transaction from the one that is signed;
- bypass the app lock, the encrypted vault or biometric unlock;
- link a user's addresses or identity in a way our privacy policy does not describe.

### Out of scope

- Issues in third-party services we do not run (for example wallets, dApps, RPC providers or exchanges), unless our code uses them in an unsafe way.
- Attacks that need a rooted or jailbroken device, or malware on the device.
- Social engineering, phishing of our staff or users, and physical attacks.
- Denial of service, spam and rate-limit findings.
- Reports from automated scanners with no working proof of impact.
- Missing best practices with no security impact (for example headers or cookie flags).
- Issues that need one of the rare conditions listed under [Rewards](#rewards) are in scope, but rated Low and not paid.

### Rules

- Test only with wallets and accounts you own. Never access, change or move anyone else's funds or data.
- Use testnets where you can. If you need mainnet, use small amounts.
- Do not degrade our services or other users' experience.
- Give us time to fix the issue before you share it (see Disclosure).

### Rewards

We pay by severity:

| Severity | Reward | What it means                                                                                                                                            |
| -------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Critical | $100   | An attacker can take users' funds or keys in normal use of the app.                                                                                      |
| High     | $50    | An attacker can take funds, but only when the user takes an ordinary step in the app that the attacker cannot force, such as sending or swapping.        |
| Medium   | $20    | Users can lose funds, but not to the attacker (for example to network fees or a locked reserve), or an attacker can link a user's addresses or identity. |
| Low      | $0     | No attacker can trigger it, the impact is small, or it needs one of the rare conditions below.                                                           |

These conditions are rare, so an issue that requires one of them is rated Low, even if funds could be lost:

- the user connects the wallet to a malicious or compromised site or dApp, for example over WalletConnect, and approves its request;
- a third party we rely on is dishonest or compromised: an RPC node, an Electrum server, or an exchange or swap provider;
- someone has access to the user's device, browser, unlocked wallet or other accounts, such as their Google Drive;
- an uncommon setup or action: multisig or shared accounts, hidden wallets with particular settings, restoring an old-format backup, or an unusual combination of settings.

We pay only for a valid, in-scope report that is new to us, and only to the first person who reports it. An issue counts once, however many places it appears: further cases of a reported issue, and gaps in a fix we are already making, are not rewarded again. An issue already fixed in our public repositories, including development branches, when you report it is not new.

We pay in stablecoins, such as USDT and USDC (ERC-20, BEP-20, Base, Arbitrum, Polygon, etc.) to the address you give us, after we have confirmed the report. These rules apply to reports we receive from 18 December 2026.

### Disclosure

Please keep the details private until 30 days after we have released a fix, so users have time to update: fixes reach users through App Store, Google Play and web updates, and many install them late. If we have not released a fix 90 days after your report, you may publish then. With your agreement, we credit you when we publish the fix.

### Safe harbor

If you make a good-faith effort to follow this policy, KIML View Ltd:

- considers your research authorised;
- will not take legal action against you or ask anyone to, including under computer misuse laws or our terms of service;
- will make it known that you acted under this policy if anyone else takes action against you.

If you are unsure whether something is allowed, ask us at support@kimlwallet.com before you test it.

## License

KIML Wallet is licensed under the **GNU General Public License v3.0 (GPL-3.0-only)** — see the [LICENSE](./LICENSE) file for the full text.

You may use, study, share and modify this software under the terms of the GPL-3.0. Any distributed derivative work (including a modified or rebranded fork) must also be released under the GPL-3.0 and make its complete corresponding source code available.

**Trademark notice**: the name "KIML Wallet" and its logo are not covered by the GPL. Forks and derived apps must not use this name or logo, or imply endorsement by the original authors, without written permission. Please rename and rebrand your fork.

**Third-party components**: some bundled dependencies ship under their own, non-GPL terms — notably the WalletConnect / Reown SDK (proprietary WalletConnect Community License). Combining them with this GPL-licensed program is covered by the GPL-3.0 §7 additional permission at the end of [LICENSE](./LICENSE); each component still remains subject to its own license terms independently of the GPL. See `license-audit/REPORT.md` for the full dependency-license breakdown.
