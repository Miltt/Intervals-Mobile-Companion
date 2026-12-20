import { CalendarNote, CompletedActivity, PlannedWorkout, WeekSummary } from '../types/intervals';
import { AppSettings, ThemeMode, UnitSystem, WidgetDisplayMode } from '../types/settings';
import { normalizeNoteColor } from './formatters';

export interface WidgetRowItem {
  id: string;
  type: 'planned' | 'completed' | 'note';
  date: string; // YYYY-MM-DD
  title: string;
  subtitle: string;
  accentColor: string; // #RRGGBB
  badge: string; // e.g. "Planned", "Done", "Note", "Week"
}

export interface WidgetWeekNoteItem extends WidgetRowItem {
  endDate: string; // YYYY-MM-DD inclusive
}

export interface WidgetSnapshotLabels {
  today: string;
  signedOut: string;
  signInPrompt: string;
  nextUp: string;
  restDayShort: string;
  emptyToday: string;
  workoutFallback: string;
  plannedShort: string;
  noteShort: string;
}

export type WidgetTranslator = (key: string, params?: Record<string, string | number>) => string;

export interface WidgetSnapshotPayload {
  version: number;
  updatedAt: string;
  language: string;
  labels: WidgetSnapshotLabels;
  themeMode: ThemeMode;
  displayMode: WidgetDisplayMode;
  showNotes: boolean;
  showNextUpcoming: boolean;
  isLoggedIn: boolean;
  days: Record<string, WidgetRowItem[]>;
  weekNotes: WidgetWeekNoteItem[];
}

export interface ResolvedWidgetPreview {
  rows: WidgetRowItem[];
  plannedCount: number;
  completedCount: number;
  notesCount: number;
  isFallbackNextUp: boolean;
  fallbackDateIso: string | null;
}

export interface PendingWidgetAction {
  action: 'today' | 'settings' | 'open';
  type?: 'planned' | 'completed' | 'note';
  id?: string;
}

interface NativeWidgetBridge {
  updateSnapshot?: (jsonPayload: string) => void;
  clearSnapshot?: () => void;
  requestPinWidget?: () => boolean;
  isPinSupported?: () => boolean;
  consumePendingAction?: () => string;
}

function getNativeWidgetBridge(): NativeWidgetBridge | null {
  if (typeof window === 'undefined') return null;
  const w = window as Window & { AndroidWidget?: NativeWidgetBridge };
  return w.AndroidWidget || null;
}

export function parseWidgetActionPayload(raw: unknown): PendingWidgetAction | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const action = String(obj.action || '').toLowerCase();
  if (action !== 'today' && action !== 'settings' && action !== 'open') return null;
  const rawType = typeof obj.type === 'string' ? obj.type.toLowerCase() : undefined;
  const validType =
    rawType === 'planned' || rawType === 'completed' || rawType === 'note'
      ? rawType
      : undefined;
  const validId = typeof obj.id === 'string' && obj.id.trim().length > 0 ? obj.id.trim() : undefined;
  return {
    action,
    ...(validType ? { type: validType } : {}),
    ...(validId ? { id: validId } : {}),
  };
}

/**
 * Reads and clears any pending Android Home Screen Widget tap intent queued during cold start.
 */
export function consumePendingWidgetAction(): PendingWidgetAction | null {
  const bridge = getNativeWidgetBridge();
  if (!bridge?.consumePendingAction) return null;
  try {
    const rawJson = bridge.consumePendingAction();
    if (!rawJson) return null;
    const parsed = JSON.parse(rawJson);
    return parseWidgetActionPayload(parsed);
  } catch {
    return null;
  }
}

function formatDistanceMetricOrImperial(km: number | undefined, units: UnitSystem): string {
  if (!km || km <= 0) return '';
  if (units === 'imperial') {
    return `${(km * 0.621371).toFixed(1)} mi`;
  }
  return `${km} km`;
}

function buildPlannedRow(
  w: PlannedWorkout,
  units: UnitSystem,
  tr: (key: string, fallback: string, params?: Record<string, string | number>) => string
): WidgetRowItem {
  const parts: string[] = [];
  if (w.durationLabel && w.durationLabel !== '—') parts.push(w.durationLabel);
  const dist = formatDistanceMetricOrImperial(w.distanceKm, units);
  if (dist) parts.push(dist);
  if (w.load && w.load > 0) parts.push(tr('card.load', `Load ${w.load}`, { load: w.load }));
  if (w.intensityPct && w.intensityPct > 0) parts.push(`${w.intensityPct}%`);

  const accentColor =
    w.sport === 'Swim'
      ? '#0ea5e9'
      : w.sport === 'Strength'
      ? '#a855f7'
      : w.sport === 'Mobility' || w.sport === 'Pilates' || w.sport === 'Yoga'
      ? '#14b8a6'
      : '#38bdf8';

  return {
    id: w.id,
    type: 'planned',
    date: w.date,
    title: w.name,
    subtitle: parts.join(' · ') || w.sport,
    accentColor,
    badge: tr('widget.badge.planned', 'Planned'),
  };
}

function buildCompletedRow(
  a: CompletedActivity,
  units: UnitSystem,
  tr: (key: string, fallback: string, params?: Record<string, string | number>) => string
): WidgetRowItem {
  const parts: string[] = [];
  if (a.movingTimeLabel && a.movingTimeLabel !== '—') parts.push(a.movingTimeLabel);
  const dist = formatDistanceMetricOrImperial(a.distanceKm, units);
  if (dist) parts.push(dist);
  if (a.avgHr && a.avgHr > 0) parts.push(`${a.avgHr} bpm`);
  if (a.load && a.load > 0) parts.push(tr('card.load', `Load ${a.load}`, { load: a.load }));

  return {
    id: a.id,
    type: 'completed',
    date: a.date,
    title: a.name,
    subtitle: parts.join(' · ') || a.sport,
    accentColor: '#10b981',
    badge: tr('widget.badge.done', 'Done ✓'),
  };
}

function buildNoteRow(
  n: CalendarNote,
  isWeekNote: boolean,
  tr: (key: string, fallback: string, params?: Record<string, string | number>) => string
): WidgetRowItem {
  const firstLine = (n.description || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean);
  const subtitle =
    firstLine ||
    (n.availability === 'unavailable'
      ? tr('widget.note.unavailable', 'Unavailable')
      : n.availability === 'limited'
      ? tr('widget.note.limited', 'Limited availability')
      : isWeekNote
      ? tr('widget.note.week', 'Week Note')
      : tr('widget.note.calendar', 'Calendar Note'));

  return {
    id: n.id,
    type: 'note',
    date: n.date,
    title: n.name,
    subtitle: subtitle.length > 90 ? `${subtitle.slice(0, 87)}...` : subtitle,
    accentColor: normalizeNoteColor(n.color),
    badge: isWeekNote ? tr('widget.badge.week', 'Week') : tr('widget.badge.note', 'Note'),
  };
}

/**
 * Builds a complete widget snapshot from whatever data the app has currently collected.
 */
export function buildWidgetSnapshot(
  weeks: WeekSummary[],
  settings: AppSettings,
  t?: WidgetTranslator
): WidgetSnapshotPayload {
  const tr = (key: string, fallback: string, params?: Record<string, string | number>): string => {
    if (!t) return fallback;
    const translated = t(key, params);
    return translated && translated !== key ? translated : fallback;
  };
  const days: Record<string, WidgetRowItem[]> = {};
  const weekNotesMap = new Map<string, WidgetWeekNoteItem>();
  const units = settings.units || 'metric';

  for (const week of weeks) {
    for (const wn of week.weekNotes || []) {
      if (!weekNotesMap.has(wn.id)) {
        weekNotesMap.set(wn.id, {
          ...buildNoteRow(wn, true, tr),
          endDate: wn.endDate || wn.date,
        });
      }
    }

    for (const day of week.days || []) {
      const existing = days[day.date] || [];
      const seenKeys = new Set(existing.map((r) => `${r.type}:${r.id}`));

      for (const w of day.scheduledWorkouts || []) {
        const key = `planned:${w.id}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          existing.push(buildPlannedRow(w, units, tr));
        }
      }

      for (const a of day.completedActivities || []) {
        const key = `completed:${a.id}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          existing.push(buildCompletedRow(a, units, tr));
        }
      }

      for (const n of day.notes || []) {
        const key = `note:${n.id}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          existing.push(buildNoteRow(n, false, tr));
        }
      }

      if (existing.length > 0) {
        days[day.date] = existing;
      }
    }
  }

  return {
    version: 2,
    updatedAt: new Date().toISOString(),
    language: settings.language || 'en',
    labels: {
      today: tr('calendar.today', 'Today'),
      signedOut: tr('widget.preview.signed_out_sub', 'Not signed in'),
      signInPrompt: tr('widget.preview.sign_in_prompt', 'Open Intervals Companion to sign in'),
      nextUp: tr('widget.preview.next_up', 'Next up'),
      restDayShort: tr('widget.preview.rest_day_short', 'Rest day'),
      emptyToday: tr('widget.preview.empty_today', 'Rest day — no workouts scheduled'),
      workoutFallback: tr('widget.label.workout', 'Workout'),
      plannedShort: tr('widget.count.planned_short', 'P'),
      noteShort: tr('widget.count.note_short', 'N'),
    },
    themeMode: settings.themeMode || 'system',
    displayMode: settings.widgetDisplayMode || 'all',
    showNotes: settings.widgetShowNotes ?? true,
    showNextUpcoming: settings.widgetShowNextUpcoming ?? true,
    isLoggedIn: Boolean(settings.isLoggedIn),
    days,
    weekNotes: Array.from(weekNotesMap.values()),
  };
}

/**
 * Resolves the exact rows to render on a given local date (used by the Settings live preview,
 * mirroring the native Android TodayWidgetProvider logic).
 */
export function resolveWidgetPreviewForDate(
  snapshot: WidgetSnapshotPayload,
  todayIso: string
): ResolvedWidgetPreview {
  const rawDayItems = snapshot.days[todayIso] || [];
  const allowPlanned =
    snapshot.displayMode === 'all' || snapshot.displayMode === 'planned';
  const allowCompleted =
    snapshot.displayMode === 'all' || snapshot.displayMode === 'completed';

  const rows: WidgetRowItem[] = [];
  const seenNoteIds = new Set<string>();
  let plannedCount = 0;
  let completedCount = 0;
  let notesCount = 0;

  if (snapshot.showNotes) {
    for (const wn of snapshot.weekNotes) {
      if (wn.date <= todayIso && wn.endDate >= todayIso && !seenNoteIds.has(wn.id)) {
        seenNoteIds.add(wn.id);
        rows.push(wn);
        notesCount++;
      }
    }
  }

  for (const item of rawDayItems) {
    if (item.type === 'planned' && allowPlanned) {
      rows.push(item);
      plannedCount++;
    } else if (item.type === 'completed' && allowCompleted) {
      rows.push(item);
      completedCount++;
    } else if (item.type === 'note' && snapshot.showNotes && !seenNoteIds.has(item.id)) {
      seenNoteIds.add(item.id);
      rows.push(item);
      notesCount++;
    }
  }

  if (rows.length > 0) {
    return {
      rows,
      plannedCount,
      completedCount,
      notesCount,
      isFallbackNextUp: false,
      fallbackDateIso: null,
    };
  }

  // Optional Rest-Day Fallback: show next upcoming planned workout (or note) if today is empty
  if (snapshot.showNextUpcoming && snapshot.displayMode !== 'completed') {
    const futureDates = Object.keys(snapshot.days)
      .filter((d) => d > todayIso)
      .sort();

    for (const futureDate of futureDates) {
      const candidates = (snapshot.days[futureDate] || []).filter(
        (item) =>
          item.type === 'planned' || (snapshot.showNotes && item.type === 'note')
      );
      if (candidates.length > 0) {
        return {
          rows: candidates.slice(0, 3),
          plannedCount: 0,
          completedCount: 0,
          notesCount: 0,
          isFallbackNextUp: true,
          fallbackDateIso: futureDate,
        };
      }
    }
  }

  return {
    rows: [],
    plannedCount: 0,
    completedCount: 0,
    notesCount: 0,
    isFallbackNextUp: false,
    fallbackDateIso: null,
  };
}

/**
 * Sends the latest collected snapshot to the native Android Today Widget (no-op in web browser).
 */
export function syncNativeWidgetSnapshot(snapshot: WidgetSnapshotPayload): void {
  const bridge = getNativeWidgetBridge();
  if (!bridge?.updateSnapshot) return;
  try {
    bridge.updateSnapshot(JSON.stringify(snapshot));
  } catch {
    // ignore native bridge failures
  }
}

/**
 * Immediately wipes the native Android Home Screen Widget snapshot on Log Out or OAuth revocation.
 */
export function clearNativeWidgetSnapshot(): void {
  const bridge = getNativeWidgetBridge();
  if (!bridge?.clearSnapshot) return;
  try {
    bridge.clearSnapshot();
  } catch {
    // ignore
  }
}

/**
 * Requests Android 8+ launcher to pin the Today Widget directly to the user's home screen.
 */
export function requestPinAndroidWidget(): 'requested' | 'unsupported' {
  const bridge = getNativeWidgetBridge();
  if (!bridge?.requestPinWidget) return 'unsupported';
  try {
    const ok = bridge.requestPinWidget();
    return ok ? 'requested' : 'unsupported';
  } catch {
    return 'unsupported';
  }
}

export function isNativeWidgetPinSupported(): boolean {
  const bridge = getNativeWidgetBridge();
  if (!bridge?.isPinSupported) return false;
  try {
    return Boolean(bridge.isPinSupported());
  } catch {
    return false;
  }
}
