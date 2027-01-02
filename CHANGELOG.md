# Changelog

All notable changes to the iOS and Android apps built from this repository are listed here, newest first.

Entries are grouped by the month the change was merged into `main`, with a link to its pull request. Store version numbers are set at build time by Codemagic (`codemagic.yaml`); each store release includes every change merged before its build.

Since 29 December 2026 every release build has its own tag, named after the app, platform, version and build number, for example `kimlwallet-ios-v0.0.46-build1`. The tag holds exactly the code of that build; see [Releases](https://github.com/KM-opensource-crypto-wallet/mobile_app/releases).

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## 2026-12

Builds of 31 December 2026, with every change listed below:

| App | Version | Build | Tag |
| --- | --- | --- | --- |
| Dok Wallet Android | 3.48 | 10338 | `dokwallet-android-v3.48-build10338` |
| Dok Wallet iOS | 2.65 | 1 | `dokwallet-ios-v2.65-build1` |
| KIML Wallet Android | 0.0.65 | 117 | `kimlwallet-android-v0.0.65-build117` |
| KIML Wallet iOS | 0.0.47 | 1 | `kimlwallet-ios-v0.0.47-build1` |

Builds of 29 December 2026, with every change listed below except those of [#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171):

| App | Version | Build | Tag |
| --- | --- | --- | --- |
| Dok Wallet Android | 3.47 | 10337 | `dokwallet-android-v3.47-build10337` |
| Dok Wallet iOS | 2.64 | 1 | `dokwallet-ios-v2.64-build1` |
| KIML Wallet Android | 0.0.64 | 116 | `kimlwallet-android-v0.0.64-build116` |
| KIML Wallet iOS | 0.0.46 | 1 | `kimlwallet-ios-v0.0.46-build1` |

### Added
- Contacts can be saved for XRP, THORChain, Cardano and Robinhood, and a contact can have a memo or tag on networks that use one. It is taken from a scanned code and filled in when the contact is chosen ([#165](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/165)).
- Staked DOT and ADA rewards are shown and counted in the total, with a note that they cannot be sent from the wallet ([#165](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/165)).
- The confirm screen of a swap says when the route sets no minimum for what is paid out ([#165](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/165)).
- Staked TRX can be unstaked in the app ([#167](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/167)).
- The confirm screens of a swap and a sale say what is missing, with the numbers, when the balance does not cover the amount and the fee ([#167](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/167)).
- The coin scan says how many coins it could not check, and the coin list says when it could not be loaded ([#169](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/169)).
- Error reports are now opt-in: the app asks once whether to send crash and error reports, and Sentry starts only after the user agrees. For users who agreed it then starts at launch, so startup and storage errors are reported too. A Settings switch changes the choice later, and Delete all data clears it ([#154](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/154)). Removed again in [#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171).
- Security policy (`SECURITY.md`) describing how the app protects keys and funds and how to report a vulnerability privately ([#154](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/154)).
- Bug bounty in the README: scope, rules, rewards (at least $100 for a critical issue that can lose user funds), disclosure and safe harbor ([#154](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/154)).
- Issue templates for bug reports, feature requests and general issues, with a guide to reporting issues in the README ([#154](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/154)).
- New screen for requests of connected sites: what the request sends or is expected to change, its details, the network fee and the raw transaction. The fee, nonce and gas limit of a single EVM transaction can be changed under Advanced, and the amount of an approval can be changed ([#158](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/158)).
- A request of a connected site for several calls at once shows the network fee, and cannot be confirmed when the wallet cannot pay it ([#159](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/159)).
- A transfer of a token that takes a fee shows the token fee and what the receiver gets ([#163](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/163)).
- A Lightning deposit that is smaller than its fee says "Too small to claim now" ([#163](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/163)).
- A notice about inscriptions and runes on the Taproot receive page and the Bitcoin send form ([#161](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/161)).
- A swap warns when an own payout address is chosen on a network that uses memos ([#161](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/161)).

### Changed
- OneSignal and Firebase, which deliver transaction notifications, run only for users who have such a notification ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- A released version writes nothing into the log of the phone ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- Bitcoin, Litecoin, Dogecoin and Bitcoin Cash payments spend as few coins as possible: one when one is enough, else first the coins of one address. This keeps the fee low and links fewer addresses ([#167](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/167)).
- Swap slippage can be set from 0.01% to 50% ([#167](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/167)).
- Payments carry only the text the user or the provider wrote; the wallet no longer adds its own name ([#167](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/167)).
- Bug bounty rewards are set by severity: $100 critical, $50 high, $20 medium, nothing for low. Issues that need a rare condition (an approved malicious dApp, a dishonest third party, someone with access to the device, an uncommon setup) are rated Low; an issue is rewarded once; rewards are paid in stablecoins. Applies to reports from 18 December 2026 ([#160](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/160)).
- The license exception for the WalletConnect / Reown SDK names exactly the packages it covers ([#154](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/154)).
- iOS no longer declares location or photo library read access: OneSignal's unused location module is left out of both platforms (react-native-onesignal 5.6.1), and the photo library code in react-native-share, react-native-fs and react-native-video that the app never calls is patched out. iOS asks only to save QR code images to Photos ([#153](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/153)). This replaces the photo library read access briefly declared in [#151](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/151).
- iOS asks for permission only to save QR codes to Photos, and no longer asks for microphone access ([#149](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/149)).
- BugfenderSDK, which is no longer bundled, removed from the third-party exception in the license ([#148](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/148)).
- Polkadot: the send form asks to leave at least 0.01 DOT, not 1.1 DOT ([#163](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/163)).
- Logout goes straight to the sign-in screen ([#159](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/159)).

### Removed
- Error reports (Sentry) and the usage statistics of WalletConnect and of Google's QR code reader. WalletConnect's server also no longer gets readable details of a request beside the encrypted message. The app has no tracking service any more; what earlier versions had saved on the phone for such services is deleted when the app starts ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- The Support ID on the contact and error pages: it only served to find error reports ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- The chat (XMTP messages), with its settings and packages. Messages it had saved on the phone are deleted when the app starts ([#165](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/165)).
- The NFT tab with its screens, and the Moralis packages ([#159](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/159)).

### Fixed
- The OTC page names kimelexchange.com as the provider and links to its terms and risk disclosure ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- An address that consists of zeros only is refused as a receiver on EVM networks, Tron, Solana, Stellar, TON and Aptos ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- A swap on an EVM network is never signed with a higher gas limit than the one behind the confirmed fee; if that is too tight, nothing is sent and the page asks for the new fee ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- Restoring a backup: a token is recognised by its contract, a wallet that is in it twice comes back once, with the coins and addresses of both copies, and every wallet keeps its keys ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- Restoring a backup: two wallets that have one id in the backup are picked and restored one by one, also when one of them, or another wallet with that id, is already in the app ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- A wallet without keys gets them back at sign-in when the storage of an older version still has them ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- The confirm page of a swap pays only the order it shows; when another payment was opened meanwhile, it asks to press Next again ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- A payment a connected site asks for on an EVM network or Tezos costs at most 10 % more than the highest fee on the screen (Tezos: at least 0.0001 XTZ more is allowed), otherwise nothing is signed. A tip that is higher than the one on the screen stays when it fits into this limit, otherwise it is lowered, never below the one on the screen. On rollups the limit includes the L1 data fee at the moment of signing. Without a fee on the screen there is nothing to compare ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- "Add to batch" adds a payment once, also when it is pressed twice ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- A payment of a wallet that was deleted meanwhile is not sent ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- Connected sites on Hedera, Solana, TON and EVM networks: more requests are refused or need "I understand" ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- Connected sites: a request that cannot be read is shown as such and can only be rejected ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- A Bitcoin address that the wallet lists by itself is no longer offered for deletion, because it came back with the next refresh. One that was typed in can be deleted as before ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- "Copy Private Key" works for every Bitcoin address of the wallet, also for those it added later ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- A transaction notification is created only when the phone can receive it; otherwise the app says so. The phone gets more time to get ready for the first one ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- Connected sites, Stellar: a pool deposit or withdrawal shows its two amounts, the price range and the least that is paid out, and names the coins when the request does; otherwise it needs "I understand" ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- Connected sites, EVM networks: the network fee on Polygon is worked out from the base fee of the newest block ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- Connected sites, Tron: an approval on an unknown contract says that it can be for an NFT ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- Connected sites, XRP: token amounts are read as decimal numbers only and shown in plain digits ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- Bitcoin, Litecoin and Lightning: addresses of a SegWit version that is not in use yet are refused ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- Solana: a received token that keeps a fee shows the amount that arrived ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- Connected sites get a short sentence when something fails, without technical details ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- A token payment on EVM networks, Tron and TON that the token contract refused is shown as failed when that is certain. A TON payment without an answer stays "pending" ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- Private keys for Tron and Filecoin must be complete: 64 hex characters. A Filecoin key that an older version showed without its zeros gets a message that says how to complete it ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- BNB Smart Chain and Ethereum: only a text with the form of a name is looked up ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- Unstaking from Maple says that the coins come later ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- Tron: an approval that takes longer than the wait says "Approval not confirmed", not "failed" ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- Restoring wallets from the device or a backup brings back addresses with an own path. The message counts the wallets that cannot come back (when restoring from the device their keys stay there) ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- The Home page names the addresses of the open wallet that did not come back after a restore, all of them with their network, until the user closes the list. It also says where to switch the extra EVM, SOL and TRX addresses on again. A Bitcoin address added as the next one of its row comes back too ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- TON: the fee of the first payment of a wallet is worked out with what setting the wallet up costs, also for a request of a connected site ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- A Bitcoin wallet lists the next 20 addresses after every used one (up to 500 for receiving and 500 for change), also when the user added an address with a much higher number by hand. Before, money received on the addresses from no. 20 on was not shown then ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- Lightning: the history lists Bitcoin payments only ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- A private key that could not be copied is no longer reported as copied, and one that could not be removed from the clipboard is removed when the app comes back ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- Updating the old storage never replaces wallets that were made since ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- A copied private key is marked as private for the system, and iOS removes it after 60 seconds also when the app is closed ([#171](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/171)).
- Bitcoin Cash payments work when the wallet also holds a coin with a CashToken ([#165](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/165)).
- Turning off extra addresses for EVM, Solana and Tron no longer changes the chosen Bitcoin address ([#165](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/165)).
- The note about hidden wallets and Google Drive says that an earlier backup can still have the wallet ([#165](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/165)).
- A payment whose answer was lost is no longer called "failed": the message says that it may have been sent and links to it. A swap, a sale or a payment asked for by a site is paid once when Send is pressed again ([#166](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/166), [#169](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/169)).
- One wallet whose keys are missing no longer stops sign-in: the other wallets open, and that one is named ([#166](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/166)).
- Payments, swaps and approvals keep the coin, wallet and fee they were made for when another wallet is opened or an older answer arrives late ([#166](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/166)).
- Bitcoin, Zcash, Tron, Tezos and Stellar payments are not signed when the fee has clearly risen above the one shown, and the amount that XRP, Stellar and Polkadot keep in an account is left out of the available balance ([#167](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/167)).
- Sending works for USDC and USDT on Aptos, for Solana tokens held in several accounts, and for Filecoin wallets made from a private key ([#167](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/167)).
- An imported Litecoin key opens the address that holds its money, and importing a key says why it is refused ([#167](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/167)).
- Staking lists and balances that could not be read keep the last known values, and rewards are shown in their own coin ([#167](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/167)).
- The transaction history shows one row per transaction with what it moved for the own address, and marks failed and returned payments ([#167](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/167), [#168](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/168)).
- A backup or restore says which wallets or coins are missing ([#168](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/168)).
- Balances, histories and prices keep their last known value when no server answers, instead of showing 0 or an empty list ([#169](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/169)).
- Payment links find a token by its contract, and a QR code for another coin or network gives a warning ([#166](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/166), [#169](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/169)).
- Transaction notifications: the smallest amount is worked out in dollars, and a change the server did not accept is no longer shown as done ([#169](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/169)).
- Google Drive backup keeps every wallet: backing up from a second device or the web wallet no longer replaces a different wallet that has the same name, such as "Main Wallet". Entries now match on the wallet's client ID ([#157](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/157)).
- Coin names, icons and order updated by a catalog sync are no longer reverted by a balance refresh that started earlier ([#154](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/154)).
- Speed up and Cancel show the fee of the replacement that is signed ([#161](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/161)).
- Scheduled payments: "Send now" pays the payment the card shows and counts it as paid once it is sent. One that is overdue by up to 30 days shows its due date ([#161](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/161)).
- Amounts from links and QR codes are cut to the decimals of the coin, and Max with hand-picked Bitcoin coins is exact ([#161](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/161)).
- A scanned code for another coin does not fill in its amount, and takes the old amount out of the form ([#161](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/161), [#163](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/163)).
- A swap finds a token by its contract, and shows a short contract when two coins have the same symbol ([#163](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/163)).
- Picking another currency no longer shows the old rates ([#163](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/163)).
- Add Token: the details of the previous address are cleared, and tokens with 0 decimals work ([#159](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/159)).
- Opening the app on a wallet without connected sites no longer disconnects the sites of the other wallets ([#159](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/159)).
- Manual Backup on the edit screen shows the wallet that is edited, also when another one is open ([#159](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/159)).
- iOS: links with the app's own scheme open the app again ([#158](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/158)).

### Security
- A swap stops when the minimum it would pay out is far below the amount shown ([#165](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/165)).
- The Solana staking list and balance count only stakes this wallet can withdraw, and tokens are not sent to a token account instead of a wallet ([#165](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/165)).
- After a failure, Bitcoin data is asked from our own server again within minutes instead of staying with a public one ([#165](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/165)).
- Transaction notifications of a deleted wallet are removed for this device's owner only ([#165](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/165)).
- WalletConnect requests explain more of what is signed on all supported networks: a request the wallet cannot fully explain needs an extra confirmation, and one known to hand over the account is refused ([#168](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/168)).
- A swap stops when the provider asks for another amount than the one typed in, and more swaps are checked for what they pay out and to which address before they are signed ([#165](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/165), [#167](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/167)).
- The app lock covers windows that are already open on iPhone, and password tries are also limited when the password is changed or the fingerprint is switched on ([#168](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/168)).
- Copies of private keys leave memory together with the keys of their wallet when it is hidden, deleted or reset ([#168](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/168)).
- "Delete all data" also removes the ids of the app check ([#165](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/165)).
- Error reports leave out more forms of keys and recovery phrases, and the fields of links ([#169](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/169)).
- Android backups leave out Lightning data and databases ([#169](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/169)).
- Bitcoin private keys are no longer included in the UTXO and transaction-details requests the app sends to our backend when the Electrum servers can't be reached ([#157](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/157)).
- WalletConnect reviews show more of what a request does: permit amounts come only from the signed fields; Solana requests show SOL that funds new accounts, closed token accounts and burns, and flag other System instructions for the wallet; Bitcoin PSBTs show the network fee and flag a missing or unverifiable input amount or a fee above both 10% of the inputs and 10,000 sats; EVM transactions show the gas limit, say when the network fee is set by the wallet at signing, and warn about an unusually high gas limit ([#157](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/157)).
- EVM addresses are redacted from error reports and logs, including addresses inside URLs and URL-encoded text ([#154](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/154)).
- XRP payments check whether the receiver asks for a destination tag, and the check for look-alike addresses covers swaps too ([#158](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/158)).
- The payment that is sent must match the amount and fee on the confirm screen, otherwise it stops ([#161](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/161)).
- Swap and staking approvals show the address that gets access ([#159](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/159)).
- The request of a connected site must come from the connection of the wallet that signs, and a new warning needs a new "I understand" ([#159](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/159), [#161](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/161)).
- Connections to sites are stored encrypted ([#159](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/159)).
- The Tron private key is no longer written to the Android log ([#158](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/158)).
- A copied private key is removed from the clipboard after 60 seconds, and the protection against screenshots covers every screen and window that shows a secret ([#158](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/158)).
- Signing up never replaces wallets that are already in the app ([#158](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/158)).
- "Delete all data", "Delete Account" and "Forgot password" remove the same data, all of it, also the Lightning data and the transaction notifications ([#158](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/158), [#159](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/159), [#163](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/163)).
- Google Drive backup: the app password is asked first, and old backups without a password are never merged and are rebuilt when they are restored ([#158](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/158)).
- Hidden wallets: their keys are locked with the secret code, and they are hidden again after a logout or when the app locks after opening a link ([#158](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/158), [#159](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/159), [#163](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/163)).
- Lightning connections close on logout and when a hidden wallet is hidden again ([#159](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/159)).
- Buy links must be https and pay out to this wallet, and the sell page loads only https pages ([#158](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/158)).
- Sell Crypto: a return link of MoonPay must match what MoonPay confirmed to our server ([#161](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/161)).
- A payment link or code that gives a field two different values is not used ([#163](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/163)).

## 2026-11

### Added
- WalletConnect approval screen shows request details: typed-data permits and orders, Bitcoin PSBT outputs, and Tron, Solana, Stellar, XRPL and Hedera transactions, with a risk warning. Requests the wallet refuses to sign cannot be approved ([#146](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/146)).
- Batch transaction handling and UI updates ([#142](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/142)).

### Fixed
- Sentry reporting brought in line with the web wallet ([#145](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/145)).
- Batch contract repair ([#144](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/144)).
- Derived key mismatch ([#143](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/143)).

### Security
- WalletConnect requests are checked against the methods allowed for their chain, and sign-message requests on non-EVM chains get the same review as EVM ones ([#146](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/146)).
- More private-key and seed formats are redacted from error reports ([#146](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/146)).

## 2026-10

### Added
- WalletConnect `wallet_getCallsStatus` support ([#139](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/139)).

### Changed
- WalletConnect updates ([#141](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/141)).

### Fixed
- WalletConnect fixes ([#140](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/140), [#133](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/133)).
- Contact support issues ([#138](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/138)).
- Dropped Solana transactions ([#137](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/137)).
- iPhone backup ([#136](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/136)).
- Storage safety ([#134](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/134)).

### Security
- Shell dependency vulnerabilities ([#135](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/135)).

## 2026-09

### Added
- Encrypted secure-storage vault v2 ([#129](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/129), fixes in [#130](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/130) and [#132](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/132)).
- Zcash ([#127](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/127)).
- Arc chain ([#128](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/128)).
- Scheduled payments ([#122](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/122), fixes in [#125](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/125)).
- Sentry error reporting ([#124](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/124)).
- TON, Stellar and XRP in WalletConnect ([#102](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/102)).

### Changed
- The app is licensed under GPL-3.0 ([#131](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/131)).
- Environment variable handling and dependency updates ([#119](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/119)).

## 2026-08

### Added
- Uniswap, ParaSwap and LI.FI swaps ([#96](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/96)).
- Direct Electrum connections for Bitcoin ([#118](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/118)).
- Wallet identifier ([#116](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/116)).

### Fixed
- Bitcoin Lightning ([#121](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/121)).
- Electrum connections and tests ([#120](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/120)).
- Google Drive backup ([#114](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/114)).
- General bug fixes ([#115](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/115)).

### Security
- Dependency vulnerabilities ([#117](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/117)).

## 2026-07

### Added
- Hidden wallets, revealed only by their secret code ([#107](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/107)).
- Robinhood chain ([#112](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/112), [#113](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/113)).

### Fixed
- Coin sync ([#110](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/110)).
- Xcode build ([#109](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/109)).
- Screenshot crash on Android ([#108](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/108)).

## 2026-06

### Added
- Aave staking for USDC and USDT ([#86](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/86)).
- Video tutorials ([#99](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/99)).

### Changed
- React Native 0.86.0 ([#104](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/104)).
- Removed unused device capabilities ([#106](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/106)).
- Payment options hidden ([#105](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/105)).
- White-label app certificate update ([#101](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/101)).

### Fixed
- Address poisoning detection ([#103](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/103)).
- Apple Pay logo ([#100](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/100)).

## 2026-05

### Added
- Up to 100 transactions in EVM history ([#98](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/98)).
- Option to hide small transactions ([#97](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/97)).
- Transaction details ([#93](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/93)).
- Notifications ([#85](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/85)).

### Fixed
- General bug fixes ([#95](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/95)).

## 2026-04

### Added
- App attestation for backend requests ([#89](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/89), [#90](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/90), [#92](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/92)).

### Fixed
- Xcode 26.4 build ([#94](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/94)).
- Coin sync ([#83](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/83)).
- Tron ([#80](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/80), [#81](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/81)).

### Security
- Dependency vulnerabilities ([#84](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/84), [#88](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/88)).

## 2026-03

### Added
- CoinSync ([#59](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/59)).
- Custom Bitcoin derived addresses ([#64](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/64)).
- Custom RPC URL per chain ([#76](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/76)).

### Changed
- Create wallet screen redesign ([#75](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/75)).

## 2026-02

### Added
- Bitcoin Lightning through the Breez SDK ([#53](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/53), [#68](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/68)).
- Encrypted Google Drive backup and restore ([#62](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/62), [#66](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/66), [#67](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/67)).
- Checked state in coin selection ([#63](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/63)).

### Changed
- Buy crypto removed from the white-label app ([#69](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/69), [#70](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/70)).

### Security
- Dependency vulnerabilities ([#72](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/72)).

## 2026-01

### Added
- Advanced fee options: presets, custom gas price and nonce ([#54](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/54)).
- Coin selection when creating a wallet ([#51](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/51)).
- Backup and restore ([#55](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/55), [#61](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/61)).
- "Don't show again" option on modals ([#60](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/60)).

### Changed
- React Native 0.82.1 ([#46](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/46), Android fixes in [#50](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/50)).

### Fixed
- Splash screen stuck on launch ([#57](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/57)).
- Xcode build ([#49](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/49)).
- Codemagic Yarn setup ([#48](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/48)).

### Security
- Dependency vulnerabilities ([#52](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/52), [#56](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/56)).

## 2025-11

### Added
- Login security ([#37](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/37)).
- Buy crypto in the white-label iOS app ([#42](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/42)).

### Changed
- White-label app update ([#39](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/39)).
- OTC card position and alignment ([#35](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/35), [#36](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/36)).

### Fixed
- Modal updates ([#41](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/41)).
- Keyboard issues ([#40](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/40)).
- General bug fixes ([#44](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/44)).

### Security
- node-forge vulnerabilities ([#43](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/43)).

## 2025-10

### Security
- Dependency vulnerabilities ([#34](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/34)).

## 2025-09

### Added
- EIP-7702 batch transactions ([#31](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/31)).
- Sei ([#33](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/33)).
- Chain names ([#30](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/30)).

### Fixed
- EVM issues ([#32](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/32)).
- Android issues ([#28](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/28)).

## 2025-08

### Changed
- Buy crypto removed ([#27](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/27)).
- Android update ([#23](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/23)).

### Fixed
- Staking ([#26](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/26)).
- Links ([#25](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/25)).
- Add Coins screen ([#24](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/24)).

## 2025-07

### Added
- Apple Pay ([#18](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/18)).
- White-label app entitlements, Add Coins and deep links ([#17](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/17)).

### Changed
- White-label app update ([#22](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/22)).
- Buy, sell and swap removed from the white-label app ([#20](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/20)).
- URL update ([#15](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/15)).

### Fixed
- Yarn setup ([#19](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/19)).

## 2025-06

### Added
- Account deletion ([#13](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/13), [#14](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/14)).
- White-label app for iOS ([#10](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/10), [#11](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/11)).

### Fixed
- Coinify issues ([#12](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/12)).

### Security
- Dependency vulnerabilities ([#9](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/9)).

## 2025-05

### Added
- White-label app ([#7](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/7)).
- Filecoin ([#3](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/3), [#5](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/5)).

### Fixed
- Codemagic build ([#6](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/6)).

### Security
- Dependency vulnerabilities ([#8](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/8)).

## 2025-04

### Added
- First public release of the source code.

### Fixed
- Cardano issues ([#2](https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/2)).
