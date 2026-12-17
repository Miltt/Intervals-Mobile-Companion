import React, { useRef } from 'react';
import {
  ArrowLeft,
  Calendar,
  ExternalLink,
  Paperclip,
  StickyNote,
} from 'lucide-react';
import { CalendarNote } from '../types/intervals';
import { hexToRgba } from '../utils/formatters';
import { LinkifiedText } from '../utils/linkify';
import { getReadableNoteAccent } from './CalendarCards';

interface CalendarNoteDetailProps {
  note: CalendarNote;
  isLight?: boolean;
  onClose: () => void;
  onSwipePrev?: () => void;
  onSwipeNext?: () => void;
  swipeIndexLabel?: string;
  t?: (key: string, params?: Record<string, string | number>) => string;
}

export const CalendarNoteDetail: React.FC<CalendarNoteDetailProps> = ({
  note,
  isLight = false,
  onClose,
  onSwipePrev,
  onSwipeNext,
  swipeIndexLabel,
  t,
}) => {
  const tr = (key: string, fallback: string) => (t ? t(key) : fallback);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  const handleSwipeStart = (x: number, y: number) => {
    if (!onSwipePrev && !onSwipeNext) {
      swipeStartRef.current = null;
      return;
    }
    swipeStartRef.current = { x, y };
  };

  const handleSwipeEnd = (x: number, y: number) => {
    if (!swipeStartRef.current) return;
    const deltaX = x - swipeStartRef.current.x;
    const deltaY = y - swipeStartRef.current.y;
    swipeStartRef.current = null;

    if (Math.abs(deltaX) >= 48 && Math.abs(deltaX) > Math.abs(deltaY) * 1.25) {
      if (deltaX < 0 && onSwipeNext) {
        onSwipeNext();
      } else if (deltaX > 0 && onSwipePrev) {
        onSwipePrev();
      }
    }
  };

  const accentColor = getReadableNoteAccent(note.color, isLight);
  const headerTint = hexToRgba(note.color, isLight ? 0.12 : 0.18);
  const headerBorderTint = hexToRgba(note.color, isLight ? 0.25 : 0.32);

  const startParsed = new Date(`${note.date}T12:00:00`);
  const startWeekday = startParsed.toLocaleDateString('en-US', { weekday: 'long' });
  const startDayMonth = startParsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
  });

  const isMultiDay = note.endDate > note.date;
  const endParsed = isMultiDay ? new Date(`${note.endDate}T12:00:00`) : null;
  const endDayMonth = endParsed
    ? endParsed.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
    : null;

  const spanDays = isMultiDay
    ? Math.max(
        1,
        Math.round(
          (new Date(`${note.endDate}T12:00:00`).getTime() - startParsed.getTime()) /
            86400000
        ) + 1
      )
    : 1;

  const availabilityLabel =
    note.availability === 'unavailable'
      ? tr('note.unavailable', 'Unavailable')
      : note.availability === 'limited'
      ? tr('note.limited', 'Limited')
      : note.availability === 'available'
      ? tr('note.available', 'Available to train')
      : null;

  return (
    <div
      onTouchStart={(e) => {
        if (e.touches[0]) {
          handleSwipeStart(e.touches[0].clientX, e.touches[0].clientY);
        }
      }}
      onTouchEnd={(e) => {
        if (e.changedTouches[0]) {
          handleSwipeEnd(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
        }
      }}
      onMouseDown={(e) => handleSwipeStart(e.clientX, e.clientY)}
      onMouseUp={(e) => handleSwipeEnd(e.clientX, e.clientY)}
      className={`rounded-2xl border shadow-xl overflow-hidden text-xs ${
        isLight
          ? 'bg-white border-slate-200 text-slate-900'
          : 'bg-[#181b24] border-slate-800/90 text-slate-100'
      }`}
    >
      {/* Color-Tinted Note Header (matches Intervals.icu Note modal) */}
      <div
        style={{
          backgroundColor: headerTint,
          borderBottomColor: headerBorderTint,
        }}
        className="px-3.5 py-3 border-b"
      >
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className={`min-h-[34px] min-w-[34px] -ml-1 rounded-xl flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                isLight
                  ? 'text-slate-700 hover:text-slate-900 hover:bg-black/5'
                  : 'text-slate-200 hover:text-white hover:bg-white/10'
              }`}
              aria-label="Back"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div
              className={`w-8 h-8 rounded-full border flex items-center justify-center shrink-0 ${
                isLight
                  ? 'bg-white/80 border-black/10'
                  : 'bg-black/25 border-white/10'
              }`}
            >
              <StickyNote className="w-4 h-4" style={{ color: accentColor }} />
            </div>
            <div className="min-w-0">
              <h2
                style={{ color: accentColor }}
                className="text-sm sm:text-base font-bold tracking-tight truncate"
              >
                {note.name}
              </h2>
              <p
                className={`text-[11px] font-mono tabular-nums ${
                  isLight ? 'text-slate-600' : 'text-slate-300/90'
                }`}
              >
                {note.forWeek
                  ? `${tr('note.weekly', 'Week Note')} · ${startDayMonth}${
                      endDayMonth ? ` – ${endDayMonth}` : ''
                    }`
                  : isMultiDay && endDayMonth
                  ? `${startDayMonth} – ${endDayMonth} (${spanDays}d)`
                  : `${startWeekday} · ${startDayMonth}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {swipeIndexLabel && (
              <span
                className={`text-[10px] font-mono tabular-nums px-2 py-0.5 rounded-full border ${
                  isLight
                    ? 'bg-white/80 border-slate-200 text-slate-600'
                    : 'bg-black/25 border-white/15 text-slate-300'
                }`}
              >
                {swipeIndexLabel}
              </span>
            )}
            <div className="text-right hidden sm:block">
              <div
                className={`text-[10px] uppercase tracking-wider font-medium ${
                  isLight ? 'text-slate-500' : 'text-slate-400'
                }`}
              >
                {note.forWeek ? tr('note.weekly', 'Week Note') : startWeekday}
              </div>
              <div
                className={`text-xs font-bold font-mono tabular-nums ${
                  isLight ? 'text-slate-800' : 'text-slate-100'
                }`}
              >
                {isMultiDay && endDayMonth
                  ? `${startDayMonth} – ${endDayMonth}`
                  : startDayMonth}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Metadata Pills (Multi-day, Weekly, Availability, Fitness Chart Flags) */}
      {(note.forWeek ||
        isMultiDay ||
        availabilityLabel ||
        note.hideFromFitnessChart ||
        note.showOnFitnessLine) && (
        <div
          className={`px-4 py-2.5 border-b flex flex-wrap items-center gap-1.5 text-[11px] font-mono ${
            isLight
              ? 'bg-slate-50/70 border-slate-200/80'
              : 'bg-[#141720] border-slate-800/80'
          }`}
        >
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border ${
              isLight
                ? 'bg-white border-slate-200 text-slate-700'
                : 'bg-slate-800/70 border-slate-700 text-slate-200'
            }`}
          >
            <Calendar className="w-3 h-3 opacity-75" />
            <span>
              {note.forWeek
                ? tr('note.weekly', 'Week Note')
                : isMultiDay && endDayMonth
                ? `${startDayMonth} – ${endDayMonth}`
                : startDayMonth}
            </span>
          </span>

          {availabilityLabel && (
            <span
              className={`px-2 py-0.5 rounded-md font-semibold border ${
                note.availability === 'unavailable'
                  ? isLight
                    ? 'bg-rose-50 border-rose-200 text-rose-700'
                    : 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                  : note.availability === 'limited'
                  ? isLight
                    ? 'bg-amber-50 border-amber-200 text-amber-700'
                    : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                  : isLight
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
              }`}
            >
              {availabilityLabel}
            </span>
          )}

          {note.hideFromFitnessChart && (
            <span
              className={`px-2 py-0.5 rounded-md border ${
                isLight
                  ? 'bg-slate-100 border-slate-200 text-slate-600'
                  : 'bg-slate-800/70 border-slate-700 text-slate-400'
              }`}
            >
              Hidden on fitness chart
            </span>
          )}

          {note.showOnFitnessLine && (
            <span
              className={`px-2 py-0.5 rounded-md border ${
                isLight
                  ? 'bg-sky-50 border-sky-200 text-sky-700'
                  : 'bg-sky-500/15 border-sky-500/30 text-sky-300'
              }`}
            >
              Shown on fitness line
            </span>
          )}
        </div>
      )}

      {/* Note Body */}
      <div className="p-4 space-y-4">
        {note.description ? (
          <div
            className={`text-xs sm:text-sm leading-relaxed whitespace-pre-wrap break-words ${
              isLight ? 'text-slate-800' : 'text-slate-200'
            }`}
          >
            <LinkifiedText text={note.description} isLight={isLight} />
          </div>
        ) : (
          <div
            className={`py-8 text-center text-xs ${
              isLight ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            {tr('note.empty_body', 'No additional description for this note.')}
          </div>
        )}

        {/* Attachments (only safe https:// URLs) */}
        {note.attachments && note.attachments.length > 0 && (
          <div
            className={`pt-3 border-t space-y-2 ${
              isLight ? 'border-slate-200' : 'border-slate-800'
            }`}
          >
            <div
              className={`text-[11px] font-mono uppercase tracking-wider font-semibold ${
                isLight ? 'text-slate-500' : 'text-slate-400'
              }`}
            >
              {tr('note.attachments', 'Attachments')}
            </div>
            <div className="space-y-1.5">
              {note.attachments.map((att, idx) => (
                <a
                  key={`${att.url}-${idx}`}
                  href={att.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs transition-colors ${
                    isLight
                      ? 'bg-slate-50 border-slate-200 text-sky-700 hover:bg-slate-100'
                      : 'bg-[#12151e] border-slate-800 text-cyan-300 hover:border-cyan-500/50'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Paperclip className="w-3.5 h-3.5 shrink-0 opacity-80" />
                    <span className="truncate font-medium">{att.name}</span>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-70" />
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
