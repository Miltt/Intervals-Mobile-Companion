import { LiveIntervalsPayload } from './formatters';

const INTERVALS_BASE_URL = 'https://intervals.icu/api/v1';
const INTERVALS_OAUTH_AUTHORIZE_URL = 'https://intervals.icu/oauth/authorize';
const INTERVALS_OAUTH_TOKEN_URL = 'https://intervals.icu/api/oauth/token';

export const INTERVALS_CLIENT_ID = '1781';
export const INTERVALS_NATIVE_REDIRECT_URI = 'intervalscompanion://oauth/callback';
export const INTERVALS_SCOPES = 'CALENDAR:READ,ACTIVITY:READ';

const PKCE_VERIFIER_STORAGE_KEY = 'intervals_icu_pkce_verifier_v5';
const PKCE_STATE_STORAGE_KEY = 'intervals_icu_pkce_state_v5';

interface CapacitorWindow {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
    Plugins?: {
      Browser?: {
        open?: (options: { url: string; windowName?: string; toolbarColor?: string }) => Promise<void>;
        close?: () => Promise<void>;
      };
    };
  };
}

/**
 * Returns true when running inside the compiled Android APK (Capacitor runtime or VITE_CAPACITOR_BUILD=true).
 */
export function isStandaloneCapacitorApk(): boolean {
  if (import.meta.env.VITE_CAPACITOR_BUILD === 'true') {
    return true;
  }
  if (typeof window !== 'undefined') {
    const cap = (window as unknown as CapacitorWindow).Capacitor;
    if (cap?.isNativePlatform?.()) {
      return true;
    }
  }
  return false;
}

/**
 * Navigates to the Intervals.icu OAuth 2.0 + PKCE page directly inside the Capacitor WebView.
 * MainActivity's BridgeWebViewClient intercepts the `intervalscompanion://oauth/callback?code=...`
 * redirect and returns directly to `https://localhost/?code=...` with zero leftover browser tabs.
 */
export async function openNativeOAuthBrowser(url: string): Promise<void> {
  if (typeof window !== 'undefined') {
    window.location.href = url;
  }
}

/**
 * No-op helper kept for compatibility (in-app WebView OAuth leaves no external browser tab open).
 */
export async function closeNativeOAuthBrowser(): Promise<void> {
  // Handled automatically by in-app BridgeWebViewClient redirect
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function generateRandomUrlSafeString(byteLength: number): string {
  const array = new Uint8Array(byteLength);
  window.crypto.getRandomValues(array);
  return toBase64Url(array);
}

async function computeS256Challenge(verifier: string): Promise<string> {
  const data = new TextEncoder().encode(verifier);
  const digest = await window.crypto.subtle.digest('SHA-256', data);
  return toBase64Url(new Uint8Array(digest));
}

/**
 * Generates an Intervals.icu OAuth 2.0 + PKCE (S256) authorization URL directly on the client
 * using the registered `intervalscompanion://oauth/callback` deep-link redirect URI.
 */
export async function createNativePkceAuthorizeUrl(): Promise<string> {
  const codeVerifier = generateRandomUrlSafeString(48);
  const codeChallenge = await computeS256Challenge(codeVerifier);
  const state = generateRandomUrlSafeString(16);

  try {
    localStorage.setItem(PKCE_VERIFIER_STORAGE_KEY, codeVerifier);
    localStorage.setItem(PKCE_STATE_STORAGE_KEY, state);
  } catch {
    // ignore storage errors
  }

  const params = new URLSearchParams({
    client_id: INTERVALS_CLIENT_ID,
    redirect_uri: INTERVALS_NATIVE_REDIRECT_URI,
    scope: INTERVALS_SCOPES,
    state,
    response_type: 'code',
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
  });

  return `${INTERVALS_OAUTH_AUTHORIZE_URL}?${params.toString()}`;
}

export interface OAuthExchangeResult {
  accessToken: string;
  athleteId: string;
  athleteName: string;
  athleteAvatarUrl?: string;
}

/**
 * Validates and normalizes an HTTPS avatar URL, blocking non-HTTPS schemes (e.g. javascript:, data:)
 * and embedded credentials.
 */
export function sanitizeHttpsAvatarUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return '';
    if (parsed.username || parsed.password) return '';
    if (!parsed.hostname) return '';
    return `https://${parsed.host}${parsed.pathname}${parsed.search}`;
  } catch {
    return '';
  }
}

/**
 * Safely extracts an HTTPS avatar URL (e.g. Intervals.icu `profile_medium`) from an athlete payload.
 */
export function extractSafeAvatarUrl(raw: unknown): string {
  if (!raw || typeof raw !== 'object') return '';
  const obj = raw as Record<string, unknown>;
  const nested =
    obj.athlete && typeof obj.athlete === 'object'
      ? (obj.athlete as Record<string, unknown>)
      : null;

  const candidates = [
    obj.profile_medium,
    obj.profileMedium,
    obj.profile,
    nested?.profile_medium,
    nested?.profileMedium,
    nested?.profile,
  ];

  for (const val of candidates) {
    const safeUrl = sanitizeHttpsAvatarUrl(val);
    if (safeUrl) return safeUrl;
  }
  return '';
}

function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 15000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, {
    ...options,
    signal: controller.signal,
  }).finally(() => clearTimeout(timer));
}

/**
 * Exchanges an OAuth 2.0 authorization `code` + stored PKCE `code_verifier` directly with Intervals.icu.
 */
export async function exchangeNativePkceCode(
  code: string,
  returnedState?: string
): Promise<OAuthExchangeResult> {
  let codeVerifier = '';
  let expectedState = '';
  try {
    codeVerifier = localStorage.getItem(PKCE_VERIFIER_STORAGE_KEY) || '';
    expectedState = localStorage.getItem(PKCE_STATE_STORAGE_KEY) || '';
  } catch {
    // ignore
  }

  if (returnedState && expectedState && returnedState !== expectedState) {
    throw new Error('OAuth security state mismatch (CSRF check). Please sign in again.');
  }

  const formParams = new URLSearchParams();
  formParams.set('client_id', INTERVALS_CLIENT_ID);
  formParams.set('code', code);
  formParams.set('grant_type', 'authorization_code');
  formParams.set('redirect_uri', INTERVALS_NATIVE_REDIRECT_URI);
  if (codeVerifier) {
    formParams.set('code_verifier', codeVerifier);
  }

  const tokenRes = await fetchWithTimeout(INTERVALS_OAUTH_TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: formParams.toString(),
  });

  if (!tokenRes.ok) {
    const errText = await tokenRes.text().catch(() => 'Token exchange failed');
    throw new Error(`Intervals.icu token exchange failed (${tokenRes.status}): ${errText}`);
  }

  const tokenData = await tokenRes.json();
  const accessToken = String(tokenData.access_token || '');
  if (!accessToken) {
    throw new Error('Intervals.icu did not return an access_token');
  }

  let athleteId = tokenData.athlete?.id ? String(tokenData.athlete.id) : '0';
  let athleteName = tokenData.athlete?.name ? String(tokenData.athlete.name) : '';
  let athleteAvatarUrl = extractSafeAvatarUrl(tokenData.athlete);

  if (!athleteName || !athleteAvatarUrl) {
    const authHeaders = {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    };
    try {
      const profileRes = await fetchWithTimeout(`${INTERVALS_BASE_URL}/athlete/0`, {
        headers: authHeaders,
      });
      if (profileRes.ok) {
        const profile = await profileRes.json();
        if (profile?.id) athleteId = String(profile.id);
        if (!athleteName && profile?.name) athleteName = String(profile.name);
        if (!athleteAvatarUrl) athleteAvatarUrl = extractSafeAvatarUrl(profile);
      }
    } catch {
      // ignore
    }

    if (!athleteAvatarUrl) {
      try {
        const summaryRes = await fetchWithTimeout(`${INTERVALS_BASE_URL}/athlete/0/profile`, {
          headers: authHeaders,
        });
        if (summaryRes.ok) {
          const summary = await summaryRes.json();
          if (!athleteAvatarUrl) athleteAvatarUrl = extractSafeAvatarUrl(summary);
          if (!athleteName && summary?.athlete?.name) {
            athleteName = String(summary.athlete.name);
          }
        }
      } catch {
        // ignore if endpoint requires additional scope
      }
    }
  }

  try {
    localStorage.removeItem(PKCE_VERIFIER_STORAGE_KEY);
    localStorage.removeItem(PKCE_STATE_STORAGE_KEY);
  } catch {
    // ignore
  }

  return {
    accessToken,
    athleteId: athleteId || '0',
    athleteName: athleteName || 'Intervals.icu Athlete',
    athleteAvatarUrl: athleteAvatarUrl || undefined,
  };
}

const RATE_LIMIT_UNTIL_KEY = 'intervals_icu_rate_limit_until_v1';
const RATE_LIMIT_STRIKES_KEY = 'intervals_icu_rate_limit_strikes_v1';
const MAX_BACKOFF_MS = 60 * 60 * 1000; // 60 minutes cap

export type IntervalsApiErrorCode = 'REVOKED' | 'RATE_LIMITED' | 'API_ERROR';

export class IntervalsApiError extends Error {
  readonly code: IntervalsApiErrorCode;
  readonly status: number;
  readonly retryAfterSec?: number;

  constructor(
    code: IntervalsApiErrorCode,
    status: number,
    message: string,
    retryAfterSec?: number
  ) {
    super(message);
    this.name = 'IntervalsApiError';
    this.code = code;
    this.status = status;
    this.retryAfterSec = retryAfterSec;
  }
}

export function parseRetryAfterSeconds(headerValue: string | null): number | undefined {
  if (!headerValue) return undefined;
  const trimmed = headerValue.trim();
  if (!trimmed) return undefined;
  if (/^\d+$/.test(trimmed)) {
    const secs = parseInt(trimmed, 10);
    return Number.isFinite(secs) && secs > 0 ? secs : undefined;
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isFinite(dateMs)) {
    const diffSec = Math.ceil((dateMs - Date.now()) / 1000);
    return diffSec > 0 ? diffSec : undefined;
  }
  return undefined;
}

export function getRateLimitRemainingMs(): number {
  try {
    const raw = localStorage.getItem(RATE_LIMIT_UNTIL_KEY);
    if (!raw) return 0;
    const untilMs = Number(raw);
    if (!Number.isFinite(untilMs)) return 0;
    const remaining = untilMs - Date.now();
    return remaining > 0 ? remaining : 0;
  } catch {
    return 0;
  }
}

export function recordRateLimitBackoff(retryAfterSec?: number): number {
  let strikes = 0;
  try {
    const prev = Number(localStorage.getItem(RATE_LIMIT_STRIKES_KEY) || '0');
    strikes = Number.isFinite(prev) && prev >= 0 ? prev + 1 : 1;
  } catch {
    strikes = 1;
  }

  // Respect Retry-After header when present; otherwise exponential backoff (2m, 5m, 15m, 30m, 60m)
  const fallbackStepsMs = [2 * 60_000, 5 * 60_000, 15 * 60_000, 30 * 60_000, MAX_BACKOFF_MS];
  const fallbackMs = fallbackStepsMs[Math.min(strikes - 1, fallbackStepsMs.length - 1)];
  const waitMs =
    retryAfterSec && retryAfterSec > 0
      ? Math.min(MAX_BACKOFF_MS, Math.max(30_000, retryAfterSec * 1000))
      : fallbackMs;

  const untilMs = Date.now() + waitMs;
  try {
    localStorage.setItem(RATE_LIMIT_UNTIL_KEY, String(untilMs));
    localStorage.setItem(RATE_LIMIT_STRIKES_KEY, String(strikes));
  } catch {
    // ignore storage errors
  }
  return waitMs;
}

export function clearRateLimitBackoff(): void {
  try {
    localStorage.removeItem(RATE_LIMIT_UNTIL_KEY);
    localStorage.removeItem(RATE_LIMIT_STRIKES_KEY);
  } catch {
    // ignore
  }
}

export function formatBackoffDuration(waitMs: number): string {
  const totalSec = Math.max(1, Math.ceil(waitMs / 1000));
  if (totalSec < 90) {
    return `${totalSec}s`;
  }
  const mins = Math.ceil(totalSec / 60);
  return `${mins} min`;
}

/**
 * Syncs athlete profile, planned events, and completed activities directly from Intervals.icu REST API.
 */
export async function syncIntervalsDirect(
  accessToken: string,
  oldest: string,
  newest: string
): Promise<LiveIntervalsPayload> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    Accept: 'application/json',
  };

  const [athleteRes, eventsRes, activitiesRes] = await Promise.all([
    fetchWithTimeout(`${INTERVALS_BASE_URL}/athlete/0`, { headers }),
    fetchWithTimeout(
      `${INTERVALS_BASE_URL}/athlete/0/events?oldest=${encodeURIComponent(oldest)}&newest=${encodeURIComponent(newest)}&resolve=true`,
      { headers }
    ),
    fetchWithTimeout(
      `${INTERVALS_BASE_URL}/athlete/0/activities?oldest=${encodeURIComponent(oldest)}&newest=${encodeURIComponent(newest)}`,
      { headers }
    ),
  ]);

  // Honour OAuth revocation immediately when primary endpoints fail with HTTP 401 (or HTTP 403 on both)
  if (
    !eventsRes.ok &&
    !activitiesRes.ok &&
    (eventsRes.status === 401 ||
      activitiesRes.status === 401 ||
      (eventsRes.status === 403 && activitiesRes.status === 403))
  ) {
    const status =
      eventsRes.status === 401 || activitiesRes.status === 401 ? 401 : 403;
    throw new IntervalsApiError(
      'REVOKED',
      status,
      'Your Intervals.icu access was revoked or expired. Please sign in again.'
    );
  }

  // Respect HTTP 429 Too Many Requests with Retry-After / exponential backoff
  const rateLimitedRes = [eventsRes, activitiesRes, athleteRes].find(
    (r) => r.status === 429
  );
  if (rateLimitedRes) {
    const retryAfterSec = parseRetryAfterSeconds(rateLimitedRes.headers.get('Retry-After'));
    throw new IntervalsApiError(
      'RATE_LIMITED',
      429,
      'Intervals.icu rate limit reached. Backing off automatically.',
      retryAfterSec
    );
  }

  if (!eventsRes.ok && !activitiesRes.ok) {
    const errText = await eventsRes.text().catch(() => 'Intervals API error');
    throw new IntervalsApiError(
      'API_ERROR',
      eventsRes.status || 502,
      `Intervals.icu API returned ${eventsRes.status}: ${errText.slice(0, 160)}`
    );
  }

  const athlete = athleteRes.ok ? await athleteRes.json().catch(() => null) : null;
  const events = eventsRes.ok ? await eventsRes.json().catch(() => []) : [];
  const activities = activitiesRes.ok ? await activitiesRes.json().catch(() => []) : [];

  return {
    athlete,
    events: Array.isArray(events) ? events : [],
    activities: Array.isArray(activities) ? activities : [],
    wellness: [],
  };
}

export interface DirectActivityDetailAndStreams {
  activity: Record<string, unknown> | null;
  streams: Array<{ type: string; data: unknown[] }>;
}

/**
 * Fetches activity detail (including icu_intervals and icu_hr_zone_times) and streams directly from Intervals.icu REST API.
 */
export async function fetchActivityStreamsDirect(
  accessToken: string,
  activityId: string
): Promise<DirectActivityDetailAndStreams> {
  if (getRateLimitRemainingMs() > 0) {
    return { activity: null, streams: [] };
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    Accept: 'application/json',
  };

  const [detailRes, streamsRes] = await Promise.all([
    fetchWithTimeout(`${INTERVALS_BASE_URL}/activity/${encodeURIComponent(activityId)}?intervals=true`, {
      headers,
    }).catch(() => null),
    fetchWithTimeout(
      `${INTERVALS_BASE_URL}/activity/${encodeURIComponent(activityId)}/streams?types=time,distance,velocity_smooth,watts,heartrate,cadence,altitude`,
      { headers }
    ).catch(() => null),
  ]);

  if (detailRes?.status === 401 || streamsRes?.status === 401) {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('intervals-auth-revoked'));
    }
    return { activity: null, streams: [] };
  }

  const rateLimitedRes =
    detailRes?.status === 429 ? detailRes : streamsRes?.status === 429 ? streamsRes : null;
  if (rateLimitedRes) {
    recordRateLimitBackoff(parseRetryAfterSeconds(rateLimitedRes.headers.get('Retry-After')));
    return { activity: null, streams: [] };
  }

  const activity =
    detailRes && detailRes.ok ? await detailRes.json().catch(() => null) : null;
  const streamsRaw =
    streamsRes && streamsRes.ok ? await streamsRes.json().catch(() => []) : [];

  return {
    activity: activity && typeof activity === 'object' ? (activity as Record<string, unknown>) : null,
    streams: Array.isArray(streamsRaw) ? streamsRaw : [],
  };
}
