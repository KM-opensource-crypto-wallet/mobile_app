package com.coinswallet

import android.app.Application
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost
import com.onesignal.OneSignal

class MainApplication : Application(), ReactApplication {

  private val runningActivities = mutableListOf<Class<*>>()
  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          // Packages that cannot be autolinked yet can be added manually here, for example:
          // add(MyReactNativePackage())
          add(NativeKeygenPackage())
          add(AttestationPackage())
        },
    )
  }

  override fun onCreate() {
    super.onCreate()
    // OneSignal can start without us (a push that arrives before the app was
    // opened once). It sends nothing until utils/onesignal.js gives the consent.
    OneSignal.consentRequired = true
    // react-native-sensitive-info 5.6.2 → 6.x store layout, before any JS can read it.
    SensitiveInfoV6Migration.runIfNeeded(this)
    loadReactNative(this)
  }

   fun addActivityToStack(cls: Class<*>) {
        if (!runningActivities.contains(cls)) runningActivities.add(cls)
    }

    fun removeActivityFromStack(cls: Class<*>) {
        if (runningActivities.contains(cls)) runningActivities.remove(cls)
    }

    fun isActivityInBackStack(cls: Class<*>): Boolean {
        return runningActivities.contains(cls)
    }
}
