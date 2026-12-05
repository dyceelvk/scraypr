# Sportykit Android shell

A thin WebView shell around the live web app. It exists so Sportykit can be
installed from `/download` instead of only added to the home screen.

**It deliberately does not fork the product.** All UI, routing and logic lives in
`../src`. The shell adds only what a browser tab cannot:

| Added by the shell | Why |
| --- | --- |
| Real launcher icon, no address bar | Looks and feels installed |
| External browser for non-Sportykit links | Payment pages and booking codes never trap the user |
| Native download path | CSV and slip exports land in Downloads |
| Offline screen in the app's own palette | No Chrome error page |
| Back → WebView history, then "press again to exit" | Android muscle memory |
| `?v=` cache-buster on load | A shipped web deploy is picked up immediately |

## Build

Requirements: JDK 17, Android SDK 34 (build-tools 34.0.0).

```bash
# debug
gradle :app:assembleDebug

# release (signed) — the keystore and password live outside this repo
export SCRAPYR_KEYSTORE=/secure/path/scraypr-release.jks
export SCRAPYR_KEYSTORE_PASSWORD=…
export SCRAPYR_KEY_ALIAS=scraypr
export SCRAPYR_KEY_PASSWORD=…
gradle :app:assembleRelease
# → app/build/outputs/apk/release/app-release.apk
```

Without `SCRAPYR_KEYSTORE` the release build is **unsigned** — Android will refuse
to install it. That is intentional: the repo never holds a signing key.

## Signing key (do not lose this)

| | |
| --- | --- |
| Keystore | `scraypr-release.jks` (kept outside the repo) |
| Alias | `scraypr` |
| Valid until | 2054-04-19 |
| SHA-256 | `5A:18:4C:37:56:D1:FF:42:7B:21:70:7C:21:7C:3D:5A:DA:46:F9:2C:B4:C8:6F:C0:19:39:5A:65:E4:FD:45:7A` |

**Lose this file and you cannot update the app on Play Store or anywhere else —
users would have to uninstall and reinstall under a new package identity.** Back it
up before the first public release.

## Publishing a release

1. Bump `versionCode` and `versionName` in `app/build.gradle`, and `app_url` in
   `res/values/strings.xml` if the domain changes.
2. `gradle :app:assembleRelease`
3. Upload to the R2 bucket as `scraypr/releases/scraypr-<version>.apk` **and**
   overwrite `scraypr/releases/scraypr.apk` (the stable pointer).
4. Set `APK_VERSION=<version>` in Vercel. `/download` reads it and redirects.
   No app redeploy is needed.
