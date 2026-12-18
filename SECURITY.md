# Security

How DOK Wallet and KIML Wallet protect your keys and funds on iOS and Android, and how to report a security problem.

## Reporting a vulnerability

Do not open a public issue, discussion or pull request for a security problem. Report it privately in either of these ways:

- Open a [private vulnerability report](https://github.com/KM-opensource-crypto-wallet/mobile_app/security/advisories/new) (the **Security** tab of this repository, then **Report a vulnerability**). Only you and our maintainers can see it.
- Email support@dokwallet.com with the subject **Security report**.

Describe what you found, which app, version or service it affects, the steps to reproduce it or a proof of concept, and what an attacker could do with it. We reply within 3 business days, keep you updated while we work on a fix, and tell you when it is released.

Our bug bounty pays at least $100 for a critical issue that can lose user funds. Its scope, rules, rewards and safe harbor are in the [README](./readme.md#bug-bounty).

## Security architecture

DOK Wallet and KIML Wallet are non-custodial: only the user holds the keys, and nobody else, including us, can move their funds.

### Keys stay on the device

- Recovery phrases and private keys are created or imported on the device and are never sent to our servers or to anyone else.
- The app sends public addresses, never keys, to the blockchain providers and services it uses to show balances and send transactions. Registering a wallet with our backend sends a SHA-256 hash of each of its addresses, the wallet's id and an id of this installation, which links the wallets registered from it. The hashes are not salted, so anyone who already knows an address can match it. We use them to credit the partner a user came from: a new installation is matched to a partner by IP address, and buy and sell orders by their address hash. Registrations stay on our backend when a wallet is hidden or deleted.

### Encrypted vault

- Recovery phrases and private keys are kept in a vault encrypted with AES-256-GCM under a random data key. Each ciphertext is bound to its purpose, so one kind of encrypted item cannot be passed off as another.
- The data key is itself encrypted with a key derived from the wallet password using PBKDF2-HMAC-SHA256 with 600,000 iterations. The password is never stored; a wrong password simply fails to decrypt.
- The vault lives in the iOS Keychain or in Android storage protected by the Android Keystore.
- The rest of the app's state (wallet names, addresses, settings, history) is stored in an AES-256-encrypted database whose random key is also kept in the Keychain or Keystore. Keys are stripped out of that state before it is written.

### Unlock and biometrics

- The vault opens only after the password, or a biometric check, is accepted.
- Biometric unlock is optional and is set up only after a successful password unlock. If the device cannot protect the biometric copy at the required level, the app refuses to store it rather than accept weaker protection.
- After the lock time set in Settings, the app asks for the password or biometrics again when it comes back to the foreground.
- The login and custom derivation screens block screenshots and screen recording.

### Device and backups

- Android backup and device-transfer rules exclude the app's encrypted database and secure preferences.
- On iOS, the app's files are encrypted by the system and unreadable while the device is locked.

### Approving transactions

- WalletConnect requests are decoded and shown before approval: the recipient, amounts, token approvals, typed-data permits and orders, and transactions on supported non-EVM chains. Risky requests, such as unlimited token approvals or calls the wallet cannot decode, need an extra "I understand" confirmation.
- For EVM transactions and batches, the app signs exactly the request the user reviewed: if the request changes after it was shown, the app refuses it.
- Batch sending (EIP-7702) delegates the account only to our `BatchExecutor` contract, which only the account itself can call. Authorizations are always bound to one chain and to that contract or to revoking the delegation.

### Our backend

- Calls to our API carry Apple App Attest (iOS) or Google Play Integrity (Android) proof that they come from a genuine copy of the app.

### Error reports

- Crash and error reports are opt-in. The app asks on first launch whether to send them to Sentry, and Sentry starts only after the user agrees; from then on it starts as the app launches, so errors during startup are reported too. The choice can be changed in Settings at any time; turning reports off stops Sentry. Deleting all data in Settings also clears the choice, and the app asks again.
- Before anything is sent, reports are scrubbed of recovery phrases, private and extended keys, passwords, request bodies and EVM wallet addresses.

### Limits

- A rooted, jailbroken or otherwise compromised device, or malware with access to the screen or keyboard, can defeat these protections.
- Balances, history, fees, nonces and unspent outputs (UTXOs) come from blockchain RPC providers and our RPC proxy, or from a custom RPC URL you add. The wallet does not run a light client, so it trusts what those providers return. A dishonest provider cannot sign anything, but it can show wrong balances, and the fees, nonces and UTXOs it returns go into the transactions you sign: it could raise a fee or make a transaction fail or get stuck. The send screen shows the fee before you confirm. The Solana priority fee is capped; EVM gas prices are not.
- Recovery phrases written down or stored outside the wallet are outside its protection.
