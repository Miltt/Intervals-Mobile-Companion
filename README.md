# Intervals Companion

A fast, lightweight Android & tablet companion app for **[Intervals.icu](https://intervals.icu)** built for viewing incoming coach-prescribed workouts, Calendar Notes, interactive pace/power step diagrams, and completed training activities across all sports.

<p align="center">
  <img src="public/pwa-512x512.png" width="120" height="120" alt="Intervals Companion Logo" />
</p>

## Key Features

- **Official Intervals.icu OAuth 2.0 + PKCE (`S256`) Login:** One-tap authorization via Intervals.icu (`Client ID #1781`) using minimal read-only scopes (`CALENDAR:READ`, `ACTIVITY:READ`). Automatically resolves the authenticated athlete (`athleteId = 0`) — no personal API key or client secret required.
- **Native Android Home Screen Widget ("Today's Training"):**
  - Resizable Material You widget (`4×2`, expandable vertically) with a Light/Dark-adaptive system widget picker preview (`previewLayout` on Android 12+ and PNG fallback on Android 8–11) following your chosen `System / Dark / Light` theme.
  - Configured right inside **Settings → Home Screen Widget** with a live interactive preview and one-tap **Add Widget to Home Screen** pinning on Android 8+.
  - Filter today's feed (**All Today**, **Planned**, or **Completed**), toggle **Calendar Notes**, and enable the **Rest-Day "Next Up" Fallback**.
  - Reads directly from your synced cache with zero extra API requests, automatically rolls over at midnight, opens the exact workout/note card (or widget settings) on tap, and clears immediately on Log Out or OAuth revocation.
- **Unconditional Multi-Sport Sync, Calendar Notes & Dynamic Filter:**
  - Downloads and displays **100% of all scheduled workouts, completed activities, and Calendar Notes** (`daily`, `multi-day`, and `weekly` notes with custom colors, training availability tags, and attachments) returned by Intervals.icu across `Running`, `Cycling`, `Swimming`, `Walking`, `Hiking`, `Rowing`, `Nordic Ski`, `Strength`, `HIIT`, `Mobility`, `Pilates`, `Yoga`, and more.
  - Filter by status (`All / Incoming / Done`) or toggle individual sports and **Notes** dynamically via the bottom-right filter popover.
- **Interactive Workout Diagrams, Calculated Target Paces & Completed Telemetry:**
  - Visualizes structured `workout_doc` intervals (`% Pace`, `% FTP`, `% HR`) with **calculated target paces** (`min/km` or `min/mi`) shown right next to pace percentages in the workout structure list, diagram inspector, Y-axis ticks, and Incoming summaries.
  - Inspect completed activity timelines, heart rate zones, pace/power/cadence/altitude streams, workout compliance, fitness/fatigue/form (`CTL`/`ATL`), clickable external links in coach notes, and lap/interval splits.
- **Wide Landscape Charts on Phones & Tablet 2-Pane Split View:**
  - **Phones:** Main tabs stay locked to Portrait for clean one-handed navigation; opening any activity or workout detail screen unlocks sensor landscape rotation and adds a one-tap **Wide Chart / Portrait** maximize toggle. Horizontal card swipes are automatically disabled on charts and throughout Landscape Wide Chart mode so scrubbing telemetry never accidentally changes cards.
  - **Tablets & Foldables (`>= 600dp`):** Automatic orientation adaptation with a centered week-navigator strip in Portrait mode and a **2-Pane Master–Detail Split View** in Tablet Landscape for Calendar, Incoming Workouts, and Settings.
- **Horizontal Card Swipe, Native Haptics & System Tap Sounds:** Swipe left or right inside any opened workout, activity, or note card to step through your active feed, accompanied by subtle native Android haptics and Android system click sounds (respecting your device's *Tap and click sounds* setting).
- **Smart Auto-Sync, Rate-Limit Backoff & Morning Workout Digest:**
  - Pull down to force-sync anytime, or configure automatic sync (`Every 24h`, `12h`, `6h`, or `Manual Only`) and Wi-Fi-only sync.
  - Respects Intervals.icu API rate limits (`HTTP 429` `Retry-After` / exponential backoff) and immediately honours OAuth revocation (`HTTP 401`) by wiping local tokens/cache, clearing the home screen widget, and cancelling scheduled notifications.
  - Optional daily **Morning Workout Digest** local notifications with a custom symmetric status bar sync icon (`ic_stat_sync`).
- **Settings, Safety & Support:** Includes a logout confirmation dialog to prevent accidental sign-outs, plus an **About, Help & FAQ** screen with interactive OAuth sync Q&A, **Rate App** (Google Play Store), and **Share App** (native Android share sheet).
- **Android 15/16 Edge-to-Edge & Adaptive/Monochrome Icons:** Handles Android 15/16 system bar and display cutout insets cleanly and ships full-color adaptive plus Material You monochrome launcher icons.
- **Multi-Language Localization (`en`, `es`, `de`, `ru`, `fr`, `it`) + Live GitHub Locales:** Bundled offline translations with automatic background fetching of new community language files added to `/public/locales/`.

---

## Android Technical Specifications

- **Application ID:** `icu.intervals.companion`
- **Minimum SDK:** Android 8.0 (API 26)
- **Target / Compile SDK:** Android 16 (API 36)
- **Architecture:** Capacitor 6 Android container running the bundled TypeScript/React UI alongside native Android Java components (`MainActivity`, `TodayWidgetProvider`, `TodayWidgetService`, OAuth deep-link interceptor, native haptics & click sounds, orientation lock/unlock bridge, Android share sheet, and local notification channels).
- **Distribution Formats:** Signed Release **APK** (direct install / testing) and signed **AAB** (Google Play Store) with R8 minification enabled.

---

## Repository Structure

- **`/.github/workflows/build-apk.yml`** — Automated Android CI/CD pipeline that generates the Capacitor Android project, injects native Android Java classes, XML layouts/drawables, widget provider & preview resources, adaptive icons, deep links, R8 rules, and builds signed Release APK & Google Play AAB artifacts.
- **`/src/`** — Application UI, Intervals.icu API & OAuth PKCE client, workout/pace parser, charts, caching, and Android native JS bridges (`AndroidWidget`, `AndroidHaptics`, `AndroidOrientation`, `AndroidShare`).
- **`/android-assets/`** — Native Android-only drawable assets (such as `widget_preview_image.png` for the system widget picker fallback).
- **`/public/locales/`** — JSON localization dictionaries (`index.json`, `en.json`, `es.json`, `de.json`, `ru.json`, `fr.json`, `it.json`).
- **`/public/ic_launcher*.png`** — Adaptive & Material You monochrome launcher icon layers packaged into Android `mipmap-*` folders.
- **`/android-kotlin/`** — Native Android Kotlin + Jetpack Compose reference implementation.
- **`/PRIVACY_POLICY.md` & `/PRIVACY.md`** — Public Privacy Policy for Intervals.icu OAuth and Google Play Store.
- **`/TERMS.md`** — Open-source Terms & Conditions ("AS IS" warranty disclaimer and training/health notice).
- **`/SECURITY.md`** — Security architecture & vulnerability reporting policy.
- **`/LICENSE`** — MIT License.

---

## How to Add or Update a Language

The app uses flat JSON dictionary files located in **`public/locales/`**. New languages uploaded to the `main` branch of this repository are fetched automatically when opening the language selector in **Onboarding** or **Settings → Language** without requiring an app update.

1. Copy [`public/locales/en.json`](./public/locales/en.json) to `public/locales/<code>.json` (e.g., `pt.json` or `pl.json`).
2. Translate the string values while keeping `{placeholder}` tokens (`{hours}`, `{load}`, `{num}`, `{count}`, `{days}`) intact. Any omitted keys automatically fall back to English (`en.json`).
3. Add the language metadata entry to [`public/locales/index.json`](./public/locales/index.json):
   ```json
   {
     "code": "pt",
     "name": "Portuguese",
     "nativeName": "Português",
     "flag": "🇵🇹",
     "file": "pt.json"
   }
   ```

---

## Building the Android App

### 1. Automated CI Build (Recommended — Signed APK & Google Play AAB)

Every push to `main` (or manual dispatch from **Actions → Build Intervals Companion Android APK**) builds and publishes both:
- **`Intervals-Companion-v<version>-b<run>.apk`** — Signed release APK for direct installation on Android devices.
- **`Intervals-Companion-v<version>-b<run>.aab`** — Signed Android App Bundle ready for upload to Google Play Console.

To sign builds with your permanent Google Play upload key, configure these **GitHub Repository Secrets** (*Settings → Secrets and variables → Actions*):
- `ANDROID_KEYSTORE_BASE64` — Base64-encoded PKCS12 `.jks` upload keystore.
- `ANDROID_KEYSTORE_PASSWORD` — Keystore password.
- `ANDROID_KEY_ALIAS` — Key alias (defaults to `upload`).
- `ANDROID_KEY_PASSWORD` — Key password (defaults to `ANDROID_KEYSTORE_PASSWORD`).

The app version is read automatically from `"version"` in `package.json`, and `versionCode` increments automatically on every workflow run (`100 + github.run_number`).

### 2. Local Android Build (Android Studio / Gradle)

**Prerequisites:**
- **Node.js 22+** (to bundle the Capacitor app assets)
- **JDK 21** (Temurin / OpenJDK 21)
- **Android Studio** with **Android SDK Platform 36** and Build-Tools installed

```bash
# 1. Install dependencies and compile the bundled app assets for Capacitor
npm install --legacy-peer-deps
VITE_CAPACITOR_BUILD=true npm run build

# 2. Initialize & sync the native Android Capacitor project
npm install --legacy-peer-deps @capacitor/core@^6.0.0 @capacitor/cli@^6.0.0 @capacitor/android@^6.0.0 @capacitor/local-notifications@^6.0.0
npx cap add android
npx cap sync android
```

> **Note:** Native Android customizations (OAuth deep-link `MainActivity`, Home Screen Widget `TodayWidgetProvider` / `TodayWidgetService` + XML layouts, adaptive icons, and `AndroidManifest.xml` entries) are generated automatically by `/.github/workflows/build-apk.yml`. Run the GitHub Actions workflow to produce the complete signed release APK/AAB, or open the generated `android/` directory in **Android Studio** to debug on an emulator or physical device via ADB:

```bash
cd android
./gradlew assembleDebug          # Debug APK for local device / emulator testing
./gradlew assembleRelease        # Signed Release APK (requires upload-keystore.jks)
./gradlew bundleRelease          # Signed Google Play AAB (requires upload-keystore.jks)
```

---

## Legal, Privacy & Support

- **Privacy Policy:** [PRIVACY_POLICY.md](./PRIVACY_POLICY.md) · [PRIVACY.md](./PRIVACY.md)
- **Terms & Conditions:** [TERMS.md](./TERMS.md)
- **Security Policy:** [SECURITY.md](./SECURITY.md)
- **License:** [MIT License](./LICENSE)
- **Developer Contact:** inbox@miltt.net · [GitHub Issues](https://github.com/Miltt/Intervals-Mobile-Companion/issues)
