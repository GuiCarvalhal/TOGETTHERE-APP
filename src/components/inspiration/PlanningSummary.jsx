import React from 'react';
import { CalendarDays, ChevronRight } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { itemsOnDay } from '@/lib/inspirationOrder';

// Lightweight group-planning view: which days already have segments in the
// itinerary, and how many ideas are ready to be added. Only real data — a day
// is "decided" because a journey segment exists on it, not because a status
// label says so. Every row opens that day in the itinerary, so the summary is a
// shortcut into the plan instead of a read-only report.
export default function PlanningSummary({ days = [], journeyItems = [], readyCount = 0, onOpenDay }) {
  const { t, fmt } = useI18n();
  const rows = days
    .map((day) => ({ day, items: itemsOnDay(journeyItems, day) }))
    .filter((r) => r.items.length)
    .slice(0, 6);

  if (!rows.length && !readyCount) return null;

  return (
    <section className="tt-card-hairline p-3.5">
      <div className="flex items-center gap-2">
        <CalendarDays className="w-4 h-4 text-terra-deep shrink-0" />
        <h2 className="font-display text-sm font-bold text-ink-deep min-w-0 truncate">{t('inspiration.planningTitle')}</h2>
        {readyCount > 0 && (
          <span className="ml-auto shrink-0 tt-stamp bg-terra/12 text-terra-deep border-terra/30 !text-[0.6rem] !py-0.5">
            {t('inspiration.readyCount', { count: readyCount })}
          </span>
        )}
      </div>

      {rows.length ? (
        <ul className="mt-2 space-y-0.5">
          {rows.map(({ day, items }) => (
            <li key={day}>
              <button
                type="button"
                onClick={() => onOpenDay?.(day)}
                aria-label={t('inspiration.openDay', { day: fmt.formatDate(day) })}
                className="w-full min-h-[40px] flex items-center gap-2 text-xs rounded-lg px-1 -mx-1 text-left hover:bg-foreground/5 active:bg-foreground/10 transition-colors"
              >
                <span className="w-[4.5rem] shrink-0 font-semibold text-ink-deep/70">{fmt.formatDate(day)}</span>
                <span className="flex items-center gap-1 min-w-0 flex-1">
                  {items.slice(0, 5).map((it) => (
                    <span key={it.id} className="w-1.5 h-1.5 rounded-full bg-terra/70 shrink-0" />
                  ))}
                  {items.length > 5 && <span className="text-ink-deep/40">+{items.length - 5}</span>}
                </span>
                <span className="shrink-0 font-semibold text-ink-deep/55">{t('inspiration.plannedCount', { count: items.length })}</span>
                <ChevronRight className="w-3.5 h-3.5 text-ink-deep/30 shrink-0" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1.5 text-xs text-ink-deep/55">{t('inspiration.planningEmpty')}</p>
      )}

      {rows.length > 0 && (
        <p className="mt-1 text-[0.65rem] text-ink-deep/40">{t('inspiration.planningHint')}</p>
      )}
    </section>
  );
}