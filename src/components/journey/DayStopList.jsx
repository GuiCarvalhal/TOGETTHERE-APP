import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Lock, Unlock } from 'lucide-react';
import { formatTimeTz } from '@/lib/formatPlaceTime';
import { useI18n } from '@/lib/i18n';

// The day's stops, in map order. Numbers and colour come from the same day
// object the pins are drawn from, so a card and its pin always agree. Tapping a
// row highlights its pin (and vice versa); the chevron opens the segment.
// Rows are 48px tall so every control clears the phone touch-target floor.
//
// Shown inside the journey map only while "Keep manual locks" is on: it is
// where the user picks which stops must keep their position in the optimized
// order. Pin → card sync itself works without it (a pin tap scrolls the
// timeline card into view).
export default function DayStopList({
  stops, color, activeStopId, onSelect, gatheringId, tzMap = {},
  locksOn = false, lockedIds = [], onToggleLock,
}) {
  const { t } = useI18n();
  if (!stops.length) return null;
  return (
    <ul className="divide-y divide-ink-charcoal/10">
      {stops.map((s) => {
        const active = s.id === activeStopId;
        const locked = lockedIds.includes(s.id);
        const time = s.at ? formatTimeTz(s.at, tzMap[s.id]) : '';
        const name = s.title || s.name;
        return (
          <li key={s.id} data-stop-id={s.id} className={`flex items-center gap-1 pr-1 transition-colors ${active ? 'bg-terra/10' : ''}`}>
            <button
              type="button"
              onClick={() => onSelect(s.id)}
              aria-pressed={active}
              className="flex-1 min-w-0 flex items-center gap-2.5 pl-3 py-2 min-h-[48px] text-left"
            >
              <span
                className="w-7 h-7 shrink-0 rounded-full text-cream text-[11px] font-bold inline-flex items-center justify-center"
                style={{ backgroundColor: color }}
                aria-hidden
              >
                {s.seq}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-ink-deep truncate">{name}</span>
                <span className="block text-[11px] text-ink-deep/55 truncate">
                  {time ? `${time} · ` : ''}{s.name || ''}
                </span>
              </span>
            </button>
            {locksOn && (
              <button
                type="button"
                onClick={() => onToggleLock(s.id)}
                aria-pressed={locked}
                aria-label={t(locked ? 'dayMap.unlockStop' : 'dayMap.lockStop', { name })}
                title={t(locked ? 'dayMap.unlockStop' : 'dayMap.lockStop', { name })}
                className={`shrink-0 w-10 h-10 inline-flex items-center justify-center rounded-full transition-colors ${locked ? 'text-terra-deep bg-terra/10' : 'text-ink-deep/45 hover:bg-foreground/5'}`}
              >
                {locked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
              </button>
            )}
            <Link
              to={`/gathering/${gatheringId}/journey/${s.itemId}`}
              aria-label={t('dayMap.openStop')}
              className="shrink-0 w-10 h-10 inline-flex items-center justify-center rounded-full text-ink-deep/40 hover:text-ink-deep hover:bg-foreground/5"
            >
              <ChevronRight className="w-4 h-4" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}