import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  CalendarClock,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  Gauge,
  Globe,
  HelpCircle,
  Languages,
  Laptop,
  LayoutGrid,
  LogOut,
  Mail,
  Moon,
  Plus,
  RefreshCw,
  Settings as SettingsIcon,
  Share2,
  Shield,
  ShieldCheck,
  Star,
  StickyNote,
  Sun,
  User,
  Wifi,
} from 'lucide-react';
import {
  AppSettings,
  ThemeMode,
  UnitSystem,
  WidgetDisplayMode,
} from '../types/settings';
import { LocaleMeta } from '../i18n/useTranslation';
import { requestNotificationPermission } from '../utils/notifications';
import { sanitizeHttpsAvatarUrl } from '../utils/intervalsClient';
import { toLocalIsoDate } from '../utils/formatters';
import {
  isNativeWidgetPinSupported,
  requestPinAndroidWidget,
  resolveWidgetPreviewForDate,
  WidgetSnapshotPayload,
} from '../utils/widgetBridge';

export type SettingsSubMenu =
  | null
  | 'account'
  | 'notifications'
  | 'widget'
  | 'language'
  | 'appearance'
  | 'sync'
  | 'terms'
  | 'about';

const PRIVACY_POLICY_REPO_URL =
  'https://github.com/Miltt/Intervals-Mobile-Companion/blob/main/PRIVACY.md';
const TERMS_REPO_URL =
  'https://github.com/Miltt/Intervals-Mobile-Companion/blob/main/TERMS.md';
const GITHUB_REPO_URL =
  'https://github.com/Miltt/Intervals-Mobile-Companion';
const PLAY_STORE_PACKAGE_ID = 'icu.intervals.companion';
const PLAY_STORE_WEB_URL = `https://play.google.com/store/apps/details?id=${PLAY_STORE_PACKAGE_ID}`;
const SUPPORT_EMAIL = 'inbox@miltt.net';
const APP_VERSION_STR = import.meta.env.VITE_APP_VERSION || '1.4.0';
const APP_BUILD_NUM = import.meta.env.VITE_BUILD_NUMBER
  ? `Build #${import.meta.env.VITE_BUILD_NUMBER}`
  : 'Build 2026.12';
const APP_BUILD_VERSION = `v${APP_VERSION_STR} (${APP_BUILD_NUM})`;

const FAQ_ITEMS = [
  {
    id: 'oauth-sync',
    question: 'How does Intervals.icu OAuth 2.0 sync work?',
    answer:
      'Intervals Companion connects directly to your Intervals.icu account using official OAuth 2.0 authentication with PKCE (S256). Your OAuth access token and cached training calendar are stored locally on your device only — no third-party intermediate servers store your credentials or workout history.',
  },
  {
    id: 'auto-manual-sync',
    question: 'How do Auto-Sync (6h / 12h / 24h) and Manual Sync work?',
    answer:
      'You can pull down from the top of the Calendar or Incoming screen at any time to trigger an immediate sync. When Auto-Sync (6h, 12h, or 24h) is selected under Settings → Sync & Units, the app automatically refreshes your calendar and completed activities on schedule and when you resume the app (while respecting your Wi-Fi-only preference).',
  },
  {
    id: 'landscape-charts',
    question: 'How do I view larger telemetry charts in Landscape mode?',
    answer:
      'Open any Completed Activity or Planned Running Workout and either rotate your phone horizontally or tap the "Wide Chart" button in the top-right corner. The summary cards collapse automatically so the interactive Pace, Heart Rate, Power, Cadence, and Altitude charts fill the wide screen.',
  },
  {
    id: 'sport-filters',
    question: 'Why are some workout types hidden on my Calendar?',
    answer:
      'Tap the circular Filter button in the bottom-right corner of the Calendar or Incoming screen. You can filter by status (All, Scheduled, Completed) and toggle any sport discovered in your Intervals.icu account.',
  },
  {
    id: 'morning-digest',
    question: 'How do Morning Workout Digest notifications work?',
    answer:
      'Under Settings → Notifications, enable the Daily Morning Workout Digest and pick your preferred reminder time. The app schedules local device notifications summarizing your planned workouts for each upcoming training day.',
  },
  {
    id: 'home-widget',
    question: 'How does the Android Home Screen Widget stay up to date?',
    answer:
      'The Today widget displays whatever workouts and Calendar Notes the app currently has synced — without extra background API requests. At midnight it automatically rolls over to the new day from your cached schedule, and clears immediately if you sign out.',
  },
];

interface SettingsScreenProps {
  settings: AppSettings;
  isLight: boolean;
  isTabletLandscape?: boolean;
  lastSyncLabel: string;
  nextSyncLabel: string;
  scheduledDigestCount?: number;
  widgetPreviewSnapshot?: WidgetSnapshotPayload;
  todayIso?: string;
  t: (key: string, params?: Record<string, string | number>) => string;
  availableLanguages: LocaleMeta[];
  activeSubMenu: SettingsSubMenu;
  onSelectSubMenu: (subMenu: SettingsSubMenu) => void;
  onExitSettings?: () => void;
  onSyncLanguagesFromGitHub: () => Promise<number>;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onOpenWebLogin: () => void;
  onLogout: () => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  settings,
  isLight,
  isTabletLandscape = false,
  lastSyncLabel,
  nextSyncLabel,
  scheduledDigestCount = 0,
  widgetPreviewSnapshot,
  todayIso,
  t,
  availableLanguages,
  activeSubMenu,
  onSelectSubMenu,
  onExitSettings,
  onSyncLanguagesFromGitHub,
  onUpdateSettings,
  onOpenWebLogin,
  onLogout,
}) => {
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState<boolean>(false);
  const [openFaqId, setOpenFaqId] = useState<string | null>('oauth-sync');
  const [avatarLoadError, setAvatarLoadError] = useState<boolean>(false);
  const [widgetPinHint, setWidgetPinHint] = useState<'idle' | 'requested' | 'manual'>('idle');

  const safeAvatarUrl = useMemo(
    () => sanitizeHttpsAvatarUrl(settings.athleteAvatarUrl),
    [settings.athleteAvatarUrl]
  );

  useEffect(() => {
    setAvatarLoadError(false);
  }, [safeAvatarUrl]);

  const effectiveSubMenu: SettingsSubMenu = isTabletLandscape
    ? activeSubMenu || 'account'
    : activeSubMenu;

  const flashSaved = (msg: string) => {
    setSavedFeedback(msg);
    setTimeout(() => setSavedFeedback(null), 2400);
  };

  const handleConfirmLogout = () => {
    setShowLogoutConfirm(false);
    onLogout();
    flashSaved(t('settings.account.not_signed_in'));
  };

  const handleRateApp = () => {
    if (typeof window !== 'undefined') {
      const win = window as Window & {
        AndroidShare?: {
          openPlayStore?: (pkg: string) => void;
        };
      };
      if (win.AndroidShare && typeof win.AndroidShare.openPlayStore === 'function') {
        win.AndroidShare.openPlayStore(PLAY_STORE_PACKAGE_ID);
        return;
      }
      window.location.assign(PLAY_STORE_WEB_URL);
    }
  };

  const handleShareApp = async () => {
    const shareTitle = 'Intervals Companion for Android';
    const shareText = `Check out Intervals Companion — a fast mobile training calendar & telemetry viewer for Intervals.icu: ${PLAY_STORE_WEB_URL}`;

    if (typeof window !== 'undefined') {
      const win = window as Window & {
        AndroidShare?: {
          shareApp?: (title: string, text: string) => void;
        };
      };
      if (win.AndroidShare && typeof win.AndroidShare.shareApp === 'function') {
        win.AndroidShare.shareApp(shareTitle, shareText);
        return;
      }
    }

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: shareTitle,
          text: 'Check out Intervals Companion — mobile training calendar & telemetry viewer for Intervals.icu',
          url: PLAY_STORE_WEB_URL,
        });
        return;
      } catch {
        // User cancelled or share failed; fall back to clipboard
      }
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(shareText);
        flashSaved('Google Play share link copied!');
      } catch {
        // ignore
      }
    }
  };

  const cardClass = isLight
    ? 'rounded-2xl bg-white border border-slate-200 p-4 space-y-3.5 shadow-sm'
    : 'rounded-2xl bg-[#161923] border border-slate-800/90 p-4 space-y-3.5';

  const menuItemClass = isLight
    ? 'w-full rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 px-4 py-3.5 flex items-center justify-between gap-3 transition-colors cursor-pointer shadow-xs text-left'
    : 'w-full rounded-2xl bg-[#161923] hover:bg-[#1b2030] border border-slate-800/90 px-4 py-3.5 flex items-center justify-between gap-3 transition-colors cursor-pointer text-left';

  const getMenuItemClass = (sub: Exclude<SettingsSubMenu, null>) => {
    const isActive = isTabletLandscape && effectiveSubMenu === sub;
    if (isActive) {
      return isLight
        ? 'w-full rounded-2xl bg-cyan-50/90 border border-cyan-500 ring-1 ring-cyan-500/30 px-4 py-3.5 flex items-center justify-between gap-3 transition-colors cursor-pointer shadow-xs text-left'
        : 'w-full rounded-2xl bg-cyan-500/12 border border-cyan-500/70 ring-1 ring-cyan-500/30 px-4 py-3.5 flex items-center justify-between gap-3 transition-colors cursor-pointer text-left';
    }
    return menuItemClass;
  };

  const labelClass = isLight
    ? 'text-xs font-bold uppercase tracking-wider text-slate-500 font-mono'
    : 'text-xs font-bold uppercase tracking-wider text-cyan-400 font-mono';

  const subTextClass = isLight ? 'text-xs text-slate-600' : 'text-xs text-slate-400';

  const currentLangMeta =
    availableLanguages.find((l) => l.code === settings.language) ||
    availableLanguages[0];

  const subMenuTitleMap: Record<Exclude<SettingsSubMenu, null>, string> = {
    account: t('settings.menu.account'),
    notifications: t('settings.menu.notifications'),
    widget: t('settings.menu.widget'),
    language: t('settings.menu.language'),
    appearance: t('settings.menu.appearance'),
    sync: t('settings.menu.sync'),
    terms: t('settings.menu.terms'),
    about: 'About, Help & FAQ',
  };

  const resolvedTodayIso = todayIso || toLocalIsoDate(new Date());
  const widgetPreview = useMemo(() => {
    if (!widgetPreviewSnapshot) return null;
    return resolveWidgetPreviewForDate(widgetPreviewSnapshot, resolvedTodayIso);
  }, [widgetPreviewSnapshot, resolvedTodayIso]);

  const widgetHeaderDateLabel = useMemo(() => {
    const [y, m, d] = resolvedTodayIso.split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    const weekday = dt.toLocaleDateString('en-US', { weekday: 'short' });
    const month = dt.toLocaleDateString('en-US', { month: 'short' });
    return `${weekday} ${dt.getDate()} ${month}`;
  }, [resolvedTodayIso]);

  const widgetFallbackDateLabel = useMemo(() => {
    if (!widgetPreview?.fallbackDateIso) return '';
    const [y, m, d] = widgetPreview.fallbackDateIso.split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    const weekday = dt.toLocaleDateString('en-US', { weekday: 'short' });
    const month = dt.toLocaleDateString('en-US', { month: 'short' });
    return `${weekday} ${dt.getDate()} ${month}`;
  }, [widgetPreview?.fallbackDateIso]);

  const widgetModeShortLabel =
    settings.widgetDisplayMode === 'planned'
      ? t('widget.mode.planned')
      : settings.widgetDisplayMode === 'completed'
      ? t('widget.mode.completed')
      : t('widget.mode.all');

  return (
    <div className="space-y-4 pt-1 pb-10">
      {/* Top Section: Settings Title & Subtitle (or Sub-Menu Header when inside a sub-menu on Portrait) */}
      <div className="flex items-center justify-between gap-2">
        {isTabletLandscape ? (
          <div className="flex items-center gap-3">
            {onExitSettings && (
              <button
                type="button"
                onClick={onExitSettings}
                aria-label="Back to Calendar"
                className={`w-10 h-10 rounded-full border flex items-center justify-center transition-colors cursor-pointer shrink-0 active:scale-95 ${
                  isLight
                    ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                    : 'bg-[#161923] border-slate-700/90 text-slate-100 hover:bg-slate-800'
                }`}
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div>
              <h1 className="text-base sm:text-lg font-extrabold tracking-tight">
                {t('settings.title')} ·{' '}
                <span className="text-cyan-500">
                  {effectiveSubMenu ? subMenuTitleMap[effectiveSubMenu] : ''}
                </span>
              </h1>
              <p className={subTextClass}>{t('settings.subtitle')}</p>
            </div>
          </div>
        ) : activeSubMenu === null ? (
          <div className="flex items-center gap-3">
            {onExitSettings && (
              <button
                type="button"
                onClick={onExitSettings}
                aria-label="Back to Calendar"
                className={`w-10 h-10 rounded-full border flex items-center justify-center transition-colors cursor-pointer shrink-0 active:scale-95 ${
                  isLight
                    ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                    : 'bg-[#161923] border-slate-700/90 text-slate-100 hover:bg-slate-800'
                }`}
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div>
              <h1 className="text-base sm:text-lg font-extrabold tracking-tight">
                {t('settings.title')}
              </h1>
              <p className={subTextClass}>{t('settings.subtitle')}</p>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onSelectSubMenu(null)}
              aria-label="Back to Settings"
              className={`w-10 h-10 rounded-full border flex items-center justify-center transition-colors cursor-pointer shrink-0 active:scale-95 ${
                isLight
                  ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                  : 'bg-[#161923] border-slate-700/90 text-slate-100 hover:bg-slate-800'
              }`}
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-cyan-400">
                {t('settings.title')}
              </div>
              <h1 className="text-base sm:text-lg font-extrabold tracking-tight">
                {subMenuTitleMap[activeSubMenu]}
              </h1>
            </div>
          </div>
        )}

        {savedFeedback && (
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 text-xs font-medium">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{savedFeedback}</span>
          </div>
        )}
      </div>

      <div
        className={
          isTabletLandscape
            ? 'grid grid-cols-12 gap-4 items-start'
            : 'space-y-4'
        }
      >
      {/* MAIN SETTINGS SUB-MENU LIST (Left Pane on Tablet Landscape, Full View when activeSubMenu === null on Portrait) */}
      {(activeSubMenu === null || isTabletLandscape) && (
        <div className={isTabletLandscape ? 'col-span-5 space-y-2.5' : 'space-y-2.5'}>
          {/* 1. Account */}
          <button
            type="button"
            onClick={() => onSelectSubMenu('account')}
            className={getMenuItemClass('account')}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shrink-0">
                <User className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold truncate">
                  {t('settings.menu.account')}
                </div>
                <div className={subTextClass}>
                  {settings.isLoggedIn
                    ? `${settings.athleteName} · ${t('settings.account.connected')}`
                    : t('settings.account.not_signed_in')}
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>

          {/* 2. Notifications */}
          <button
            type="button"
            onClick={() => onSelectSubMenu('notifications')}
            className={getMenuItemClass('notifications')}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                <Bell className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold truncate">
                  {t('settings.menu.notifications')}
                </div>
                <div className={subTextClass}>
                  {t('settings.prefs.morning_digest')} ·{' '}
                  {settings.morningWorkoutNotification
                    ? settings.workoutNotificationTime || '07:00'
                    : 'OFF'}
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>

          {/* 3. Home Screen Widget */}
          <button
            type="button"
            onClick={() => onSelectSubMenu('widget')}
            className={getMenuItemClass('widget')}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400 shrink-0">
                <LayoutGrid className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold truncate">
                  {t('settings.menu.widget')}
                </div>
                <div className={subTextClass}>
                  {widgetModeShortLabel} ·{' '}
                  {settings.widgetShowNotes
                    ? t('widget.summary.notes_on')
                    : t('widget.summary.notes_off')}
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>

          {/* 4. Language */}
          <button
            type="button"
            onClick={() => onSelectSubMenu('language')}
            className={getMenuItemClass('language')}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400 shrink-0">
                <Languages className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold truncate">
                  {t('settings.menu.language')}
                </div>
                <div className={subTextClass}>
                  {currentLangMeta
                    ? `${currentLangMeta.flag} ${currentLangMeta.nativeName}`
                    : settings.language.toUpperCase()}
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>

          {/* 4. Appearance */}
          <button
            type="button"
            onClick={() => onSelectSubMenu('appearance')}
            className={getMenuItemClass('appearance')}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                <Sun className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold truncate">
                  {t('settings.menu.appearance')}
                </div>
                <div className={subTextClass}>
                  {t(`settings.theme.${settings.themeMode}`)}
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>

          {/* 5. Sync */}
          <button
            type="button"
            onClick={() => onSelectSubMenu('sync')}
            className={getMenuItemClass('sync')}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400 shrink-0">
                <RefreshCw className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold truncate">
                  {t('settings.menu.sync')}
                </div>
                <div className={subTextClass}>
                  {settings.autoSyncHours === 0
                    ? t('settings.autosync.manual')
                    : t('app.subtitle.auto_hours', { hours: settings.autoSyncHours })}{' '}
                  · {t('settings.prefs.days', { days: settings.lookaheadDays })} ·{' '}
                  {settings.units === 'metric' ? 'km' : 'mi'}
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>

          {/* 6. Terms and Conditions */}
          <button
            type="button"
            onClick={() => onSelectSubMenu('terms')}
            className={getMenuItemClass('terms')}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-purple-500/15 border border-purple-500/30 flex items-center justify-center text-purple-400 shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold truncate">
                  {t('settings.menu.terms')}
                </div>
                <div className={subTextClass}>{t('settings.terms.subtitle')}</div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>

          {/* 7. Privacy Policy (Opens existing PRIVACY.md from Git repo in browser) */}
          <a
            href={PRIVACY_POLICY_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={menuItemClass}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-teal-400 shrink-0">
                <Shield className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold truncate">
                  {t('settings.menu.privacy')}
                </div>
                <div className={subTextClass}>
                  {t('settings.privacy.subtitle')}
                </div>
              </div>
            </div>
            <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
          </a>

          {/* 8. About, Help & FAQ (Rate App, Share App & OAuth Sync FAQ) */}
          <button
            type="button"
            onClick={() => onSelectSubMenu('about')}
            className={getMenuItemClass('about')}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400 shrink-0">
                <HelpCircle className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold truncate">
                  About, Help &amp; FAQ
                </div>
                <div className={subTextClass}>
                  How OAuth sync works · Rate &amp; Share
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>

          {/* Build Version inside Left Pane when in Tablet Landscape */}
          {isTabletLandscape && (
            <div className="pt-3 flex flex-col items-center justify-center text-center">
              <div className="text-[11px] font-mono text-slate-500">
                Intervals Companion · {APP_BUILD_VERSION}
              </div>
            </div>
          )}
        </div>
      )}

      {/* RIGHT PANE / DETAIL SUB-MENUS */}
      <div className={isTabletLandscape ? 'col-span-7 min-w-0' : 'w-full'}>
      {/* SUB-MENU 1: ACCOUNT */}
      {effectiveSubMenu === 'account' && (
        <div className={cardClass}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <User className="w-4 h-4 text-cyan-500" />
              <span className={labelClass}>{t('settings.account.title')}</span>
            </div>
            <span
              className={`text-[11px] font-mono px-2.5 py-0.5 rounded-full font-semibold ${
                settings.isLoggedIn
                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                  : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
              }`}
            >
              {settings.isLoggedIn
                ? t('settings.account.connected')
                : t('settings.account.not_signed_in')}
            </span>
          </div>

          {settings.isLoggedIn ? (
            <div className="space-y-3">
              <div
                className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                  isLight
                    ? 'bg-slate-50 border-slate-200'
                    : 'bg-[#10131b] border-slate-800'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  {safeAvatarUrl && !avatarLoadError ? (
                    <img
                      src={safeAvatarUrl}
                      alt={settings.athleteName || 'Athlete'}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarLoadError(true)}
                      className="w-10 h-10 rounded-full object-cover shrink-0 border border-slate-700/60"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-cyan-500 to-indigo-600 flex items-center justify-center text-white font-bold text-sm shrink-0">
                      {(settings.athleteName || 'A').charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold truncate">
                      {settings.athleteName}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono truncate">
                      {settings.athleteEmail} · Web OAuth 2.0
                    </div>
                  </div>
                </div>

                <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
              </div>

              <button
                type="button"
                onClick={() => setShowLogoutConfirm(true)}
                className="w-full py-2.5 px-4 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-400 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{t('settings.account.logout')}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <p className={subTextClass}>{t('settings.account.login_desc')}</p>
              <button
                type="button"
                onClick={onOpenWebLogin}
                className="w-full py-3 px-4 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-md transition-colors cursor-pointer"
              >
                <Globe className="w-4 h-4" />
                <span>{t('settings.account.login_btn')}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* SUB-MENU 2: NOTIFICATIONS */}
      {effectiveSubMenu === 'notifications' && (
        <div className={cardClass}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-cyan-500" />
              <span className={labelClass}>{t('settings.menu.notifications')}</span>
            </div>
            {settings.morningWorkoutNotification && (
              <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-semibold">
                {scheduledDigestCount > 0
                  ? `${scheduledDigestCount} days scheduled`
                  : 'Active'}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={async () => {
              const nextVal = !settings.morningWorkoutNotification;
              if (nextVal) {
                await requestNotificationPermission();
              }
              onUpdateSettings({
                morningWorkoutNotification: nextVal,
              });
              flashSaved(`${t('settings.prefs.morning_digest')}: ${nextVal ? 'ON' : 'OFF'}`);
            }}
            className={`w-full p-3.5 rounded-xl border flex items-center justify-between text-left cursor-pointer ${
              settings.morningWorkoutNotification
                ? 'bg-emerald-500/10 border-emerald-500/50'
                : isLight
                ? 'bg-slate-50 border-slate-200'
                : 'bg-[#10131b] border-slate-800'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Bell className="w-4 h-4 text-emerald-400 shrink-0" />
              <div>
                <div className="text-xs font-semibold">
                  {t('settings.prefs.morning_digest')}
                </div>
                <div className="text-[11px] text-slate-400 font-mono">
                  {settings.workoutNotificationTime || '07:00'}
                </div>
              </div>
            </div>
            <span
              className={`text-xs font-mono font-bold ${
                settings.morningWorkoutNotification ? 'text-emerald-400' : 'text-slate-500'
              }`}
            >
              {settings.morningWorkoutNotification ? 'ON' : 'OFF'}
            </span>
          </button>

          {/* Notification Time Picker */}
          <div
            className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 transition-opacity ${
              !settings.morningWorkoutNotification ? 'opacity-50' : ''
            } ${
              isLight
                ? 'bg-slate-50 border-slate-200'
                : 'bg-[#10131b] border-slate-800'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Clock className="w-4 h-4 text-cyan-400 shrink-0" />
              <div>
                <div className="text-xs font-semibold">
                  {t('settings.prefs.digest_time')}
                </div>
                <div className="text-[11px] text-slate-400">
                  {t('settings.prefs.digest_time_sub')}
                </div>
              </div>
            </div>

            <input
              type="time"
              value={settings.workoutNotificationTime || '07:00'}
              disabled={!settings.morningWorkoutNotification}
              onChange={(e) => {
                const nextTime = e.target.value || '07:00';
                onUpdateSettings({ workoutNotificationTime: nextTime });
                flashSaved(`${t('settings.prefs.morning_digest')} · ${nextTime}`);
              }}
              aria-label={t('settings.prefs.digest_time')}
              className={`px-3 py-1.5 rounded-xl border text-xs font-mono font-bold cursor-pointer focus:outline-none focus:border-cyan-500 ${
                isLight
                  ? 'bg-white border-slate-300 text-slate-900'
                  : 'bg-[#161923] border-slate-700 text-cyan-300 [color-scheme:dark]'
              }`}
            />
          </div>
        </div>
      )}

      {/* SUB-MENU 3: LANGUAGE */}
      {effectiveSubMenu === 'language' && (
        <div className={cardClass}>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Languages className="w-4 h-4 text-cyan-500 shrink-0" />
              <span className={labelClass}>{t('settings.language.title')}</span>
            </div>

            <select
              value={settings.language}
              onMouseDown={() => {
                onSyncLanguagesFromGitHub().catch(() => {});
              }}
              onTouchStart={() => {
                onSyncLanguagesFromGitHub().catch(() => {});
              }}
              onChange={(e) => {
                const nextCode = e.target.value;
                onUpdateSettings({ language: nextCode });
                const found = availableLanguages.find((l) => l.code === nextCode);
                if (found) {
                  flashSaved(`${found.flag} ${found.nativeName}`);
                }
              }}
              className={`px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer focus:outline-none focus:border-cyan-500 ${
                isLight
                  ? 'bg-slate-50 border-slate-300 text-slate-900'
                  : 'bg-[#10131b] border-slate-700 text-slate-100'
              }`}
            >
              {availableLanguages.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.flag} {lang.nativeName} ({lang.code.toUpperCase()})
                </option>
              ))}
            </select>
          </div>

          <p className={`text-xs leading-relaxed ${subTextClass}`}>
            {t('settings.language.desc')}
          </p>
        </div>
      )}

      {/* SUB-MENU 4: APPEARANCE */}
      {effectiveSubMenu === 'appearance' && (
        <div className={cardClass}>
          <div className="flex items-center gap-2">
            <Sun className="w-4 h-4 text-cyan-500" />
            <span className={labelClass}>{t('settings.theme.title')}</span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'system', label: t('settings.theme.system'), icon: Laptop },
                { id: 'dark', label: t('settings.theme.dark'), icon: Moon },
                { id: 'light', label: t('settings.theme.light'), icon: Sun },
              ] as { id: ThemeMode; label: string; icon: React.FC<{ className?: string }> }[]
            ).map((themeOpt) => {
              const Icon = themeOpt.icon;
              const active = settings.themeMode === themeOpt.id;
              return (
                <button
                  key={themeOpt.id}
                  type="button"
                  onClick={() => {
                    onUpdateSettings({ themeMode: themeOpt.id });
                    flashSaved(themeOpt.label);
                  }}
                  className={`py-2.5 px-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-cyan-500/15 border-cyan-500 text-cyan-400'
                      : isLight
                      ? 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
                      : 'bg-[#10131b] border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{themeOpt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* SUB-MENU 5: SYNC */}
      {effectiveSubMenu === 'sync' && (
        <div className="space-y-3.5">
          {/* Auto-Sync Interval + Wi-Fi Only + Incoming Lookahead (7/14/28 Days) + Pace & Distance Units */}
          <div className={cardClass}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-cyan-500" />
                <span className={labelClass}>{t('settings.autosync.title')}</span>
              </div>
              <span className="text-[11px] font-mono text-slate-400">
                {t('settings.autosync.last', { time: lastSyncLabel })}
              </span>
            </div>

            <p className={subTextClass}>{t('settings.autosync.desc')}</p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  {
                    hours: 6,
                    label: t('settings.autosync.6h'),
                    sub: t('settings.autosync.6h_sub'),
                  },
                  {
                    hours: 12,
                    label: t('settings.autosync.12h'),
                    sub: t('settings.autosync.12h_sub'),
                  },
                  {
                    hours: 24,
                    label: t('settings.autosync.24h'),
                    sub: t('settings.autosync.24h_sub'),
                  },
                  {
                    hours: 0,
                    label: t('settings.autosync.manual'),
                    sub: t('settings.autosync.manual_sub'),
                  },
                ] as { hours: 6 | 12 | 24 | 0; label: string; sub: string }[]
              ).map((item) => {
                const active = settings.autoSyncHours === item.hours;
                return (
                  <button
                    key={item.hours}
                    type="button"
                    onClick={() => {
                      onUpdateSettings({ autoSyncHours: item.hours });
                      flashSaved(item.label);
                    }}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      active
                        ? 'bg-cyan-500/15 border-cyan-500 text-cyan-400 font-bold'
                        : isLight
                        ? 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
                        : 'bg-[#10131b] border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-xs font-mono font-bold">{item.label}</div>
                    <div className={`text-[10px] mt-0.5 ${subTextClass}`}>{item.sub}</div>
                  </button>
                );
              })}
            </div>

            <div className="text-[11px] font-mono text-slate-400 flex items-center justify-between pt-0.5">
              <span>
                {settings.autoSyncHours === 0
                  ? t('settings.autosync.manual')
                  : `PeriodicWorkRequest (${settings.autoSyncHours}h)`}
              </span>
              {settings.autoSyncHours > 0 && <span>{nextSyncLabel}</span>}
            </div>

            {/* Auto-Sync on Wi-Fi Only Button */}
            <div className="pt-2 border-t border-slate-800/40">
              <button
                type="button"
                onClick={() => {
                  const nextWifi = !settings.wifiOnlySync;
                  onUpdateSettings({ wifiOnlySync: nextWifi });
                  flashSaved(`${t('settings.prefs.wifi_only')}: ${nextWifi ? 'ON' : 'OFF'}`);
                }}
                className={`w-full p-3 rounded-xl border flex items-center justify-between text-left cursor-pointer ${
                  settings.wifiOnlySync
                    ? 'bg-cyan-500/10 border-cyan-500/50'
                    : isLight
                    ? 'bg-slate-50 border-slate-200'
                    : 'bg-[#10131b] border-slate-800'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Wifi className="w-4 h-4 text-cyan-400 shrink-0" />
                  <div>
                    <div className="text-xs font-semibold">{t('settings.prefs.wifi_only')}</div>
                    <div className="text-[11px] text-slate-400">WorkManager UNMETERED</div>
                  </div>
                </div>
                <span
                  className={`text-xs font-mono font-bold ${
                    settings.wifiOnlySync ? 'text-cyan-400' : 'text-slate-500'
                  }`}
                >
                  {settings.wifiOnlySync ? 'ON' : 'OFF'}
                </span>
              </button>
            </div>

            {/* Incoming Workouts Lookahead (7, 14, 28 Days) */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/40">
              <div className="flex items-center gap-2">
                <CalendarRange className="w-4 h-4 text-slate-400" />
                <div>
                  <div className="text-xs font-semibold">{t('settings.prefs.lookahead')}</div>
                  <div className={subTextClass}>{t('settings.prefs.lookahead_sub')}</div>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {([7, 14, 28] as const).map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => {
                      onUpdateSettings({ lookaheadDays: days });
                      flashSaved(t('settings.prefs.days', { days }));
                    }}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-mono font-semibold cursor-pointer ${
                      settings.lookaheadDays === days
                        ? 'bg-cyan-500/15 border-cyan-500 text-cyan-400'
                        : isLight
                        ? 'bg-slate-50 border-slate-200 text-slate-700'
                        : 'bg-[#10131b] border-slate-800 text-slate-300'
                    }`}
                  >
                    {t('settings.prefs.days', { days })}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 5C. Pace & Distance Units (Separate Section) */}
          <div className={cardClass}>
            <div className="flex items-center gap-2">
              <Gauge className="w-4 h-4 text-cyan-500" />
              <span className={labelClass}>{t('settings.prefs.units')}</span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className={subTextClass}>{t('settings.prefs.units_sub')}</div>
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-900/20 border border-slate-700/40">
                {(
                  [
                    { id: 'metric', label: 'km · min/km' },
                    { id: 'imperial', label: 'mi · min/mi' },
                  ] as { id: UnitSystem; label: string }[]
                ).map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => {
                      onUpdateSettings({ units: u.id });
                      flashSaved(u.label);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition-colors cursor-pointer ${
                      settings.units === u.id
                        ? 'bg-cyan-600 text-white'
                        : isLight
                        ? 'text-slate-600 hover:text-slate-900'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {u.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-MENU: HOME SCREEN WIDGET */}
      {effectiveSubMenu === 'widget' && (
        <div className="space-y-4">
          {/* 1. Live Android Widget Preview */}
          <div className={cardClass}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <LayoutGrid className="w-4 h-4 text-sky-500" />
                <span className={labelClass}>{t('widget.preview.title')}</span>
              </div>
              <span className="text-[11px] font-mono text-slate-400">
                4×2 · Resizable
              </span>
            </div>

            {/* Wallpaper backdrop simulating Android home screen */}
            <div
              className={`rounded-3xl p-3.5 border ${
                isLight
                  ? 'bg-gradient-to-br from-sky-100/80 via-indigo-50/70 to-slate-100 border-slate-200/80'
                  : 'bg-gradient-to-br from-[#0c1220] via-[#101627] to-[#0a0d16] border-slate-800/80'
              }`}
            >
              {/* Material You Widget Card */}
              <div
                className={`rounded-[22px] border p-3.5 space-y-2.5 shadow-lg ${
                  isLight
                    ? 'bg-white/95 border-slate-200/90 text-slate-900'
                    : 'bg-[#151821]/95 border-[#252b3b] text-slate-100'
                }`}
              >
                {/* Widget Header */}
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-extrabold tracking-tight text-sky-500">
                        {t('calendar.today')}
                      </span>
                      <span className="text-[11px] text-slate-400">·</span>
                      <span
                        className={`text-xs font-bold truncate ${
                          isLight ? 'text-slate-800' : 'text-slate-100'
                        }`}
                      >
                        {widgetHeaderDateLabel}
                      </span>
                    </div>
                    {widgetPreview && (
                      <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                        {!settings.isLoggedIn
                          ? t('widget.preview.signed_out_sub')
                          : widgetPreview.isFallbackNextUp && widgetFallbackDateLabel
                          ? `${t('widget.preview.next_up')} · ${widgetFallbackDateLabel}`
                          : widgetPreview.rows.length > 0
                          ? [
                              widgetPreview.plannedCount > 0
                                ? `${widgetPreview.plannedCount}${widgetPreviewSnapshot?.labels?.plannedShort || t('widget.count.planned_short')}`
                                : null,
                              widgetPreview.completedCount > 0
                                ? `${widgetPreview.completedCount}✓`
                                : null,
                              widgetPreview.notesCount > 0
                                ? `${widgetPreview.notesCount}${widgetPreviewSnapshot?.labels?.noteShort || t('widget.count.note_short')}`
                                : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')
                          : t('widget.preview.rest_day_short')}
                      </div>
                    )}
                  </div>
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                      isLight
                        ? 'bg-slate-100 text-slate-500'
                        : 'bg-[#1e222d] text-slate-400'
                    }`}
                    aria-hidden="true"
                  >
                    <SettingsIcon className="w-3.5 h-3.5" />
                  </div>
                </div>

                {/* Widget Scrollable List Preview */}
                {!settings.isLoggedIn ? (
                  <div
                    className={`rounded-xl px-3 py-4 text-center text-xs ${
                      isLight
                        ? 'bg-slate-50 text-slate-500'
                        : 'bg-[#1e222d] text-slate-400'
                    }`}
                  >
                    {t('widget.preview.sign_in_prompt')}
                  </div>
                ) : widgetPreview && widgetPreview.rows.length > 0 ? (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                    {widgetPreview.rows.map((row) => (
                      <div
                        key={`${row.type}-${row.id}`}
                        className={`rounded-xl px-2.5 py-2 flex items-center gap-2.5 ${
                          isLight ? 'bg-slate-50/95' : 'bg-[#1e222d]'
                        }`}
                      >
                        <div
                          className="w-1 self-stretch rounded-full shrink-0 min-h-[28px]"
                          style={{ backgroundColor: row.accentColor }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-xs font-bold truncate ${
                                isLight ? 'text-slate-900' : 'text-slate-100'
                              }`}
                            >
                              {row.title}
                            </span>
                            <span
                              className={`text-[10px] font-mono font-semibold shrink-0 ${
                                row.type === 'completed'
                                  ? 'text-emerald-500'
                                  : row.type === 'note'
                                  ? 'text-amber-500'
                                  : 'text-sky-500'
                              }`}
                            >
                              {row.badge}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                            {row.subtitle}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div
                    className={`rounded-xl px-3 py-4 text-center text-xs ${
                      isLight
                        ? 'bg-slate-50 text-slate-500'
                        : 'bg-[#1e222d] text-slate-400'
                    }`}
                  >
                    {t('widget.preview.empty_today')}
                  </div>
                )}
              </div>
            </div>

            <p className={subTextClass}>{t('widget.preview.hint')}</p>
          </div>

          {/* 2. Widget Content Parameters */}
          <div className={cardClass}>
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-cyan-500" />
              <span className={labelClass}>{t('widget.settings.content_title')}</span>
            </div>

            {/* Display Mode: All Today / Planned Only / Completed Only */}
            <div className="space-y-2">
              <div className="text-sm font-semibold">
                {t('widget.settings.display_mode')}
              </div>
              <div
                className={`grid grid-cols-3 gap-1 p-1 rounded-xl border ${
                  isLight
                    ? 'bg-slate-100 border-slate-200'
                    : 'bg-[#0f1117] border-slate-800'
                }`}
              >
                {(
                  [
                    { id: 'all', label: t('widget.mode.all') },
                    { id: 'planned', label: t('widget.mode.planned') },
                    { id: 'completed', label: t('widget.mode.completed') },
                  ] as { id: WidgetDisplayMode; label: string }[]
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => {
                      onUpdateSettings({ widgetDisplayMode: mode.id });
                      flashSaved(t('widget.feedback.updated'));
                    }}
                    className={`py-2 px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      settings.widgetDisplayMode === mode.id
                        ? 'bg-cyan-600 text-white shadow-xs'
                        : isLight
                        ? 'text-slate-600 hover:text-slate-900'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
              <p className={subTextClass}>
                {settings.widgetDisplayMode === 'all'
                  ? t('widget.mode.all_desc')
                  : settings.widgetDisplayMode === 'planned'
                  ? t('widget.mode.planned_desc')
                  : t('widget.mode.completed_desc')}
              </p>
            </div>

            {/* Include Calendar Notes Toggle */}
            <div
              className={`pt-3 border-t flex items-center justify-between gap-3 ${
                isLight ? 'border-slate-100' : 'border-slate-800/80'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <StickyNote className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
                <div>
                  <div className="text-sm font-semibold">
                    {t('widget.settings.show_notes')}
                  </div>
                  <div className={subTextClass}>
                    {t('widget.settings.show_notes_desc')}
                  </div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.widgetShowNotes}
                onClick={() => {
                  onUpdateSettings({ widgetShowNotes: !settings.widgetShowNotes });
                  flashSaved(t('widget.feedback.updated'));
                }}
                className={`relative w-12 h-7 rounded-full transition-colors cursor-pointer shrink-0 ${
                  settings.widgetShowNotes
                    ? 'bg-cyan-600'
                    : isLight
                    ? 'bg-slate-300'
                    : 'bg-slate-700'
                }`}
              >
                <span
                  className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    settings.widgetShowNotes ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Rest-Day "Next Up" Fallback Toggle */}
            <div
              className={`pt-3 border-t flex items-center justify-between gap-3 ${
                isLight ? 'border-slate-100' : 'border-slate-800/80'
              } ${settings.widgetDisplayMode === 'completed' ? 'opacity-50' : ''}`}
            >
              <div className="min-w-0">
                <div className="text-sm font-semibold">
                  {t('widget.settings.next_upcoming')}
                </div>
                <div className={subTextClass}>
                  {t('widget.settings.next_upcoming_desc')}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                disabled={settings.widgetDisplayMode === 'completed'}
                aria-checked={settings.widgetShowNextUpcoming}
                onClick={() => {
                  onUpdateSettings({
                    widgetShowNextUpcoming: !settings.widgetShowNextUpcoming,
                  });
                  flashSaved(t('widget.feedback.updated'));
                }}
                className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
                  settings.widgetDisplayMode === 'completed'
                    ? 'cursor-not-allowed'
                    : 'cursor-pointer'
                } ${
                  settings.widgetShowNextUpcoming &&
                  settings.widgetDisplayMode !== 'completed'
                    ? 'bg-cyan-600'
                    : isLight
                    ? 'bg-slate-300'
                    : 'bg-slate-700'
                }`}
              >
                <span
                  className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    settings.widgetShowNextUpcoming &&
                    settings.widgetDisplayMode !== 'completed'
                      ? 'translate-x-5'
                      : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* 3. Add Widget to Home Screen Action */}
          <div className={cardClass}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Plus className="w-4 h-4 text-emerald-500" />
                <span className={labelClass}>{t('widget.pin.title')}</span>
              </div>
              {isNativeWidgetPinSupported() && (
                <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  Android Ready
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                const res = requestPinAndroidWidget();
                if (res === 'requested') {
                  setWidgetPinHint('requested');
                  flashSaved(t('widget.pin.requested_toast'));
                } else {
                  setWidgetPinHint('manual');
                }
              }}
              className="w-full py-3 px-4 rounded-xl bg-cyan-600 hover:bg-cyan-500 active:scale-[0.99] text-white text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>{t('widget.pin.button')}</span>
            </button>

            {widgetPinHint === 'requested' && (
              <div className="rounded-xl p-3 bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-400">
                {t('widget.pin.requested_hint')}
              </div>
            )}

            {widgetPinHint === 'manual' && (
              <div
                className={`rounded-xl p-3 border text-xs leading-relaxed ${
                  isLight
                    ? 'bg-slate-50 border-slate-200 text-slate-600'
                    : 'bg-[#10131b] border-slate-800 text-slate-300'
                }`}
              >
                {t('widget.pin.manual_hint')}
              </div>
            )}

            <p className={subTextClass}>{t('widget.freshness_note')}</p>
          </div>
        </div>
      )}

      {/* SUB-MENU 6: TERMS AND CONDITIONS */}
      {effectiveSubMenu === 'terms' && (
        <div className={cardClass}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-cyan-500" />
              <span className={labelClass}>{t('settings.menu.terms')}</span>
            </div>
            <a
              href={TERMS_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-semibold text-cyan-400 hover:underline flex items-center gap-1"
            >
              <span>GitHub</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className={`space-y-3 text-xs leading-relaxed ${subTextClass}`}>
            <div
              className={`p-3 rounded-xl border ${
                isLight
                  ? 'bg-slate-50 border-slate-200'
                  : 'bg-[#10131b] border-slate-800'
              }`}
            >
              <div className={`font-bold mb-1 ${isLight ? 'text-slate-900' : 'text-slate-200'}`}>
                1. {t('settings.terms.as_is_title')}
              </div>
              <p>{t('settings.terms.as_is_body')}</p>
            </div>

            <div
              className={`p-3 rounded-xl border ${
                isLight
                  ? 'bg-slate-50 border-slate-200'
                  : 'bg-[#10131b] border-slate-800'
              }`}
            >
              <div className={`font-bold mb-1 ${isLight ? 'text-slate-900' : 'text-slate-200'}`}>
                2. {t('settings.terms.data_loss_title')}
              </div>
              <p>{t('settings.terms.data_loss_body')}</p>
            </div>

            <div
              className={`p-3 rounded-xl border ${
                isLight
                  ? 'bg-slate-50 border-slate-200'
                  : 'bg-[#10131b] border-slate-800'
              }`}
            >
              <div className={`font-bold mb-1 ${isLight ? 'text-slate-900' : 'text-slate-200'}`}>
                3. {t('settings.terms.liability_title')}
              </div>
              <p>{t('settings.terms.liability_body')}</p>
            </div>

            <div
              className={`p-3 rounded-xl border ${
                isLight
                  ? 'bg-slate-50 border-slate-200'
                  : 'bg-[#10131b] border-slate-800'
              }`}
            >
              <div className={`font-bold mb-1 ${isLight ? 'text-slate-900' : 'text-slate-200'}`}>
                4. {t('settings.terms.health_title')}
              </div>
              <p>{t('settings.terms.health_body')}</p>
            </div>
          </div>
        </div>
      )}

      {/* SUB-MENU 7: ABOUT, HELP & FAQ */}
      {effectiveSubMenu === 'about' && (
        <div className="space-y-4">
          {/* Quick Actions: Rate App & Share App */}
          <div className={cardClass}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Star className="w-4 h-4 text-amber-400" />
                <span className={labelClass}>Rate &amp; Share</span>
              </div>
              <span className="text-[11px] font-mono text-slate-400">
                Google Play
              </span>
            </div>

            <p className={subTextClass}>
              Enjoying Intervals Companion? Leaving a quick rating on Google Play or sharing the app with training partners helps support ongoing development.
            </p>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleRateApp}
                className={`p-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-bold transition-colors cursor-pointer ${
                  isLight
                    ? 'bg-amber-50 hover:bg-amber-100/80 border-amber-200 text-amber-800'
                    : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/30 text-amber-300'
                }`}
              >
                <Star className="w-4 h-4 text-amber-400 fill-amber-400 shrink-0" />
                <span>Rate App</span>
              </button>

              <button
                type="button"
                onClick={handleShareApp}
                className={`p-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-bold transition-colors cursor-pointer ${
                  isLight
                    ? 'bg-cyan-50 hover:bg-cyan-100/80 border-cyan-200 text-cyan-800'
                    : 'bg-cyan-500/15 hover:bg-cyan-500/25 border-cyan-500/30 text-cyan-300'
                }`}
              >
                <Share2 className="w-4 h-4 shrink-0" />
                <span>Share App</span>
              </button>
            </div>
          </div>

          {/* Expandable Help / FAQ Section */}
          <div className={cardClass}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-cyan-500" />
                <span className={labelClass}>Help &amp; Frequently Asked Questions</span>
              </div>
              <span className="text-[11px] font-mono text-slate-400">
                {FAQ_ITEMS.length} topics
              </span>
            </div>

            <div className="space-y-2">
              {FAQ_ITEMS.map((item) => {
                const isOpen = openFaqId === item.id;
                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border overflow-hidden transition-colors ${
                      isLight
                        ? 'bg-slate-50/80 border-slate-200'
                        : 'bg-[#10131b] border-slate-800'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                      className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left cursor-pointer"
                    >
                      <span
                        className={`text-xs font-bold leading-snug ${
                          isLight ? 'text-slate-900' : 'text-slate-100'
                        }`}
                      >
                        {item.question}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 shrink-0 text-slate-400 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-cyan-400' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div
                        className={`px-3.5 pb-3 pt-1 text-xs leading-relaxed border-t ${
                          isLight
                            ? 'border-slate-200/80 text-slate-600'
                            : 'border-slate-800/80 text-slate-300'
                        }`}
                      >
                        {item.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* App Info & Support Contact Card */}
          <div className={cardClass}>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span className={labelClass}>Application Details &amp; Support</span>
            </div>

            <div
              className={`p-3 rounded-xl border space-y-2 text-xs font-mono ${
                isLight
                  ? 'bg-slate-50 border-slate-200 text-slate-700'
                  : 'bg-[#10131b] border-slate-800 text-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={subTextClass}>App Version</span>
                <span className="font-bold">{APP_BUILD_VERSION}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className={subTextClass}>Package ID</span>
                <span>{PLAY_STORE_PACKAGE_ID}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className={subTextClass}>OAuth Client</span>
                <span>Intervals.icu OAuth 2.0 (PKCE S256)</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <a
                href={`mailto:${SUPPORT_EMAIL}?subject=Intervals%20Companion%20Feedback`}
                className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-xs font-semibold transition-colors ${
                  isLight
                    ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
                    : 'bg-[#10131b] hover:bg-slate-800/70 border-slate-800 text-slate-200'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Mail className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span className="truncate">{SUPPORT_EMAIL}</span>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </a>

              <a
                href={GITHUB_REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-xs font-semibold transition-colors ${
                  isLight
                    ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
                    : 'bg-[#10131b] hover:bg-slate-800/70 border-slate-800 text-slate-200'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Globe className="w-4 h-4 text-indigo-400 shrink-0" />
                  <span className="truncate">GitHub Repository</span>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </a>
            </div>
          </div>
        </div>
      )}

      </div>
      </div>

      {/* BOTTOM FOOTER: Build Version (Only on Portrait main Settings menu) */}
      {activeSubMenu === null && !isTabletLandscape && (
        <div className="pt-4 flex flex-col items-center justify-center text-center">
          <div className="text-[11px] font-mono text-slate-500">
            Intervals Companion · {APP_BUILD_VERSION}
          </div>
        </div>
      )}

      {/* Logout Confirmation AlertDialog */}
      {showLogoutConfirm && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="logout-dialog-title"
          aria-describedby="logout-dialog-desc"
          onClick={() => setShowLogoutConfirm(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-sm rounded-2xl border p-5 shadow-2xl space-y-4 ${
              isLight
                ? 'bg-white border-slate-200 text-slate-900'
                : 'bg-[#161923] border-slate-700/90 text-slate-100'
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0">
                <LogOut className="w-5 h-5" />
              </div>
              <div className="space-y-1 min-w-0">
                <h2
                  id="logout-dialog-title"
                  className="text-sm sm:text-base font-extrabold tracking-tight"
                >
                  Log out of Intervals.icu?
                </h2>
                <p
                  id="logout-dialog-desc"
                  className={`text-xs leading-relaxed ${
                    isLight ? 'text-slate-600' : 'text-slate-400'
                  }`}
                >
                  This will disconnect{' '}
                  <span className={`font-semibold ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                    {settings.athleteName || 'your account'}
                  </span>{' '}
                  from this device. You can sign back in with Intervals.icu OAuth at any time.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowLogoutConfirm(false)}
                className={`min-h-[40px] px-4 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                  isLight
                    ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                    : 'bg-slate-800/80 hover:bg-slate-800 border-slate-700 text-slate-200'
                }`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmLogout}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-md transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{t('settings.account.logout')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
