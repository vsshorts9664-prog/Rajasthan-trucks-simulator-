# Rajasthan Truck Simulator — Android APK Export & Signed Release Guide

This project is pre-configured with **Capacitor 7** for Android (`compileSdk 35`, `targetSdk 35`, `minSdk 24`). All existing game features are preserved:
- All **41 official districts of Rajasthan** with famous forts, temples, lakes & live district tracking
- Career Mode, Free Drive, Garage, upgrades, Rajasthan-style painted trucks & cargo deliveries
- **5-player private multiplayer convoy** (`wss://.../ws/convoy`)
- **Group WebRTC Push-to-Talk voice chat** (works in STUN testing mode with no TURN credentials required; ready for optional TURN env vars in production)
- AI Hindi-speaking convoy teammates & full local career save persistence
- Landscape immersive fullscreen, keep-screen-on while driving, Android runtime microphone permission handling, and custom Rajasthan truck launcher icons

---

## Option A: Build a Signed APK in Android Studio (Recommended)

### Prerequisites
- [Android Studio](https://developer.android.com/studio) (latest version, includes JDK 21 & Android SDK 35)
- Node.js 20 or 22 LTS (only needed if you edit web code before rebuilding)

### 1. Open the project
1. Extract `rajasthan-truck-simulator-android.zip`.
2. Open **Android Studio** -> **Open** -> select the **`android/`** folder inside the extracted project.
3. Wait for Gradle Sync to finish.

### 2. Quick Test APK (Debug)
- Menu: **Build -> Build Bundle(s) / APK(s) -> Build APK(s)**
- Output file:
  ```
  android/app/build/outputs/apk/debug/app-debug.apk
  ```
- Copy `app-debug.apk` to your Android phone and install it (enable *Install unknown apps*).

### 3. Build a Signed Release APK (UI Wizard)
1. Menu: **Build -> Generate Signed Bundle / APK...**
2. Choose **APK** (or **Android App Bundle** `.aab` for Google Play Store).
3. Click **Create new...** to create a private upload keystore (`.jks`):
   - Save it somewhere safe outside the project folder.
   - Record your **Store password**, **Key alias**, and **Key password** safely (do NOT share or commit them).
4. Choose **release** build variant and finish.
5. Output file:
   ```
   android/app/build/outputs/apk/release/app-release.apk
   ```

---

## Option B: Build a Signed Release APK via Command Line (Gradle)

### 1. Create a private release keystore
```bash
keytool -genkey -v -keystore ~/rajasthan-truck-release.jks \
  -keyalg RSA -keysize 2048 -validity 10000 -alias rajasthan-truck
```

### 2. Configure signing properties (never committed to Git)
Copy `android/keystore.properties.example` to `android/keystore.properties`:
```properties
storeFile=/absolute/path/to/rajasthan-truck-release.jks
storePassword=YOUR_STORE_PASSWORD
keyAlias=rajasthan-truck
keyPassword=YOUR_KEY_PASSWORD
```

### 3. Sync web assets (only if you changed `src/`) & build signed APK
```bash
npm install
npm run build
npx cap sync android
cd android
./gradlew assembleRelease
```
Windows PowerShell:
```powershell
.\gradlew.bat assembleRelease
```
Output files:
- Signed APK: `android/app/build/outputs/apk/release/app-release.apk`
- Signed Play Store AAB: `android/app/build/outputs/bundle/release/app-release.aab` (run `./gradlew bundleRelease`)

---

## Option C: Cloud Build via GitHub Actions (No Android Studio Needed)

1. Push this project to a GitHub repository.
2. Open the **Actions** tab and run **Build Android APK**.
3. Download **`rajasthan-truck-simulator-debug-apk`** directly from the workflow run artifacts.
4. For signed release APKs in CI, add these GitHub Repository Secrets:
   - `RTS_KEYSTORE_BASE64` (base64 of your `.jks` file)
   - `RTS_KEYSTORE_PASSWORD`
   - `RTS_KEY_ALIAS`
   - `RTS_KEY_PASSWORD`

---

## Multiplayer & Voice Chat Backend Notes

Inside the standalone Android APK, the game automatically connects multiplayer rooms (`/ws/convoy`) and voice signaling (`/api/rtc-config`) over HTTPS/WSS to:
```
https://ais-pre-fxttpiupqrertrnhkggxdw-1063222461885.asia-northeast1.run.app
```
To point future APK builds to your own custom domain or backend server, set `VITE_SERVER_URL` before running `npm run cap:sync`:
```bash
VITE_SERVER_URL=https://your-server.example.com npm run cap:sync
```

### STUN Testing Mode vs Production TURN
- **Testing mode (default)**: Uses redundant public STUN servers (`stun.l.google.com`, `stun.cloudflare.com`). No TURN credentials are required.
- **Production 4G/5G mode (optional)**: Set `TURN_URL`, `TURN_USERNAME`, and `TURN_CREDENTIAL` on your backend server environment (never hardcode credentials in the APK). Voice chat upgrades automatically to **TURN Relay Ready**.
