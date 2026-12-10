# Intervals Companion

A fast, lightweight Android & tablet companion app for **[Intervals.icu](https://intervals.icu)** built for viewing incoming coach-prescribed workouts, interactive pace/power step diagrams, and completed training activities across all sports.

<p align="center">
  <img src="public/pwa-512x512.png" width="120" height="120" alt="Intervals Companion Logo" />
</p>

## Key Features

- **Official Intervals.icu OAuth 2.0 + PKCE (`S256`) Login:** One-tap authorization via Intervals.icu (`Client ID #1781`) using minimal read-only scopes (`CALENDAR:READ`, `ACTIVITY:READ`). Automatically resolves the authenticated athlete (`athleteId = 0`) — no personal API key or client secret required.
- **Unconditional Multi-Sport Sync & Dynamic Filter:** Downloads and displays **100% of all scheduled workouts and completed activities** returned by Intervals.icu (`Running`, `Cycling`, `Swimming`, `Walking`, `Hiking`, `Rowing`, `Nordic Ski`, `Strength`, `HIIT`, `Mobility`, `Pilates`, `Yoga`, and more). Filter by workout status (`All / Incoming / Done`) or toggle individual sports dynamically via the bottom-right filter popover.
- **Interactive Workout Diagrams & Completed Telemetry:**
  - Visualizes structured `workout_doc` intervals (`% Pace`, `% FTP`, `% HR`, and `min/km` or `min/mi`) with touch/click block inspection, time-in-zones breakdown, and clickable external links in coach notes.
  - Inspect completed activity timelines, heart rate zones, pace/power/cadence/altitude streams, workout compliance, fitness/fatigue/form (`CTL`/`ATL`), and lap/interval splits.
- **Wide Landscape Charts on Phones & Tablet 2-Pane Split View:**
  - **Phones:** Main tabs stay locked to Portrait for clean one-handed navigation; opening any activity or workout detail screen unlocks sensor landscape rotation and adds a one-tap **Wide Chart / Portrait** maximize toggle for expanded charts.
  - **Tablets & Foldables (`>= 600dp`):** Automatic orientation adaptation with a **2-Pane Master–Detail Split View** in Tablet Landscape for Calendar, Incoming Workouts, and Settings.
- **Horizontal Card Swipe & Native Haptic Feedback:** Swipe left or right inside any opened workout or activity detail screen to step through your active feed, accompanied by subtle native Android tactile feedback on navigation, filters, sync completion, and actions.
- **Smart Auto-Sync, Rate-Limit Backoff & Morning Workout Digest:**
  - Pull down to force-sync anytime, or configure automatic sync (`Every 24h`, `12h`, `6h`, or `Manual Only`) and Wi-Fi-only sync.
  - Respects Intervals.icu API rate limits (`HTTP 429` `Retry-After` / exponential backoff) and immediately honours OAuth revocation (`HTTP 401`) by wiping local tokens/cache and cancelling scheduled notifications.
  - Optional daily **Morning Workout Digest** local notifications with a custom symmetric status bar sync icon (`ic_stat_sync`).
- **Settings, Safety & Support:** Includes a logout confirmation dialog to prevent accidental sign-outs, plus an **About, Help & FAQ** screen with interactive OAuth sync Q&A, **Rate App** (Google Play Store), and **Share App** (native Android share sheet).
- **Android 15/16 Edge-to-Edge & Adaptive/Monochrome Icons:** Handles Android 15/16 system bar and display cutout insets cleanly and ships full-color adaptive plus Material You monochrome launcher icons.
- **Multi-Language Localization (`en`, `es`, `de`, `ru`, `fr`, `it`) + Live GitHub Locales:** Bundled offline translations with automatic background fetching of new community language files added to `/public/locales/`.

---

## Repository Structure

- **`/src/` & `/server.ts`** — React 19 + TypeScript + Tailwind CSS companion app (wrapped with Capacitor 6 for Android APK & Google Play AAB builds) and Express dev/web server with `express-rate-limit`.
- **`/.github/workflows/build-apk.yml`** — Automated GitHub Actions pipeline building signed release APKs and Google Play AAB bundles (`minSdk 26`, `targetSdk 36`, R8 minification, native Android bridges for OAuth, haptics, orientation, share sheet, and notifications).
- **`/android-kotlin/`** — Native Android Kotlin + Jetpack Compose project reference.
- **`/public/locales/`** — JSON localization dictionaries (`index.json`, `en.json`, `es.json`, `de.json`, `ru.json`, `fr.json`, `it.json`).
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

## Local Development

```bash
npm install
cp .env.example .env
npm run dev
```

Build for production:
```bash
npm run build
npm start
```

---

## Legal, Privacy & Support

- **Privacy Policy:** [PRIVACY_POLICY.md](./PRIVACY_POLICY.md) · [PRIVACY.md](./PRIVACY.md)
- **Terms & Conditions:** [TERMS.md](./TERMS.md)
- **Security Policy:** [SECURITY.md](./SECURITY.md)
- **License:** [MIT License](./LICENSE)
- **Developer Contact:** inbox@miltt.net · [GitHub Issues](https://github.com/Miltt/Intervals-Mobile-Companion/issues)
