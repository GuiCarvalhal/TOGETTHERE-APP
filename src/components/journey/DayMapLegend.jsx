import React from 'react';
import { useI18n } from '@/lib/i18n';
import { UNSCHEDULED } from '@/lib/dayMap';

// Legend for the journey map's day view. Every day of the itinerary is listed
// with the exact colour its trajectory and numbered pins are drawn in, so the
// colour a user sees on the map can be read back to a day without leaving the
// map. It sits over the map's top-left corner (never over Google's own marks),
// scrolls sideways when a trip has many days, and is purely informational —
// the chip strip is the selector, so nothing here is a second entry point.
export default function DayMapLegend({ days = [], activeKey = null }) {
  const { t } = useI18n();
  if (days.length < 2) return null;
  return (
    <div
      className="pointer-events-auto max-w-full overflow-x-auto tt-no-scrollbar rounded-full border border-ink-charcoal/20 bg-card/95 px-2.5 py-1"
      role="list"
      aria-label={t('dayMap.legendLabel')}
    >
      <ul className="flex items-center gap-2.5 whitespace-nowrap">
        {days.map((d) => {
          const active = d.key === activeKey;
          return (
            <li
              key={d.key}
              className={`flex items-center gap-1 text-[10px] font-semibold ${active ? 'text-ink-deep' : 'text-ink-deep/55'}`}
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: d.color }}
                aria-hidden
              />
              {d.key === UNSCHEDULED ? t('dayMap.unscheduled') : t('dayMap.day', { n: d.index + 1 })}
            </li>
          );
        })}
      </ul>
    </div>
  );
}