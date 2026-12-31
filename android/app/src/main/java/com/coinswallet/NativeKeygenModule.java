package com.coinswallet;

import android.content.ClipData;
import android.content.ClipDescription;
import android.content.ClipboardManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.PersistableBundle;
import android.util.Log;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.Promise;
import com.onesignal.core.services.SyncJobService;
import com.onesignal.notifications.receivers.BootUpReceiver;
import com.onesignal.notifications.receivers.FCMBroadcastReceiver;
import com.onesignal.notifications.receivers.UpgradeReceiver;
import java.nio.charset.StandardCharsets;
import java.util.Formatter;

import java.security.SecureRandom;
import wallet.core.jni.HDWallet;
import wallet.core.jni.CoinType;
import wallet.core.jni.PrivateKey;
import wallet.core.jni.Mnemonic;
// import WritableMap
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.bridge.Arguments;
import com.coinswallet.coins.*;
import java.util.*;
// import org.walletconnect.*;
// import com.satoshilabs.trezor.lib.protobuf.TrezorType;
// import com.satoshilabs.trezor.lib.protobuf.TrezorMessage;

public class NativeKeygenModule extends ReactContextBaseJavaModule {
  private static ReactApplicationContext reactContext;

  static {
    System.loadLibrary("TrustWalletCore");
    Class<?> ethereumCoinClass = EthereumCoin.class;

  }

  public void loadCoins() {
    Class<?> ethereumCoinClass = EthereumCoin.class;
    CoinFactory.registerCoin("ethereum", EthereumCoin::new);
    CoinFactory.registerCoin("tron", TronCoin::new);
    CoinFactory.registerCoin("bitcoin", BitcoinCoin::new);
    CoinFactory.registerCoin("solana", SolanaCoin::new);
    CoinFactory.registerCoin("litecoin", LiteCoin::new);
    CoinFactory.registerCoin("ripple", RippleCoin::new);
    CoinFactory.registerCoin("thorchain", ThorCoin::new);
    CoinFactory.registerCoin("tezos", TezosCoin::new);
    CoinFactory.registerCoin("cosmos", CosmosCoin::new);
    CoinFactory.registerCoin("polkadot", PolkadotCoin::new);
    CoinFactory.registerCoin("ton", TonCoin::new);
    CoinFactory.registerCoin("dogecoin", DogeCoin::new);
    CoinFactory.registerCoin("aptos", AptosCoin::new);
    CoinFactory.registerCoin("bitcoin_cash", BitcoinCashCoin::new);
    CoinFactory.registerCoin("cardano", CardanoCoin::new);
    CoinFactory.registerCoin("filecoin", FilecoinCoin::new);
    CoinFactory.registerCoin("bitcoin_legacy", BitcoinLegacyCoin::new);
    CoinFactory.registerCoin("bitcoin_segwit", BitcoinSegwitCoin::new);
    CoinFactory.registerCoin("bitcoin_taproot", BitcoinTaprootCoin::new);
    CoinFactory.registerCoin("zcash", ZcashCoin::new);
    // Add similar lines for other coin classes
  }

  NativeKeygenModule(ReactApplicationContext context) {
    super(context);
    reactContext = context;
    loadCoins();
  }

  @Override
  public String getName() {
    return "NativeKeygen";
  }

  private String byteArrayToHex(byte[] bytes) {
    Formatter formatter = new Formatter();
    for (byte b : bytes) {
      formatter.format("%02x", b);
    }
    String hex = formatter.toString();
    formatter.close();
    return hex;
  }

  // A coin holds the phrase, so it is made for each call and never kept: the
  // phrase would stay in memory after "Delete all data".
  @ReactMethod
  public void generateMnemonic(Promise promise) {
    // Generate a new mnemonic
    try {
      HDWallet wallet = new HDWallet(128, "");
      String mnemonic = wallet.mnemonic();
      promise.resolve(mnemonic);
    } catch (Exception e) {
      if (BuildConfig.DEBUG) Log.e("coinswallet", "in generateMnemonic, exception" + e.toString());
      promise.reject("E_INVALID_MNEMONIC", e);
    }
  }

  @ReactMethod
  public void getWallet(String coinName, String mnemonic,Boolean isTestNet, Promise promise) {
    try {
      CoinFactory.Coin coin = CoinFactory.createCoin(coinName, mnemonic);
      WritableMap result = Arguments.createMap();
      result.putString("address", coin.getNewAddress(isTestNet));
      result.putString("privateKey", coin.getPrivateKey(isTestNet));
      result.putString("publicKey", coin.getPublicKeyHex());
      result.putString("extendedPublicKey", coin.getExtendedPublicKey(isTestNet));
      result.putString("extendedPrivateKey", coin.getExtendedPrivateKey(isTestNet));
      // Coins with a BIP44 account base path (the bitcoin address types)
      // ship their receive/change address window with the wallet.
      if (!coin.accountBasePath(isTestNet).isEmpty()) {
          result.putArray("deriveAddresses", coin.getDeriveAddresses(isTestNet));
      }
      promise.resolve(result);
    } catch (Exception e) {
      promise.reject("E_INVALID_MNEMONIC", e);
    }
  }

  @ReactMethod
  public void getDeriveAddresses(String coinName, String mnemonic,Boolean isTestNet, Promise promise) {
    try {
      CoinFactory.Coin coin = CoinFactory.createCoin(coinName, mnemonic);
      WritableMap result = Arguments.createMap();
      result.putArray("deriveAddresses", coin.getDeriveAddresses(isTestNet));
      promise.resolve(result);
    } catch (Exception e) {
      promise.reject("E_INVALID_MNEMONIC", e);
    }
  }
  @ReactMethod
  public void getDeriveAddressRange(String coinName, String mnemonic, Boolean isTestNet, int chainIndex, int startIndex, int count, Promise promise) {
    try {
      CoinFactory.Coin coin = CoinFactory.createCoin(coinName, mnemonic);
      WritableMap result = Arguments.createMap();
      result.putArray("deriveAddresses", coin.getDeriveAddressRange(chainIndex, startIndex, count, isTestNet));
      promise.resolve(result);
    } catch (Exception e) {
      promise.reject("E_INVALID_MNEMONIC", e);
    }
  }

  @ReactMethod
  public void addCustomDerivation(String coinName, String mnemonic,String derivePath,Boolean isTestNet, Promise promise) {
    try {
      CoinFactory.Coin coin = CoinFactory.createCoin(coinName, mnemonic);
      WritableMap result = Arguments.createMap();
      result.putMap("account", coin.addCustomDerivation(derivePath, isTestNet));
      promise.resolve(result);
    } catch (Exception e) {
      promise.reject("E_INVALID_MNEMONIC", e);
    }
  }

  @ReactMethod
  public void generatePrivateKey(Promise promise) {
    try {
      byte[] privateKeyBytes = new byte[32];
      SecureRandom random = new SecureRandom();
      random.nextBytes(privateKeyBytes);
      String privateKeyHex = byteArrayToHex(privateKeyBytes);
      promise.resolve(privateKeyHex);
    } catch (Exception e) {
      promise.reject("ERR_UNEXPECTED_EXCEPTION", e);
    }
  }

  // The parts that start OneSignal without the app: a push, a restart of the
  // phone, an update, its background job. Android keeps this over updates.
  @ReactMethod
  public void setOneSignalReceivers(boolean enabled, Promise promise) {
    try {
      Context context = getReactApplicationContext();
      for (Class<?> part : new Class<?>[] {
          FCMBroadcastReceiver.class, BootUpReceiver.class,
          UpgradeReceiver.class, SyncJobService.class}) {
        context.getPackageManager().setComponentEnabledSetting(
            new ComponentName(context, part),
            enabled ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED
                : PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
            PackageManager.DONT_KILL_APP);
      }
      promise.resolve(null);
    } catch (Exception e) {
      promise.reject("E_ONESIGNAL_RECEIVERS", e);
    }
  }

  // For a private key: marked as sensitive, so that Android 13 and newer do not
  // show it in the preview. `seconds` is for iOS only: Android has no end time.
  // "" empties the clipboard.
  @ReactMethod
  public void setSecretClipboard(String text, double seconds, Promise promise) {
    try {
      ClipboardManager clipboard = (ClipboardManager)
          getReactApplicationContext().getSystemService(Context.CLIPBOARD_SERVICE);
      if (text.isEmpty() && Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        clipboard.clearPrimaryClip();
      } else {
        ClipData clip = ClipData.newPlainText(null, text);
        PersistableBundle extras = new PersistableBundle();
        extras.putBoolean(ClipDescription.EXTRA_IS_SENSITIVE, true);
        clip.getDescription().setExtras(extras);
        clipboard.setPrimaryClip(clip);
      }
      promise.resolve(null);
    } catch (Exception e) {
      // No message of the error: it could hold the text.
      promise.reject("E_CLIPBOARD", "The clipboard could not be changed");
    }
  }

    @ReactMethod
    public void getLegacySecureValue(String legacyPrefsName, String key, Promise promise) {
        try {
            SharedPreferences prefs = getReactApplicationContext().getSharedPreferences(
                    legacyPrefsName,
                    Context.MODE_PRIVATE
            );
            String value = prefs.getString(key, null);
            promise.resolve(value);
        } catch (Exception e) {
            promise.reject("E_LEGACY_READ_ERROR", "Failed to read legacy value: " + e.getMessage(), e);
        }
    }

    /**
     * Clears all values from the legacy SharedPreferences.
     * Can be called after migration is complete.
     */
    @ReactMethod
    public void clearLegacySecureStorage(String legacyPrefsName, Promise promise) {
        try {
            SharedPreferences prefs = getReactApplicationContext().getSharedPreferences(
                    legacyPrefsName,
                    Context.MODE_PRIVATE
            );
            prefs.edit().clear().apply();
            promise.resolve(null);
        } catch (Exception e) {
            promise.reject("E_LEGACY_CLEAR_ERROR", "Failed to clear legacy storage: " + e.getMessage(), e);
        }
    }

  @ReactMethod
  public void generateWallet2(String mnemonic, Promise promise) {
    try {
      // String projectId = ""; // Get Project ID at https://cloud.walletconnect.com/
      // String relayUrl = "relay.walletconnect.com";
      // String serverUrl = "wss://" + relayUrl + "?projectId=" + projectId;

      // List<String> icons = new ArrayList<>();
      // icons.add("https://raw.githubusercontent.com/WalletConnect/walletconnect-assets/master/Icon/Gradient/Icon.png");

      // AppMetaData appMetaData = new AppMetaData(
      // "Kotlin.Responder",
      // "Kotlin AuthSDK Responder Implementation",
      // "kotlin.responder.walletconnect.com",
      // icons,
      // "kotlin-responder-wc:/request");

      // CoreClient.initialize(serverUrl, ConnectionType.AUTOMATIC, this,
      // appMetaData);

      // AuthClient.initialize(new Auth.Params.Init(CoreClient), new
      // AuthClient.Callback() {
      // @Override
      // public void onError(Error error) {
      // Log.e(tag(this), error.getThrowable().getStackTrace().toString());
      // }
      // });

      HDWallet wallet = new HDWallet(mnemonic, "");
      PrivateKey privateKey = wallet.getKeyForCoin(CoinType.ETHEREUM);

      String address = CoinType.ETHEREUM.deriveAddress(privateKey);
      promise.resolve(address);
    } catch (Exception e) {
      promise.reject("E_INVALID_MNEMONIC", e);
    }
  }

  // @ReactMethod
  // public void generateWalletFromPhrase(String phrase, Promise promise) {
  // try {
  // // Generate a seed from the mnemonic phrase
  // byte[] seed = TrezorType.HDNodeType.newBuilder()
  // .setDepth(0)
  // .setFingerprint(0)
  // .setChildNum(0)
  // .setChainCode(ByteString.copyFrom(new byte[32]))
  // .setPrivateKey(ByteString.copyFrom(new byte[32]))
  // .build()
  // .toByteArray();

  // // Derive the private key for the Ethereum wallet
  // // (m/44'/60'/0'/0/0 according to BIP44)
  // TrezorMessage.HDNodePathType path = TrezorMessage.HDNodePathType.newBuilder()
  // .addAllAddressN(Arrays.asList(44 | 0x80000000, 60 | 0x80000000, 0 |
  // 0x80000000, 0, 0))
  // .setNode(TrezorType.HDNodeType.parseFrom(seed))
  // .build();
  // TrezorType.HDNodeType walletNode = TrezorType.HDNodeType
  // .parseFrom(TrezorCrypto.hmacSha512(path.toByteArray(), phrase.getBytes()));

  // // Convert the private key to hexadecimal
  // byte[] privateKeyBytes = walletNode.getPrivateKey().toByteArray();
  // String privateKeyHex = byteArrayToHex(privateKeyBytes);

  // promise.resolve(privateKeyHex);
  // } catch (Exception e) {
  // promise.reject("ERR_UNEXPECTED_EXCEPTION", e);
  // }
  // }
}
