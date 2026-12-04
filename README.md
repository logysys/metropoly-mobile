# Monopoly Rush — Android & iOS app

Native app for **[monopolyrush.com](https://monopolyrush.com)** (Monopoly Rush), built with
[Capacitor 8](https://capacitorjs.com). One codebase: the game itself lives in the GitHub repo
[logysys/wriest.com](https://github.com/logysys/wriest.com); this repo packages its web build
as real Android and iOS apps.

| | |
| --- | --- |
| App name | Monopoly Rush |
| Bundle / application id | `com.monopolyrush.app` (until 1.39: `com.wriest.metropoly`, a different app) |
| Min OS | Android 7.0 (API 24), iOS 15 |
| Target | Android API 36, latest Xcode / iOS SDK |
| API | `https://monopolyrush.com/api` |
| Game source | GitHub repo [logysys/wriest.com](https://github.com/logysys/wriest.com), branch in `game.ref` (`main`) |

## How it works (architecture)

**The game is bundled inside the app**, not loaded from the website.

```
game repo  ──(scripts/build-web.mjs: vite build with VITE_API_ORIGIN=https://monopolyrush.com)──▶  www/
www/ + shell/app-shell.ts (native glue)  ──(cap sync)──▶  android/  ios/
```

* The app opens instantly and works **offline** for local and vs-bot games; online rooms use
  the same server as the website; accounts, saved islands and Live Board call
  `https://monopolyrush.com/api`.
* App stores treat this as a real app, not a "website in a frame" (Apple guideline 4.2 rejects
  thin web wrappers; a remote-URL wrapper would also break offline and mean every web deploy
  silently changes the shipped app).
* **Auth:** the app runs on `capacitor://localhost` (iOS) / `https://localhost` (Android), where
  the site's `__Host-` cookies are blocked third-party cookies. So the API has a small
  **bearer-token mode** for these two origins only (CORS without credentials, token returned
  only to app origins, CSRF header still required). See `MOBILE_APP.md` in the game repo.
* `shell/app-shell.ts` (bundled to `www/app-shell.js` and injected into every page) adds:
  status bar styling, splash screen hide after the game boots, **Android back button**
  (closes the open dialog/sheet → leaves account screens → leaves static pages → minimises the
  app on the home screen, never kills a live table), and **deep links**.
* Invite / spectate links shared from the app point at `https://monopolyrush.com/?room=CODE`, so
  friends without the app can join in a browser.

### Deep links

| Link | Opens |
| --- | --- |
| `monopolyrush://room/ABCD` | join room ABCD (works now, both platforms) |
| `https://monopolyrush.com/?room=ABCD` | same, once the site files below are published |

`https://` links need two files on monopolyrush.com (templates in `docs/well-known/`, nginx snippet in
`docs/nginx-well-known.conf`):

* Android: `/.well-known/assetlinks.json` with the **Play App Signing** SHA-256 fingerprint.
* iOS: `/.well-known/apple-app-site-association` with your **Apple Team ID**; the
  Associated Domains entitlement is already in `ios/App/App/App.entitlements`.

### Orientation, safe areas

Portrait and landscape are both allowed (all four on iPad). The game already pads for
`env(safe-area-inset-*)`; on Android the status / navigation bars use the board's navy colour.

## Repository layout

```
capacitor.config.json      app id, name, splash / status bar config
game.ref                   game repo branch/tag/commit the app bundles
scripts/build-web.mjs      clone + build the game into www/
shell/app-shell.ts         native glue (back button, deep links, splash, status bar)
resources/logo-mark.svg    icon artwork (same drawing as the site favicon)
scripts/make-resources.mjs renders assets/*.png from the SVG for @capacitor/assets
scripts/native-binaries.b64.json  icons, splash images, gradle-wrapper.jar (see below)
android/  ios/             native projects (committed; open in Android Studio / Xcode)
.github/workflows/build.yml  CI: debug APK, optional signed AAB, unsigned iOS build
docs/well-known/           assetlinks.json / apple-app-site-association templates
```

### Why the binaries are in a JSON file

This repo is maintained through a GitHub integration that can only write text files, so every
binary (launcher icons, splash PNGs, `gradle-wrapper.jar`) is stored base64-encoded in
`scripts/native-binaries.b64.json` with SHA-256 checksums. **`npm install` restores them
automatically** (`postinstall`). If you work with normal `git`, you may also commit the restored
files directly; the restore step then simply skips them.

After changing the icon (`resources/logo-mark.svg`): `npm run assets && npm run pack-binaries`.

## Setup

Requirements: Node 22+, and

* Android: JDK 21 + Android SDK (Android Studio, or command-line tools with
  `platforms;android-36` and `build-tools;36.0.0`).
* iOS: a Mac with Xcode 16+ (Capacitor 8 uses Swift Package Manager, no CocoaPods).

```bash
git clone https://github.com/logysys/metropoly-mobile.git
cd metropoly-mobile
npm install                       # also restores icons/splash/gradle wrapper

# Build the game into www/ and copy it into both native projects.
# The game repo is private: either point at a local checkout ...
GAME_DIR=../game-repo npm run build
# ... or let the script clone it with a read token:
GAME_REPO_TOKEN=github_pat_xxx npm run build
```

Choose what game version ships by editing `game.ref` (branch, tag or commit), or pass
`GAME_REF=...`. `API_ORIGIN` defaults to `https://monopolyrush.com`.

## Run

```bash
npx cap run android      # emulator or USB device (USB debugging on)
npm run android:open     # Android Studio
npm run ios:open         # Xcode → pick a simulator or your iPhone → ▶
```

Debug APK only: `GAME_DIR=../game-repo npm run android:debug` →
`android/app/build/outputs/apk/debug/app-debug.apk`.

Debug builds allow Chrome remote debugging (`chrome://inspect`); release builds do not.

## CI (GitHub Actions)

`.github/workflows/build.yml` runs on every push / PR to `main` and on demand:

| Job | Output artifact |
| --- | --- |
| check | none: type check, `npm audit --audit-level=high`, and a fresh `npm ci` must leave the repo clean |
| android (uses the SDK preinstalled on GitHub runners) | `monopoly-rush-debug-apk` (installable debug APK); `monopoly-rush-release-aab` when signing secrets exist |
| ios (macOS runner) | unsigned device build (compile check) + `monopoly-rush-ios-simulator-app` |

Without `GAME_REPO_TOKEN` the android and ios jobs still build the native projects around a
placeholder page (so CI shows whether they compile) and warn; they upload nothing.

Repository secrets:

| Secret | Needed for |
| --- | --- |
| `GAME_REPO_TOKEN` | **required to bundle the game** — fine-grained token with *Contents: read* on `logysys/wriest.com` |
| `ANDROID_KEYSTORE_BASE64` | release AAB — `base64 -w0 upload.jks` |
| `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` | release AAB |

iOS signing in CI is not set up (it needs your Apple certificates); release iOS builds from Xcode
as below, or add fastlane match later.

## Release

Bump the version first: Android uses `VERSION_CODE` / `VERSION_NAME` env vars (CI sets the
code to the run number); iOS uses *Version* / *Build* in Xcode (target App → General).

### Direct download from monopolyrush.com

The signed release APK is offered at <https://monopolyrush.com/download/>.

The app id changed to `com.monopolyrush.app` in 1.39, so Android installs it as a **new app**
next to the old `com.wriest.metropoly` one: tell players to uninstall the old app (their
account, island and friends are on the server and come back when they sign in).

1. Build with the release key (kept outside git; ask the owner, paths below), with a higher
   `VERSION_CODE` every time:
   ```bash
   GAME_DIR=../game-repo npm run build
   cd android && ANDROID_KEYSTORE_PATH=... ANDROID_KEYSTORE_PASSWORD=... ANDROID_KEY_ALIAS=metropoly \
     ANDROID_KEY_PASSWORD=... VERSION_CODE=2 VERSION_NAME=1.0.1 ./gradlew assembleRelease
   ```
2. Publish from the game repo: `server/deploy/publish-apk.sh android/app/build/outputs/apk/release/app-release.apk 1.39.0 1`
   (uploads `/download/monopoly-rush-1.39.0.apk`, repoints `/download/monopoly-rush.apk`, writes `/download/latest.json`).
3. Update version, size, date and SHA-256 in the game repo's `public/download/index.html` and deploy the site.

**Always sign with the same key** (`metropoly-release.jks`, alias `metropoly`, certificate SHA-256
`FF:5C:E1:B0:…:3E:18:40`), or Android refuses the update over an installed copy. The same key can
be used as the Google Play upload key. The key and its passwords are stored on the build box in
`/workspace/mobile-notes/signing/` and backed up root-only on the server in `/root/metropoly-signing/`.

### Google Play

1. Create a **Google Play Console** developer account (one-time US$25).
2. Create an upload key once and keep it safe (losing it means contacting Google support):
   ```bash
   keytool -genkeypair -v -keystore upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
   ```
3. Either add the four `ANDROID_*` secrets to GitHub (CI then uploads a signed `.aab`), or create
   `android/keystore.properties` locally (never committed):
   ```properties
   storeFile=/absolute/path/upload.jks
   storePassword=...
   keyAlias=upload
   keyPassword=...
   ```
   and run `GAME_DIR=../game-repo npm run android:release` →
   `android/app/build/outputs/bundle/release/app-release.aab`.
4. Play Console → Create app → fill the store listing, content rating, **Data safety**
   (account email + username, gameplay stats; data deletion available in-app and on the site),
   privacy policy URL `https://monopolyrush.com/privacy/`.
5. Upload the `.aab` to *Internal testing* first, then Production. New personal developer
   accounts must run a closed test (12+ testers for 14 days) before production access.
6. Copy the **App signing key SHA-256** (Test and release → App integrity) into
   `docs/well-known/assetlinks.json` and publish it on monopolyrush.com for `https://` deep links.

### Apple App Store

1. Join the **Apple Developer Program** (US$99/year) and note your **Team ID**.
2. In Xcode: open `ios/App/App.xcodeproj` → target *App* → *Signing & Capabilities* → pick your
   team (automatic signing). Bundle id `com.monopolyrush.app`; keep the *Associated Domains*
   capability (or remove it if you do not want `https://` deep links).
3. App Store Connect → My Apps → **+** → new app with that bundle id. Fill privacy details
   (declare email and username as data linked to the user), age rating, privacy
   URL `https://monopolyrush.com/privacy/`, support URL `https://monopolyrush.com/contact/`.
4. Xcode → *Any iOS Device* → **Product → Archive** → *Distribute App* → App Store Connect.
5. Test with TestFlight, then submit for review. Review notes: provide a demo login, mention
   online play uses WebRTC peer-to-peer and that accounts can be deleted in-app
   (Dashboard → Delete account), which Apple requires.
6. Put your Team ID into `docs/well-known/apple-app-site-association` and publish it on
   monopolyrush.com.

## Updating the game in the app

Website deploys do **not** change the installed apps. To ship a new game version: update
`game.ref` (or merge into the branch it names), run CI / `npm run build`, bump the version and
upload new builds to both stores.
