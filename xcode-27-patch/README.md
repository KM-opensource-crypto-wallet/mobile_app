# Xcode 27 local build patch

`xcode-27.patch` is the iOS-only part of
https://github.com/KM-opensource-crypto-wallet/mobile_app/pull/126 (the
submodule pointer bump is left out). It makes the iOS build pass on Xcode 27
while React Native has no official fix. It is a **local workaround and must not
be committed to `main`**: apply it to build, revert it before committing iOS
changes.

    yarn xcode27:apply     # apply (no-op if already applied)
    yarn xcode27:revert    # undo  (no-op if not applied)
    yarn xcode27:status    # applied | not applied | drifted

Files it touches:

- ios/AppDelegate.swift
- ios/SceneDelegate.swift
- ios/coinswallet.xcodeproj/project.pbxproj
- ios/dokwallet/Info.plist
- ios/kimlwallet/Info.plist

If `status` says `drifted`, someone changed one of those files after applying;
inspect `git diff ios/` and either revert by hand or re-create the patch from a
working tree where the fix is applied and builds. `SceneDelegate.swift` is a
new, untracked file, so plain `git diff ios/` leaves it out:

    { git diff -- ios/AppDelegate.swift
      git diff --no-index -- /dev/null ios/SceneDelegate.swift
      git diff -- ios/coinswallet.xcodeproj/project.pbxproj ios/dokwallet/Info.plist ios/kimlwallet/Info.plist
    } > xcode-27-patch/xcode-27.patch

Then check `yarn xcode27:revert` leaves `git status ios/` clean and
`yarn xcode27:apply` brings the same files back.

The Info.plist hunks were re-created after #153 (which removed the location and
photo-library permission keys), so they only add `UIApplicationSceneManifest`
and merge the duplicated `CFBundleURLSchemes` key.
