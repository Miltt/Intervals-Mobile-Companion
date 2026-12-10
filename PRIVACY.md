# Privacy Policy — Intervals Companion

**Last Updated:** December 2, 2026

**Intervals Companion** is an open-source mobile companion application for [Intervals.icu](https://intervals.icu). We take your privacy seriously and design the application so your training data stays under your control.

---

## 1. Information We Access
When you sign in using the official **Intervals.icu OAuth 2.0 (PKCE)** login flow (`https://intervals.icu/oauth/authorize`), the application requests minimal read-only permissions:
- **`CALENDAR:READ`** — To display your upcoming scheduled workouts, coach notes, and structured workout step targets (`workout_doc`).
- **`ACTIVITY:READ`** — To display your completed training activities, summary metrics, telemetry streams, and interval splits.

We do **not** collect your Intervals.icu password. Authentication is handled directly on the official Intervals.icu authorization page.

## 2. How Your Data Is Stored and Used
- **Local Device Storage Only:** Your OAuth 2.0 access token, user preferences, and cached workout calendar are stored exclusively on your device so the app can display your schedule quickly and work offline. We do not operate external analytics databases or cloud servers storing your training data.
- **No AI or Model Training:** We do **not** send your athlete profile, workouts, or activity data to any AI service, nor do we use your data to train or fine-tune machine learning models.
- **Background Sync:** If enabled in Settings, the app periodically refreshes your calendar directly from `https://intervals.icu/api/v1/athlete/0/` at your chosen interval (every 6, 12, or 24 hours, or manual pull-to-refresh only) and respects Intervals.icu API rate limits (`HTTP 429` backoff).

## 3. Data Sharing & Third Parties
- We **never** sell, rent, trade, or transfer your personal profile or training data to any third parties, analytics brokers, or advertising networks.
- No external tracking or advertising SDKs are included in the application.

## 4. Revoking Access & Deleting Data
- You can log out at any time inside the app's **Settings → Account** screen (`Log Out`), which immediately removes locally stored tokens, wipes cached workouts, and cancels scheduled local workout notifications.
- You can also revoke OAuth access at any time from your account settings on [https://intervals.icu/settings](https://intervals.icu/settings). As soon as Intervals.icu reports that access has been revoked (`HTTP 401`), the app immediately stops syncing, erases local tokens and cached data, and prompts you to reconnect.

## 5. Contact
If you have questions about this Privacy Policy or data handling, please contact:
- **Email:** inbox@miltt.net
- **GitHub Issues:** [https://github.com/Miltt/Intervals-Mobile-Companion/issues](https://github.com/Miltt/Intervals-Mobile-Companion/issues)
