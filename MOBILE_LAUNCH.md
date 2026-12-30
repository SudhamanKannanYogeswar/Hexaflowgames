# Hexa Flow — Google Play & App Store Launch Guide

Hexa Flow is built as a **React + Vite + Three.js web app** inside AI Studio, which is why Firebase provisioned a **Web app** inside your `hexa-stack-games` project. You **cannot** compile signed native `.aab` (Android) or `.ipa` (iOS) binaries directly inside AI Studio, so the standard store-launch path is wrapping the production build (`dist/`) with **Capacitor** (already configured in `capacitor.config.json`).

Your single **`hexa-stack-games`** Firebase project can hold **Web + Android + iOS apps side by side**, sharing the exact same Firestore database, security rules, and Google Sign-In accounts.

---

## 1. Register Android & iOS Apps in Firebase Console

Open **Firebase Console → `hexa-stack-games` → Project Settings → General → Your apps**:

- **Android app** (Already added! Your `google-services.json` is saved at `mobile/android/google-services.json` and automatically injected by our GitHub Actions build.)
  - **Next step for Google Sign-In on Android:** Your current `google-services.json` does not include an Android SHA-1 fingerprint yet (`client_type: 1`). Once you create your upload/release keystore (or get your Play App Signing SHA-1 from Google Play Console), add both **SHA-1** and **SHA-256** under **Firebase Console → `hexa-stack-games` → Project Settings → Android (`com.hexaflow.game`)**, then replace `mobile/android/google-services.json` with the freshly downloaded file.

- **iOS app** (Already detected in your Firebase project for bundle ID `com.hexaflow.game`!)
  - Download **`GoogleService-Info.plist`** from **Firebase Console → Project Settings → iOS (`com.hexaflow.game`)** and commit it to **`mobile/ios/GoogleService-Info.plist`** (automatically copied by our iOS workflow).

---

## 2. Cloud Builds Without Android Studio or Xcode (Ready in GitHub!)

After pushing this repo to GitHub (`SudhamanKannanYogeswar/Hexastack`), open the **Actions** tab on GitHub:

1. **Android APK Preview + Play Store AAB (`.github/workflows/build-android.yml`):**
   - Uses **Capacitor 8** targeting **Android 16 (API 36)** (compliant with Google Play's latest requirements), **Node.js 22**, and **Java 21**.
   - Automatically increments `versionCode` and `versionName` (`1.0.<run_number>`) on every run so Google Play never rejects repeat uploads for duplicate version numbers.
   - Runs automatically on pushes to `main` (or click **Run workflow** manually anytime), validates `google-services.json`, and posts a clear Build Summary table.
   - When finished (green checkmark), scroll down to **Artifacts** and download:
     - **`HexaFlow-Android-Preview-APK`** — unzip to get **`app-debug.apk`**, transfer to your Android phone, and install to test!
     - **`HexaFlow-PlayStore-AAB`** — Play Store bundle (`app-release.aab`). To sign & verify it automatically for Google Play, add these 4 GitHub Secrets (**Settings → Secrets and variables → Actions**):
       - `ANDROID_KEYSTORE_BASE64`
       - `ANDROID_KEYSTORE_PASSWORD`
       - `ANDROID_KEY_ALIAS`
       - `ANDROID_KEY_PASSWORD`

2. **iOS Build (`.github/workflows/build-ios.yml`):**
   - Uses **Capacitor 8** on a free cloud macOS runner (**no Mac required**) with automatic incrementing build numbers.
   - Click **Run workflow** on GitHub's **Actions** tab to produce an unsigned simulator preview (`HexaFlow-iOS-Simulator-Preview`).
   - *Important Apple rule:* To install on a real iPhone via **TestFlight** or publish to the **App Store**, Apple requires a paid **Apple Developer account** + signing certificate & provisioning profile. Connect this same GitHub repo to **Codemagic** (easiest no-Mac cloud tool for signed `.ipa` → TestFlight/App Store).

---

## 3. Pre-Launch Store & Security Checklist

- **Firestore Security Rules:** Passed ESLint cleanly and **deployed** to `hexa-stack-games` (`ai-studio-hexaflow-7a17dddf-ec15-4091-844b-c9aa54be0185`). Please still review and test `firestore.rules` with `firestore.rules.test.ts` before broad public launch.
- **Compliance & Legal Pages (Ready — contact `sudruk02@gmail.com`, linked in Settings):**
  - `/privacy` (`/privacy.html`) — Privacy Policy
  - `/ads` (`/ads.html`) — Advertising & Monetization Disclosure
  - `/disclaimer` (`/disclaimer.html`) — Disclaimer & Terms of Use
  - `/data-retention` (`/data-retention.html`) — Data Retention & Deletion Policy (for Play Store Data Safety deletion URL)
  - `/app-ads.txt` — Placeholder ready if you enable AdMob or another ad network later
- **Account Deletion (Apple & Google Play policy):** Already built into **Settings → Cloud Save → Delete cloud save** (`deleteCloudUserData`).
- **Live Backend URL for Mobile Builds:** Set **`VITE_API_BASE_URL`** in **GitHub → Settings → Secrets and variables → Actions → Variables** to your published HTTPS server URL so real-time multiplayer (`Coin Rush` and `Hexa Duel`) connects inside the mobile apps.
- **WebView Hardening:** `webContentsDebuggingEnabled` is already set to `false` in `capacitor.config.json`.
- **No Secrets in Frontend:** Never commit keystores (`*.jks`, `*.keystore`), `.p12` certificates, or server secrets to GitHub.
