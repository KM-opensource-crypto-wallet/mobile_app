import UIKit
import React
import React_RCTAppDelegate
import ReactAppDependencyProvider
import RNBootSplash
import OneSignalFramework

@main
class AppDelegate: UIResponder, UIApplicationDelegate {
  var window: UIWindow?

  var reactNativeDelegate: ReactNativeDelegate?
  var reactNativeFactory: RCTReactNativeFactory?

  // OneSignal's library starts itself before didFinishLaunching, with an app id
  // it saved earlier (in several places). Only a user who has a transaction
  // notification needs that, because a tapped push would be lost otherwise;
  // utils/onesignal.js sets the mark. For all others that start is dropped: it
  // names no app id, while the start by our own code always names it.
  // Versions before this one set no mark, so the first launch after the update
  // lets it through when the user tapped a push: only who has a transaction
  // notification gets one.
  private static func dropOneSignalsOwnStart(exceptForTappedPush isFirstLaunch: Bool) {
    let selector = #selector(OneSignal.initialize(_:withLaunchOptions:))
    guard let method = class_getClassMethod(OneSignal.self, selector) else { return }
    typealias Start = @convention(c) (AnyClass, Selector, NSString?, NSDictionary?) -> Void
    let start = unsafeBitCast(method_getImplementation(method), to: Start.self)
    let startIfNamed: @convention(block) (AnyClass, NSString?, NSDictionary?) -> Void = {
      type, appId, options in
      let push = options?[UIApplication.LaunchOptionsKey.remoteNotification.rawValue]
      if appId != nil || (isFirstLaunch && push != nil) {
        start(type, selector, appId, options)
      }
    }
    method_setImplementation(method, imp_implementationWithBlock(startIfNamed))
  }

  override init() {
    super.init()
    let inUse = UserDefaults.standard.object(forKey: "oneSignalInUse")
    if !UserDefaults.standard.bool(forKey: "oneSignalInUse") {
      Self.dropOneSignalsOwnStart(exceptForTappedPush: inUse == nil)
    }
  }

  func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    let delegate = ReactNativeDelegate()
    let factory = RCTReactNativeFactory(delegate: delegate)
    delegate.dependencyProvider = RCTAppDependencyProvider()

    reactNativeDelegate = delegate
    reactNativeFactory = factory

    window = UIWindow(frame: UIScreen.main.bounds)

    factory.startReactNative(
      withModuleName: "coinswallet",
      in: window,
      launchOptions: launchOptions
    )

    return true
  }
  
  func application(_ application: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey : Any] = [:]) -> Bool {
      return RCTLinkingManager.application(application, open: url, options: options)
    }
    
    func application(
      _ application: UIApplication,
      continue userActivity: NSUserActivity,
      restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void) -> Bool {
        return RCTLinkingManager.application(
          application,
          continue: userActivity,
          restorationHandler: restorationHandler
        )
      }
}

class ReactNativeDelegate: RCTDefaultReactNativeFactoryDelegate {
  override func sourceURL(for bridge: RCTBridge) -> URL? {
    self.bundleURL()
  }

  override func bundleURL() -> URL? {
#if DEBUG
    RCTBundleURLProvider.sharedSettings().jsBundleURL(forBundleRoot: "index")
#else
    Bundle.main.url(forResource: "main", withExtension: "jsbundle")
#endif
  }
  
  override func customize(_ rootView: RCTRootView) {
    super.customize(rootView)
    RNBootSplash.initWithStoryboard("LaunchScreen", rootView: rootView) // ⬅️ initialize the splash screen
  }
}
