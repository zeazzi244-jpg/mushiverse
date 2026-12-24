# MUSHIVERSE — Internal TestFlight release readiness

Scope: existing iOS app `com.rikuto.mushiverse`, existing App Store Connect record. This document is a read-only handoff; it does **not** authorize an upload, signing change, App Store release, purchase, or player-data mutation.

## Verified from dev/battle-hud-polish-b2888e4

- `capacitor.config.json`: appId `com.rikuto.mushiverse`, webDir `www`, no remote server URL.
- `ios/App/App.xcodeproj/project.pbxproj`: `MARKETING_VERSION = 1.0.11`, `CURRENT_PROJECT_VERSION = 1`, `CODE_SIGN_STYLE = Automatic`, `PRODUCT_BUNDLE_IDENTIFIER = com.rikuto.mushiverse`.
- No `DEVELOPMENT_TEAM` assignment was found in that project file. No fixed provisioning profile specifier was found.
- `npm run ios:prepare` builds the web bundle, syncs Capacitor, applies the approved icon, and runs `ios:check`. It does not archive, sign, or upload an IPA.
- Battle validation CI builds web assets, runs `ios:check` and the battle regression tests on Linux. A successful CI run does **not** prove iOS signing, native compilation, or TestFlight installation.

## Required before a real internal build

1. Identify the existing **authorized** Apple Developer team and App Store Connect app; keep the bundle identifier unchanged. Do not put certificates, private keys, passwords, API keys, or provisioning profiles into repository source or logs.
2. Confirm a previously functioning Mac/Xcode, Xcode Cloud, or existing trusted CI signing/upload route, including its cost and access. Do not create a paid runner or service without explicit approval.
3. In that authorized environment, run `npm ci`, `npm run ios:prepare`, and an Xcode archive with the existing app's signing team. Inspect native compile errors and entitlements before export.
4. Verify the next **unique** build number against App Store Connect. Do not reuse `CURRENT_PROJECT_VERSION = 1` as-is for an upload. Avoid editing production version/build settings until the actual delivery path is confirmed.
5. Upload only to the **existing** app's internal TestFlight group after the authorized route and signing are verified. No public release, external testers, or in-app purchase changes.
6. On the owner's iPhone, test battle entry (including the previously reported `15.221` failure), owned-card selection, HP, 20-second RPS timer, KO result, wallet preservation, and relaunch/login persistence. Capture only non-sensitive error categories.

## Current status

- Battle web CI: passing as of commit `843e9ea` (GitHub Actions run 51689356834).
- Signed iOS archive: **not verified**.
- IPA export/upload: **not performed**.
- TestFlight runtime fix for error `15.221`: **not verified**.

Stop before signing or upload if the authorized Apple team, build number, and existing delivery route cannot be confirmed.
