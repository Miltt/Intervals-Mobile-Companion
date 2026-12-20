import {
  ActivityIntervalSplit,
  ActivityStreamPoint,
  CalendarDay,
  CalendarNote,
  CalendarNoteAttachment,
  CompletedActivity,
  NoteAvailability,
  PlannedWorkout,
  SportType,
  TrainingZone,
  WeekSummary,
  WorkoutInstructionGroup,
  WorkoutStepBlock,
  ZoneAllocation,
} from '../types/intervals';

type WorkoutInstructionItem = WorkoutInstructionGroup['items'][number];

export interface LiveIntervalsPayload {
  athlete?: Record<string, unknown> | null;
  events?: Array<Record<string, unknown>>;
  activities?: Array<Record<string, unknown>>;
  wellness?: Array<Record<string, unknown>>;
}

export function classifyHrToZone(
  hr: number,
  hrZonesBpm?: number[],
  lthrBpm?: number
): TrainingZone {
  if (!hr || hr <= 0) return 'Z1';
  if (Array.isArray(hrZonesBpm) && hrZonesBpm.length >= 5) {
    const zones: TrainingZone[] = ['Z1', 'Z2', 'Z3', 'Z4', 'Z5', 'Z6', 'Z7'];
    for (let i = 0; i < hrZonesBpm.length && i < zones.length; i++) {
      if (hr <= hrZonesBpm[i]) return zones[i];
    }
    return zones[Math.min(hrZonesBpm.length - 1, zones.length - 1)];
  }
  if (!lthrBpm || lthrBpm <= 100) return 'Z1';
  const pct = (hr / lthrBpm) * 100;
  if (pct > 105) return 'Z7';
  if (pct >= 103) return 'Z6';
  if (pct >= 100) return 'Z5';
  if (pct >= 93) return 'Z4';
  if (pct >= 83) return 'Z3';
  if (pct >= 76) return 'Z2';
  return 'Z1';
}

export function parseIntervalsSplits(
  rawIntervals: unknown,
  hrZonesBpm?: number[],
  lthrBpm?: number
): ActivityIntervalSplit[] {
  if (!Array.isArray(rawIntervals) || rawIntervals.length === 0) return [];
  const splits: ActivityIntervalSplit[] = [];
  rawIntervals.forEach((raw, idx) => {
    if (!raw || typeof raw !== 'object') return;
    const item = raw as Record<string, unknown>;
    const durSec = Number(item.moving_time || item.elapsed_time || item.duration || 0);
    if (durSec <= 0) return;

    const rawType = String(item.type || '').toUpperCase();
    const isWork = rawType === 'WORK' || rawType === 'ACTIVE' || (!rawType && Number(item.intensity || 0) >= 78);
    const distMeters = Number(item.distance || 0);
    const distKm = distMeters > 0 ? Number((distMeters / 1000).toFixed(2)) : 0;
    const speedMs = Number(item.average_speed || 0);
    const paceSec =
      speedMs > 0
        ? Math.round(1000 / speedMs)
        : distKm > 0
        ? Math.round(durSec / distKm)
        : 0;
    const avgHr = Math.round(Number(item.average_heartrate || 0));
    const maxHr = Math.round(Number(item.max_heartrate || avgHr || 0));
    const avgPower = Math.round(Number(item.average_watts || item.weighted_average_watts || 0));
    const avgCad = Math.round(Number(item.average_cadence || 0));
    const intensityPct = Math.round(Number(item.intensity || 0));
    const label = String(item.label || item.name || `${isWork ? 'Work' : 'Recovery'} #${idx + 1}`);

    splits.push({
      id: String(item.id || `int-${idx}`),
      name: label,
      type: isWork ? 'WORK' : 'RECOVERY',
      elapsedTimeLabel: formatSecondsToClock(durSec),
      durationSec: durSec,
      distanceKm: distKm,
      paceFormatted: paceSec > 0 ? formatPaceSecPerKm(paceSec) : '—',
      avgCadence: avgCad,
      avgHr,
      maxHr,
      avgPower,
      avgGradientPct: Number(Number(item.average_gradient || 0).toFixed(1)),
      intensityPct,
      zone: classifyHrToZone(avgHr, hrZonesBpm, lthrBpm),
    });
  });
  return splits;
}

export function formatSecondsToClock(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export function formatDurationCompact(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.round((s % 3600) / 60);
  if (hrs > 0 && mins > 0) return `${hrs}h${mins}m`;
  if (hrs > 0) return `${hrs}h`;
  return `${mins}m`;
}

export function formatPaceSecPerKm(secPerKm: number): string {
  if (!secPerKm || secPerKm <= 0) return '—';
  const total = Math.round(secPerKm);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}/km`;
}

export function formatPaceShort(secPerKm: number): string {
  if (!secPerKm || secPerKm <= 0) return '—';
  const total = Math.round(secPerKm);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatPaceShortForUnits(
  secPerKm: number,
  units: 'metric' | 'imperial' = 'metric'
): string {
  if (!secPerKm || secPerKm <= 0) return '—';
  const adjusted = units === 'imperial' ? secPerKm * 1.60934 : secPerKm;
  return formatPaceShort(adjusted);
}

export function formatPaceRangeForUnits(
  fastSecPerKm?: number,
  slowSecPerKm?: number,
  units: 'metric' | 'imperial' = 'metric'
): string {
  if (!fastSecPerKm || fastSecPerKm <= 0) return '';
  const unitFactor = units === 'imperial' ? 1.60934 : 1;
  const suffix = units === 'imperial' ? '/mi' : '/km';
  const rawFast = Math.round(fastSecPerKm * unitFactor);
  const rawSlow = Math.round((slowSecPerKm && slowSecPerKm > 0 ? slowSecPerKm : fastSecPerKm) * unitFactor);
  const fast = Math.min(rawFast, rawSlow);
  const slow = Math.max(rawFast, rawSlow);
  if (Math.abs(slow - fast) <= 1) {
    return `${formatPaceShort(fast)}${suffix}`;
  }
  return `${formatPaceShort(fast)}–${formatPaceShort(slow)}${suffix}`;
}

export function formatRelativeSyncTime(
  isoString: string,
  intervalHours = 24
): {
  lastSyncLabel: string;
  nextSyncLabel: string;
  isStale12h: boolean;
} {
  if (!isoString) {
    return {
      lastSyncLabel: 'Never',
      nextSyncLabel: 'Due now',
      isStale12h: true,
    };
  }
  const syncedMs = new Date(isoString).getTime();
  const nowMs = Date.now();
  const diffMin = Math.max(0, Math.floor((nowMs - syncedMs) / 60000));
  const targetIntervalMin = Math.max(1, intervalHours) * 60;

  let lastSyncLabel = 'Just now';
  if (diffMin >= 60) {
    const h = Math.floor(diffMin / 60);
    const m = diffMin % 60;
    lastSyncLabel = m > 0 ? `${h}h ${m}m ago` : `${h}h ago`;
  } else if (diffMin >= 1) {
    lastSyncLabel = `${diffMin}m ago`;
  }

  const remainingMin = Math.max(0, targetIntervalMin - diffMin);
  const remH = Math.floor(remainingMin / 60);
  const remM = remainingMin % 60;
  const nextSyncLabel =
    intervalHours === 0
      ? 'Manual'
      : remainingMin === 0
      ? 'Due now'
      : remH > 0
      ? `in ${remH}h ${remM}m`
      : `in ${remM}m`;

  return {
    lastSyncLabel,
    nextSyncLabel,
    isStale12h: diffMin >= targetIntervalMin,
  };
}

export function toLocalIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getMondayOfWeek(baseDate: Date, weekOffset = 0): Date {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), 12, 0, 0);
  const dayOfWeek = d.getDay(); // 0 = Sun, 1 = Mon, ...
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  d.setDate(d.getDate() + diffToMonday + weekOffset * 7);
  return d;
}

export function getIsoWeekNumber(date: Date): number {
  const target = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  return Math.ceil(((target.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export function normalizeSport(rawType?: string): SportType | null {
  if (!rawType) return null;
  const trimmed = rawType.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (lower.includes('run') || lower.includes('trailrun') || lower.includes('virtualrun') || lower === 'treadmill') return 'Run';
  if (lower.includes('swim')) return 'Swim';
  if (
    lower.includes('ride') ||
    lower.includes('cycling') ||
    lower.includes('bike') ||
    lower.includes('velomobile') ||
    lower.includes('handcycle')
  ) {
    return 'Ride';
  }
  if (lower.includes('walk')) return 'Walk';
  if (lower.includes('hike') || lower.includes('trek')) return 'Hike';
  if (
    lower.includes('row') ||
    lower.includes('kayak') ||
    lower.includes('canoe') ||
    lower.includes('paddl') ||
    lower === 'sup'
  ) {
    return 'Rowing';
  }
  if (lower.includes('ski') || lower.includes('snowboard') || lower.includes('snowshoe')) {
    return 'NordicSki';
  }
  if (lower.includes('pilates')) return 'Pilates';
  if (lower.includes('yoga')) return 'Yoga';
  if (lower.includes('weight') || lower.includes('strength') || lower.includes('crossfit') || lower.includes('gym')) {
    return 'Strength';
  }
  if (lower.includes('mobility') || lower.includes('stretch')) return 'Mobility';
  if (
    lower.includes('hiit') ||
    lower.includes('elliptical') ||
    lower.includes('stair') ||
    lower.includes('cardio') ||
    lower === 'workout'
  ) {
    return 'HIIT';
  }
  // Preserve any other sport returned by Intervals.icu (e.g., Skating, Climbing, Tennis, Soccer, Golf)
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function zoneColor(zone: TrainingZone): string {
  switch (zone) {
    case 'Z1':
      return '#0d9488';
    case 'Z2':
      return '#16a34a';
    case 'Z3':
      return '#eab308';
    case 'Z4':
      return '#ea580c';
    case 'Z5':
      return '#ef4444';
    default:
      return '#0d9488';
  }
}

function inferZoneFromPct(pct: number, customPaceZones?: number[]): TrainingZone {
  if (Array.isArray(customPaceZones) && customPaceZones.length >= 4) {
    const zones: TrainingZone[] = ['Z1', 'Z2', 'Z3', 'Z4', 'Z5', 'Z6', 'Z7'];
    for (let i = 0; i < customPaceZones.length && i < zones.length; i++) {
      const bound = Number(customPaceZones[i]);
      if (Number.isFinite(bound) && bound > 0 && pct <= bound) {
        return zones[i];
      }
    }
    return zones[Math.min(customPaceZones.length - 1, zones.length - 1)];
  }
  if (pct >= 103) return 'Z5';
  if (pct >= 94) return 'Z4';
  if (pct >= 86) return 'Z3';
  if (pct >= 76) return 'Z2';
  return 'Z1';
}

function parseWorkoutDocZoneTimes(rawZoneTimes: unknown): ZoneAllocation[] {
  if (!Array.isArray(rawZoneTimes) || rawZoneTimes.length === 0) return [];
  const zoneOrder: TrainingZone[] = ['Z1', 'Z2', 'Z3', 'Z4', 'Z5', 'Z6', 'Z7'];
  const entries: Array<{ zone: TrainingZone; secs: number }> = [];

  for (let i = 0; i < rawZoneTimes.length && i < zoneOrder.length; i++) {
    const raw = rawZoneTimes[i];
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      entries.push({ zone: zoneOrder[i], secs: Math.max(0, Math.round(raw)) });
    } else if (raw && typeof raw === 'object') {
      const obj = raw as Record<string, unknown>;
      const rawId = String(obj.id || obj.zone || '').toUpperCase();
      const matchedZone = zoneOrder.includes(rawId as TrainingZone)
        ? (rawId as TrainingZone)
        : zoneOrder[i];
      const secs = Math.max(0, Math.round(Number(obj.secs ?? obj.time ?? obj.value ?? 0)));
      entries.push({ zone: matchedZone, secs });
    }
  }

  const totalSec = entries.reduce((acc, e) => acc + e.secs, 0);
  if (totalSec <= 0) return [];

  return entries
    .filter((e, idx) => idx < 5 || e.secs > 0)
    .map((e) => ({
      zone: e.zone,
      durationSec: e.secs,
      durationLabel: formatDurationCompact(e.secs),
      percentage: Math.round((e.secs / totalSec) * 100),
      color: zoneColor(e.zone),
    }));
}

function extractPaceZoneBounds(rawPaceZones: unknown): number[] | undefined {
  if (!Array.isArray(rawPaceZones) || rawPaceZones.length < 4) return undefined;
  const nums = rawPaceZones
    .map((v) => Number(v))
    .filter((v) => Number.isFinite(v) && v > 0);
  return nums.length >= 4 ? nums : undefined;
}

export function extractIntervalsThresholdPaceSecPerKm(
  payload: LiveIntervalsPayload
): number | undefined {
  const sportSettings = payload.athlete?.sportSettings;
  if (Array.isArray(sportSettings)) {
    for (const s of sportSettings) {
      const setting = s as Record<string, unknown>;
      const types = Array.isArray(setting.types) ? setting.types.map(String) : [];
      const tpMs = Number(setting.threshold_pace || 0);
      if (types.some((t) => t.toLowerCase().includes('run')) && tpMs > 0) {
        return Math.round(1000 / tpMs);
      }
    }
  }

  if (Array.isArray(payload.events)) {
    for (const ev of payload.events) {
      if (normalizeSport(String(ev.type || '')) !== 'Run') continue;
      const doc = ev.workout_doc as Record<string, unknown> | undefined;
      const tpMs = Number(doc?.threshold_pace || ev.threshold_pace || 0);
      if (tpMs > 0) {
        return Math.round(1000 / tpMs);
      }
    }
  }

  if (Array.isArray(payload.activities)) {
    for (const act of payload.activities) {
      if (normalizeSport(String(act.type || '')) !== 'Run') continue;
      const tpMs = Number(act.icu_threshold_pace || 0);
      if (tpMs > 0) {
        return Math.round(1000 / tpMs);
      }
    }
  }

  return undefined;
}

function parseWorkoutDocSteps(
  rawSteps: unknown[],
  thresholdSecPerKm: number | undefined,
  defaultIntensityPct: number,
  customPaceZones?: number[],
  resolvedZoneTimes?: unknown
): {
  steps: WorkoutStepBlock[];
  instructionGroups: WorkoutInstructionGroup[];
  zoneDistribution: ZoneAllocation[];
} {
  const flatBlocks: WorkoutStepBlock[] = [];
  const instructionGroups: WorkoutInstructionGroup[] = [];
  let cursorSec = 0;

  const hasThresholdPace = typeof thresholdSecPerKm === 'number' && thresholdSecPerKm > 0;

  const createStepItem = (
    rawStep: Record<string, unknown>,
    idxLabel: string
  ): { block: WorkoutStepBlock; item: WorkoutInstructionItem } => {
    const dur = Math.max(30, Number(rawStep.duration || rawStep.moving_time || 300));
    const distMeters = Number(rawStep.distance || 0);
    const distKm =
      distMeters > 0
        ? Number((distMeters / 1000).toFixed(2))
        : hasThresholdPace
        ? Number(((dur / thresholdSecPerKm) * 0.85).toFixed(2))
        : 0;

    // Extract target intensity from Intervals.icu pace / _pace / power / hr objects
    const paceObj = rawStep.pace as Record<string, unknown> | undefined;
    const resolvedPaceObj = rawStep._pace as Record<string, unknown> | undefined;
    const powerObj = rawStep.power as Record<string, unknown> | undefined;
    const hrObj = rawStep.hr as Record<string, unknown> | undefined;

    const paceUnits = String(paceObj?.units || '').toLowerCase();
    const rawPaceStart = Number(paceObj?.start || paceObj?.value || 0);
    const rawPaceEnd = Number(paceObj?.end || paceObj?.value || 0);
    const hasExplicitPacePct =
      (rawPaceStart > 0 || rawPaceEnd > 0) &&
      (paceUnits.includes('%') || (!paceUnits && Math.max(rawPaceStart, rawPaceEnd) >= 20));
    const hasExplicitPaceSpeed =
      (rawPaceStart > 0 || rawPaceEnd > 0) &&
      (paceUnits.includes('m/s') || (!paceUnits && Math.max(rawPaceStart, rawPaceEnd) < 20));

    const resSpeedStart = Number(resolvedPaceObj?.start || resolvedPaceObj?.value || 0);
    const resSpeedEnd = Number(resolvedPaceObj?.end || resolvedPaceObj?.value || 0);
    const hasResolvedSpeed =
      (resSpeedStart > 0.5 && resSpeedStart < 15) || (resSpeedEnd > 0.5 && resSpeedEnd < 15);

    const hasPowerTarget = Number(powerObj?.start || powerObj?.end || powerObj?.value || 0) > 0;
    const hasHrTarget = Number(hrObj?.start || hrObj?.end || hrObj?.value || 0) > 0;
    const hasPaceTarget = hasExplicitPacePct || hasExplicitPaceSpeed || hasResolvedSpeed;

    let pctMin = 0;
    let pctMax = 0;
    let paceFastSec = 0;
    let paceSlowSec = 0;

    if (hasExplicitPacePct) {
      pctMin = rawPaceStart > 0 ? rawPaceStart : rawPaceEnd;
      pctMax = rawPaceEnd > 0 ? rawPaceEnd : rawPaceStart;
      if (pctMin > pctMax) [pctMin, pctMax] = [pctMax, pctMin];
      if (hasResolvedSpeed) {
        const s1 = resSpeedStart > 0.5 ? resSpeedStart : resSpeedEnd;
        const s2 = resSpeedEnd > 0.5 ? resSpeedEnd : resSpeedStart;
        paceFastSec = Math.round(1000 / Math.max(s1, s2));
        paceSlowSec = Math.round(1000 / Math.min(s1, s2));
      } else if (hasThresholdPace) {
        paceFastSec = Math.round(thresholdSecPerKm / (Math.max(40, pctMax) / 100));
        paceSlowSec = Math.round(thresholdSecPerKm / (Math.max(40, pctMin) / 100));
      }
    } else if (hasExplicitPaceSpeed || hasResolvedSpeed) {
      const s1 = hasResolvedSpeed
        ? resSpeedStart > 0.5
          ? resSpeedStart
          : resSpeedEnd
        : rawPaceStart > 0
        ? rawPaceStart
        : rawPaceEnd;
      const s2 = hasResolvedSpeed
        ? resSpeedEnd > 0.5
          ? resSpeedEnd
          : resSpeedStart
        : rawPaceEnd > 0
        ? rawPaceEnd
        : rawPaceStart;
      const fastMs = Math.max(s1, s2);
      const slowMs = Math.min(s1, s2);
      paceFastSec = Math.round(1000 / fastMs);
      paceSlowSec = Math.round(1000 / slowMs);
      if (hasThresholdPace) {
        const thresholdMs = 1000 / thresholdSecPerKm;
        pctMin = Math.round((slowMs / thresholdMs) * 100);
        pctMax = Math.round((fastMs / thresholdMs) * 100);
      } else {
        const fallbackPct = Math.max(60, defaultIntensityPct || 75);
        pctMin = fallbackPct;
        pctMax = fallbackPct;
      }
    } else if (hasPowerTarget || hasHrTarget) {
      const targetObj = hasPowerTarget ? powerObj : hrObj;
      pctMin = Number(targetObj?.start || targetObj?.value || 0);
      pctMax = Number(targetObj?.end || targetObj?.value || 0);
      if (pctMax <= 0) pctMax = pctMin;
      if (pctMin <= 0) pctMin = pctMax;
      if (pctMin > pctMax) [pctMin, pctMax] = [pctMax, pctMin];
      if (hasThresholdPace) {
        paceFastSec = Math.round(thresholdSecPerKm / (Math.max(50, pctMax) / 100));
        paceSlowSec = Math.round(thresholdSecPerKm / (Math.max(50, pctMin) / 100));
      }
    } else {
      // Unspecified target (e.g., easy recovery / walk break)
      const isWarmupOrCooldown = Boolean(rawStep.warmup || rawStep.cooldown);
      const basePct = isWarmupOrCooldown ? 70 : Math.min(68, defaultIntensityPct || 65);
      pctMin = Math.max(55, basePct - 2);
      pctMax = Math.min(115, basePct + 2);
      if (hasThresholdPace) {
        paceFastSec = Math.round(thresholdSecPerKm / (Math.max(50, pctMax) / 100));
        paceSlowSec = Math.round(thresholdSecPerKm / (Math.max(50, pctMin) / 100));
      }
    }

    const avgPct = (pctMin + pctMax) / 2;
    const zone = inferZoneFromPct(avgPct, customPaceZones);
    const color = zoneColor(zone);
    const hasComputedPace = paceFastSec > 0 && paceSlowSec > 0;
    const hasDisplayPace = hasPaceTarget && hasComputedPace;
    const paceMidSec = hasComputedPace ? Math.round((paceFastSec + paceSlowSec) / 2) : 0;

    const roundedMin = Math.round(pctMin);
    const roundedMax = Math.round(pctMax);
    const pctRangeLabel =
      roundedMin === roundedMax ? `${roundedMin}%` : `${roundedMin}–${roundedMax}%`;

    const paceRangeLabel = hasDisplayPace
      ? formatPaceRangeForUnits(paceFastSec, paceSlowSec, 'metric')
      : '';

    const rawText = typeof rawStep.text === 'string' ? rawStep.text.trim() : '';
    const durLabel = formatDurationCompact(dur);
    let stepText = rawText;
    if (!stepText) {
      if (rawStep.warmup) {
        stepText = hasPaceTarget ? `Warmup · ${durLabel} @ ${pctRangeLabel}` : `Warmup · ${durLabel}`;
      } else if (rawStep.cooldown) {
        stepText = hasPaceTarget ? `Cooldown · ${durLabel} @ ${pctRangeLabel}` : `Cooldown · ${durLabel}`;
      } else if (hasPaceTarget) {
        stepText = `${durLabel} @ ${pctRangeLabel}`;
      } else if (hasHrTarget) {
        stepText = `${durLabel} @ ${pctRangeLabel} HR`;
      } else if (hasPowerTarget) {
        stepText = `${durLabel} @ ${pctRangeLabel} Power`;
      } else {
        stepText = durLabel;
      }
    }

    const startSec = cursorSec;
    const endSec = cursorSec + dur;
    cursorSec = endSec;

    const block: WorkoutStepBlock = {
      id: `step-${idxLabel}-${startSec}`,
      label: stepText,
      durationSec: dur,
      startSec,
      endSec,
      distanceKm: distKm,
      pctPaceMin: roundedMin,
      pctPaceMax: roundedMax,
      paceMinFormatted: hasComputedPace ? formatPaceShort(paceFastSec) : '',
      paceMaxFormatted: hasComputedPace ? formatPaceShort(paceSlowSec) : '',
      paceMidSecPerKm: paceMidSec,
      paceFastSecPerKm: hasDisplayPace ? paceFastSec : undefined,
      paceSlowSecPerKm: hasDisplayPace ? paceSlowSec : undefined,
      hasPaceTarget: hasDisplayPace,
      zone,
      color,
    };

    const item: WorkoutInstructionItem = {
      text: stepText,
      durationLabel: durLabel,
      pctRangeLabel: hasPaceTarget || hasHrTarget || hasPowerTarget ? pctRangeLabel : '',
      paceRangeLabel,
      paceFastSecPerKm: hasDisplayPace ? paceFastSec : undefined,
      paceSlowSecPerKm: hasDisplayPace ? paceSlowSec : undefined,
      hasPaceTarget: hasDisplayPace,
      distanceLabel: distKm > 0 ? `${distKm}km` : '—',
      zone,
    };

    return { block, item };
  };

  rawSteps.forEach((entry, index) => {
    const stepObj = (entry || {}) as Record<string, unknown>;
    const reps = Number(stepObj.reps || 0);
    const nestedSteps = Array.isArray(stepObj.steps) ? stepObj.steps : null;

    if (reps > 0 && nestedSteps && nestedSteps.length > 0) {
      const groupItems: WorkoutInstructionItem[] = [];
      for (let r = 0; r < reps; r++) {
        nestedSteps.forEach((nested, nIdx) => {
          const { block, item } = createStepItem(
            (nested || {}) as Record<string, unknown>,
            `${index}-${r}-${nIdx}`
          );
          flatBlocks.push(block);
          if (r === 0) {
            groupItems.push(item);
          }
        });
      }
      instructionGroups.push({
        id: `grp-${index}`,
        repeatCount: reps,
        items: groupItems,
      });
    } else {
      const { block, item } = createStepItem(stepObj, `${index}`);
      flatBlocks.push(block);
      instructionGroups.push({
        id: `grp-${index}`,
        items: [item],
      });
    }
  });

  // Prefer Intervals.icu's server-resolved zoneTimes when available
  const resolvedZones = parseWorkoutDocZoneTimes(resolvedZoneTimes);
  if (resolvedZones.length > 0) {
    return { steps: flatBlocks, instructionGroups, zoneDistribution: resolvedZones };
  }

  // Only compute step-based zone bars when real structured steps exist
  if (flatBlocks.length === 0) {
    return { steps: flatBlocks, instructionGroups, zoneDistribution: [] };
  }

  const totalSec = Math.max(
    1,
    flatBlocks.reduce((acc, b) => acc + b.durationSec, 0)
  );
  const zoneTotals: Record<TrainingZone, number> = { Z1: 0, Z2: 0, Z3: 0, Z4: 0, Z5: 0, Z6: 0, Z7: 0 };
  for (const b of flatBlocks) {
    zoneTotals[b.zone] = (zoneTotals[b.zone] || 0) + b.durationSec;
  }

  const zoneDistribution: ZoneAllocation[] = (['Z1', 'Z2', 'Z3', 'Z4', 'Z5'] as TrainingZone[]).map(
    (z) => {
      const sec = zoneTotals[z] || 0;
      return {
        zone: z,
        durationSec: sec,
        durationLabel: formatDurationCompact(sec),
        percentage: Math.round((sec / totalSec) * 100),
        color: zoneColor(z),
      };
    }
  );

  return { steps: flatBlocks, instructionGroups, zoneDistribution };
}

const NAMED_NOTE_COLORS: Record<string, string> = {
  red: '#ef4444',
  orange: '#f97316',
  amber: '#f59e0b',
  yellow: '#eab308',
  green: '#22c55e',
  teal: '#14b8a6',
  cyan: '#06b6d4',
  blue: '#3b82f6',
  indigo: '#6366f1',
  purple: '#a855f7',
  pink: '#ec4899',
  gray: '#64748b',
  grey: '#64748b',
};

export function normalizeNoteColor(rawColor: unknown): string {
  if (typeof rawColor !== 'string') return '#f97316';
  const trimmed = rawColor.trim();
  if (!trimmed) return '#f97316';
  const lower = trimmed.toLowerCase();
  if (NAMED_NOTE_COLORS[lower]) return NAMED_NOTE_COLORS[lower];
  const hexCandidate = trimmed.startsWith('#') ? trimmed.slice(1) : trimmed;
  if (/^[0-9a-fA-F]{6}$/.test(hexCandidate)) {
    return `#${hexCandidate.toLowerCase()}`;
  }
  if (/^[0-9a-fA-F]{3}$/.test(hexCandidate)) {
    const expanded = hexCandidate
      .split('')
      .map((c) => `${c}${c}`)
      .join('');
    return `#${expanded.toLowerCase()}`;
  }
  return '#f97316';
}

export function hexToRgba(hex: string, alpha: number): string {
  const normalized = normalizeNoteColor(hex).slice(1);
  const r = parseInt(normalized.slice(0, 2), 16);
  const g = parseInt(normalized.slice(2, 4), 16);
  const b = parseInt(normalized.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Intervals.icu follows RFC 5545 exclusive midnight `end_date_local` for all-day notes
 * (e.g. a 1-day note on 2026-12-14 has end_date_local "2026-12-15T00:00:00").
 */
function parseNoteInclusiveEndDate(startDate: string, endDateLocal: unknown): string {
  if (typeof endDateLocal !== 'string' || !endDateLocal.trim()) return startDate;
  const trimmed = endDateLocal.trim();
  const endRaw = trimmed.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(endRaw) || endRaw <= startDate) {
    return startDate;
  }
  const timePart = trimmed.slice(11, 19);
  const isExclusiveMidnight = trimmed.length <= 10 || timePart === '00:00:00';
  if (isExclusiveMidnight) {
    const d = new Date(`${endRaw}T12:00:00`);
    if (!Number.isNaN(d.getTime())) {
      d.setDate(d.getDate() - 1);
      const prevIso = toLocalIsoDate(d);
      return prevIso >= startDate ? prevIso : startDate;
    }
  }
  return endRaw;
}

function extractNoteAvailability(ev: Record<string, unknown>): NoteAvailability | undefined {
  if (ev.not_available === true || ev.unavailable === true) return 'unavailable';
  const raw = String(
    ev.availability || ev.plan_availability || ev.training_availability || ''
  )
    .trim()
    .toLowerCase();
  if (!raw) return undefined;
  if (raw.includes('unavail') || raw === 'none') return 'unavailable';
  if (raw.includes('limit')) return 'limited';
  if (raw.includes('avail')) return 'available';
  return undefined;
}

function extractSafeNoteAttachments(ev: Record<string, unknown>): CalendarNoteAttachment[] | undefined {
  if (!Array.isArray(ev.attachments) || ev.attachments.length === 0) return undefined;
  const safeList: CalendarNoteAttachment[] = [];
  for (const item of ev.attachments) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const rawUrl = typeof obj.url === 'string' ? obj.url.trim() : '';
    if (!rawUrl || rawUrl.length > 2048) continue;
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol === 'https:' && !parsed.username && !parsed.password && parsed.hostname) {
        const cleanUrl = `https://${parsed.host}${parsed.pathname}${parsed.search}`;
        const label = String(obj.name || obj.filename || 'Attachment').trim() || 'Attachment';
        safeList.push({ name: label, url: cleanUrl });
      }
    } catch {
      // ignore invalid attachment URLs
    }
  }
  return safeList.length > 0 ? safeList : undefined;
}

/**
 * Builds a single Monday–Sunday WeekSummary for `weekOffset` (0 = Current Week, -1 = Previous Week, +1 = Next Week)
 * populated ONLY with real Intervals.icu events and activities. Zero mock data.
 */
export function buildWeekForOffset(
  weekOffset: number,
  payload: LiveIntervalsPayload
): WeekSummary {
  const now = new Date();
  const todayIso = toLocalIsoDate(now);
  const monday = getMondayOfWeek(now, weekOffset);
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6, 12, 0, 0);

  const fmtDayMonth = (d: Date) =>
    d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });

  const weekNumber = getIsoWeekNumber(monday);
  const dateRangeLabel = `${fmtDayMonth(monday)} – ${fmtDayMonth(sunday)}`;

  const days: CalendarDay[] = [];
  const dayMap = new Map<string, CalendarDay>();

  for (let i = 0; i < 7; i++) {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i, 12, 0, 0);
    const iso = toLocalIsoDate(d);
    const dayShort = d.toLocaleDateString('en-GB', { weekday: 'short' });
    const monthShort = d.toLocaleDateString('en-GB', { month: 'short' });
    const calDay: CalendarDay = {
      date: iso,
      dayShort,
      dayNumber: String(d.getDate()),
      monthShort,
      isToday: iso === todayIso,
      completedActivities: [],
      scheduledWorkouts: [],
      notes: [],
    };
    days.push(calDay);
    dayMap.set(iso, calDay);
  }

  const weekStartIso = toLocalIsoDate(monday);
  const weekEndIso = toLocalIsoDate(sunday);
  const weekNotes: CalendarNote[] = [];

  const thresholdSecPerKm = extractIntervalsThresholdPaceSecPerKm(payload);
  const thresholdFormatted = thresholdSecPerKm ? formatPaceSecPerKm(thresholdSecPerKm) : undefined;

  if (Array.isArray(payload.events)) {
    for (const ev of payload.events) {
      const category = String(ev.category || 'WORKOUT').toUpperCase();
      if (category === 'NOTE') {
        const startDateLocal = String(ev.start_date_local || '');
        const startDate = startDateLocal.slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) continue;
        const endDate = parseNoteInclusiveEndDate(startDate, ev.end_date_local);
        const forWeek = Boolean(ev.for_week);

        // Quick overlap check with this Monday–Sunday week
        if (endDate < weekStartIso || startDate > weekEndIso) continue;

        const name = String(ev.name || '').trim() || 'Note';
        const note: CalendarNote = {
          id: `note-${ev.id || `${startDate}-${name}`}`,
          date: startDate,
          endDate,
          forWeek,
          name,
          description: String(ev.description || '').trim(),
          color: normalizeNoteColor(ev.color),
          availability: extractNoteAvailability(ev),
          hideFromFitnessChart: Boolean(ev.not_on_fitness_chart),
          showOnFitnessLine: Boolean(ev.show_as_note || ev.show_on_ctl_line),
          attachments: extractSafeNoteAttachments(ev),
        };

        if (forWeek) {
          weekNotes.push(note);
        } else {
          for (const calDay of days) {
            if (calDay.date >= startDate && calDay.date <= endDate) {
              calDay.notes.push(note);
            }
          }
        }
        continue;
      }

      if (category === 'HOLIDAY' || category === 'SICK') continue;

      const sport = normalizeSport(String(ev.type || 'Run'));
      if (!sport) continue;

      const startDateLocal = String(ev.start_date_local || '');
      const dateKey = startDateLocal.slice(0, 10);
      const targetDay = dayMap.get(dateKey);
      if (!targetDay) continue;

      const workoutDoc = (ev.workout_doc || {}) as Record<string, unknown>;
      const eventTpMs = Number(workoutDoc.threshold_pace || ev.threshold_pace || 0);
      const eventThresholdSecPerKm =
        eventTpMs > 0
          ? Math.round(1000 / eventTpMs)
          : sport === 'Run'
          ? thresholdSecPerKm
          : undefined;
      const rawDurationSec = Number(ev.moving_time || workoutDoc.duration || 0);
      const distMeters = Number(ev.distance || workoutDoc.distance || 0);
      const distanceKm = distMeters > 0 ? Number((distMeters / 1000).toFixed(1)) : undefined;
      const load = Number(ev.icu_training_load || workoutDoc.icu_training_load || 0);
      const rawIntensity = Number(ev.icu_intensity || workoutDoc.icu_intensity || 0);
      const name = String(ev.name || `Scheduled ${sport}`);
      const rawSteps = Array.isArray(workoutDoc.steps) ? workoutDoc.steps : [];
      const customPaceZones = extractPaceZoneBounds(workoutDoc.pace_zones);

      const { steps, instructionGroups, zoneDistribution } = parseWorkoutDocSteps(
        rawSteps,
        eventThresholdSecPerKm,
        rawIntensity,
        customPaceZones,
        workoutDoc.zoneTimes
      );
      const stepsTotalSec = steps.reduce((acc, s) => acc + s.durationSec, 0);
      const durationSec = rawDurationSec > 0 ? rawDurationSec : stepsTotalSec;

      const planned: PlannedWorkout = {
        id: `ev-${ev.id || `${dateKey}-${name}`}`,
        date: dateKey,
        startTime: startDateLocal.length >= 16 ? startDateLocal.slice(11, 16) : '',
        name,
        sport,
        durationSec,
        durationLabel: durationSec > 0 ? formatDurationCompact(durationSec) : '—',
        distanceKm,
        load: load > 0 ? load : undefined,
        intensityPct: rawIntensity > 0 ? Math.round(rawIntensity) : undefined,
        thresholdPaceSecPerKm:
          sport === 'Run' && eventThresholdSecPerKm ? eventThresholdSecPerKm : undefined,
        complianceStatus: ev.paired_activity_id ? 'completed' : 'upcoming',
        coachNotes: String(ev.description || ''),
        instructionGroups,
        steps,
        zoneDistribution,
      };

      targetDay.scheduledWorkouts.push(planned);
    }
  }

  // Extract fallback HR zones, LTHR, and Max HR from athlete sportSettings
  let defaultHrZonesBpm: number[] | undefined;
  let defaultLthrBpm: number | undefined;
  let defaultMaxHrBpm: number | undefined;
  const sportSettingsList = payload.athlete?.sportSettings;
  if (Array.isArray(sportSettingsList)) {
    for (const s of sportSettingsList) {
      const setting = (s || {}) as Record<string, unknown>;
      if (!defaultHrZonesBpm && Array.isArray(setting.hr_zones) && setting.hr_zones.length >= 5) {
        defaultHrZonesBpm = setting.hr_zones.map((v) => Number(v || 0)).filter((v) => v > 0);
      }
      if (!defaultLthrBpm && Number(setting.lthr || 0) > 0) {
        defaultLthrBpm = Math.round(Number(setting.lthr));
      }
      if (!defaultMaxHrBpm && Number(setting.max_hr || 0) > 0) {
        defaultMaxHrBpm = Math.round(Number(setting.max_hr));
      }
    }
  }
  const athleteRestingHr = Number(payload.athlete?.icu_resting_hr || 0) || undefined;

  if (Array.isArray(payload.activities)) {
    for (const act of payload.activities) {
      const sport = normalizeSport(String(act.type || 'Run'));
      if (!sport) continue;

      const startDateLocal = String(act.start_date_local || '');
      const dateKey = startDateLocal.slice(0, 10);
      const targetDay = dayMap.get(dateKey);
      if (!targetDay) continue;

      const movingTimeSec = Number(act.moving_time || act.elapsed_time || 0);
      if (movingTimeSec <= 0) continue;

      const distMeters = Number(act.distance || 0);
      const distanceKm = distMeters > 0 ? Number((distMeters / 1000).toFixed(2)) : undefined;
      const avgSpeedMs = Number(act.average_speed || 0);
      const avgSpeedKmh = avgSpeedMs > 0 ? Number((avgSpeedMs * 3.6).toFixed(1)) : undefined;
      const climbingMeters =
        Number(act.total_elevation_gain || 0) > 0
          ? Math.round(Number(act.total_elevation_gain))
          : undefined;
      const paceSec =
        avgSpeedMs > 0
          ? Math.round(1000 / avgSpeedMs)
          : distanceKm && distanceKm > 0
          ? Math.round(movingTimeSec / distanceKm)
          : 0;
      const gapSpeedMs = Number(act.gap || avgSpeedMs || 0);
      const gapPaceSec = gapSpeedMs > 0 ? Math.round(1000 / gapSpeedMs) : paceSec;

      const avgHr = Number(act.average_heartrate || 0);
      const maxHr = Number(act.max_heartrate || 0);
      const avgWatts = Number(act.icu_average_watts || act.average_watts || 0);
      const normWatts = Number(act.icu_weighted_avg_watts || avgWatts || 0);
      const actTpMs = Number(act.icu_threshold_pace || 0);
      const actThresholdFormatted =
        actTpMs > 0 ? formatPaceSecPerKm(Math.round(1000 / actTpMs)) : thresholdFormatted;

      const ctl = act.icu_ctl !== undefined ? Math.round(Number(act.icu_ctl)) : 0;
      const atl = act.icu_atl !== undefined ? Math.round(Number(act.icu_atl)) : 0;

      const rawHrZones = Array.isArray(act.icu_hr_zones) ? act.icu_hr_zones : undefined;
      const hrZonesBpm = rawHrZones
        ? rawHrZones.map((v) => Number(v || 0)).filter((v) => v > 0)
        : defaultHrZonesBpm;

      const rawHrZoneTimes = Array.isArray(act.icu_hr_zone_times)
        ? act.icu_hr_zone_times
        : Array.isArray(act.hr_zone_times)
        ? act.hr_zone_times
        : undefined;
      const hrZoneTimesSec = rawHrZoneTimes
        ? rawHrZoneTimes.map((v) => Math.max(0, Math.round(Number(v || 0))))
        : undefined;

      const lthrBpm =
        Number(act.lthr || act.icu_lthr || 0) > 0
          ? Math.round(Number(act.lthr || act.icu_lthr))
          : defaultLthrBpm;
      const restingHrBpm =
        Number(act.icu_resting_hr || 0) > 0
          ? Math.round(Number(act.icu_resting_hr))
          : athleteRestingHr;
      const athleteMaxHrBpm =
        Number(act.athlete_max_hr || 0) > 0
          ? Math.round(Number(act.athlete_max_hr))
          : defaultMaxHrBpm || (hrZonesBpm && hrZonesBpm.length > 0 ? hrZonesBpm[hrZonesBpm.length - 1] : undefined);

      const rawFeel = Number(act.feel || 0);
      const feelLabel: CompletedActivity['feel'] =
        rawFeel === 1
          ? 'Great'
          : rawFeel === 2
          ? 'Good'
          : rawFeel === 3
          ? 'Normal'
          : rawFeel === 4
          ? 'Tired'
          : rawFeel === 5
          ? 'Weak'
          : undefined;

      const rawJoules = Number(act.icu_joules || 0);
      const workKj = rawJoules > 0 ? Math.round(rawJoules / 1000) : undefined;
      const rawStride = Number(act.average_stride || 0);
      const strideMeters = rawStride > 0 ? Number(rawStride.toFixed(2)) : undefined;

      const rawCompliance = act.icu_workout_compliance ?? act.compliance;
      const compliancePct =
        rawCompliance !== undefined && rawCompliance !== null && Number(rawCompliance) > 0
          ? Math.round(Number(rawCompliance))
          : undefined;

      const parsedIntervals = parseIntervalsSplits(
        act.icu_intervals,
        hrZonesBpm,
        lthrBpm
      );

      const completed: CompletedActivity = {
        id: String(act.id || `act-${dateKey}-${movingTimeSec}`),
        date: dateKey,
        startTime: startDateLocal.length >= 16 ? startDateLocal.slice(11, 16) : '',
        name: String(act.name || `${sport} Activity`),
        sport,
        deviceName: String(act.device_name || 'Intervals.icu'),
        sourcePlatform: String(act.source || 'Intervals.icu'),
        distanceKm,
        movingTimeSec,
        movingTimeLabel: formatDurationCompact(movingTimeSec),
        avgSpeedKmh,
        climbingMeters,
        paceFormatted:
          distanceKm &&
          ['Run', 'Walk', 'Hike', 'NordicSki', 'Rowing'].includes(sport) &&
          paceSec > 0
            ? formatPaceSecPerKm(paceSec)
            : undefined,
        gapFormatted:
          distanceKm && sport === 'Run' && gapPaceSec > 0
            ? formatPaceSecPerKm(gapPaceSec)
            : undefined,
        thresholdPaceFormatted: sport === 'Run' ? actThresholdFormatted : undefined,
        intensityPct:
          act.icu_intensity !== undefined && act.icu_intensity !== null
            ? Math.round(Number(act.icu_intensity))
            : undefined,
        load: Number(act.icu_training_load || 0),
        rpe: act.icu_rpe !== undefined && act.icu_rpe !== null ? Number(act.icu_rpe) : undefined,
        feel: feelLabel,
        trimp: act.trimp !== undefined && act.trimp !== null ? Math.round(Number(act.trimp)) : undefined,
        variabilityIndex:
          act.icu_variability_index !== undefined && act.icu_variability_index !== null
            ? Number(Number(act.icu_variability_index).toFixed(2))
            : undefined,
        efficiencyFactor:
          act.icu_efficiency_factor !== undefined && act.icu_efficiency_factor !== null
            ? Number(Number(act.icu_efficiency_factor).toFixed(2))
            : undefined,
        powerHrRatio:
          act.icu_power_hr !== undefined && act.icu_power_hr !== null
            ? Number(Number(act.icu_power_hr).toFixed(2))
            : undefined,
        compliancePct,
        avgHr: avgHr > 0 ? Math.round(avgHr) : 0,
        maxHr: maxHr > 0 ? Math.round(maxHr) : undefined,
        lthrBpm,
        restingHrBpm,
        athleteMaxHrBpm,
        hrZonesBpm,
        hrZoneTimesSec,
        cadence: act.average_cadence ? Math.round(Number(act.average_cadence)) : undefined,
        strideMeters,
        normPower: normWatts > 0 ? Math.round(normWatts) : undefined,
        avgPower: avgWatts > 0 ? Math.round(avgWatts) : undefined,
        fitness: ctl,
        fatigue: atl,
        form: ctl - atl,
        workKj,
        calories: act.calories ? Math.round(Number(act.calories)) : undefined,
        streams: [],
        intervals: parsedIntervals,
      };

      targetDay.completedActivities.push(completed);
    }
  }

  let totalMovingTimeSec = 0;
  let totalLoad = 0;
  let runTimeActualSec = 0;
  let runTimePlannedSec = 0;
  let runDistActualKm = 0;
  let runDistPlannedKm = 0;
  let runLoadActual = 0;
  let runLoadPlanned = 0;

  for (const d of days) {
    for (const a of d.completedActivities) {
      totalMovingTimeSec += a.movingTimeSec || 0;
      totalLoad += a.load || 0;
      if (a.sport === 'Run') {
        runTimeActualSec += a.movingTimeSec || 0;
        runDistActualKm += a.distanceKm || 0;
        runLoadActual += a.load || 0;
      }
    }
    for (const w of d.scheduledWorkouts) {
      if (w.sport === 'Run') {
        runTimePlannedSec += w.durationSec || 0;
        runDistPlannedKm += w.distanceKm || 0;
        runLoadPlanned += w.load || 0;
      }
    }
  }

  return {
    weekNumber,
    dateRangeLabel,
    startDate: toLocalIsoDate(monday),
    endDate: toLocalIsoDate(sunday),
    totalTimeLabel: formatDurationCompact(totalMovingTimeSec),
    totalLoad,
    kcal: 0,
    climbingMeters: 0,
    fitness: 0,
    fatigue: 0,
    form: 0,
    ramp: 0,
    runTimeActualLabel: formatDurationCompact(runTimeActualSec),
    runTimePlannedLabel: formatDurationCompact(runTimePlannedSec),
    runTimePct: runTimePlannedSec > 0 ? Math.round((runTimeActualSec / runTimePlannedSec) * 100) : 0,
    runDistActualKm: Number(runDistActualKm.toFixed(1)),
    runDistPlannedKm: Number(runDistPlannedKm.toFixed(1)),
    runDistPct: runDistPlannedKm > 0 ? Math.round((runDistActualKm / runDistPlannedKm) * 100) : 0,
    runLoadActual,
    runLoadPlanned,
    runLoadPct: runLoadPlanned > 0 ? Math.round((runLoadActual / runLoadPlanned) * 100) : 0,
    otherSportsSummary: [],
    zoneFocusLabel: 'Real Intervals.icu Sync',
    weekNotes,
    days,
  };
}
