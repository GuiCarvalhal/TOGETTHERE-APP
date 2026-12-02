import React from 'react';
import { Sparkles, Clock, Route, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';

// The optimization controls for one day. Three things the user controls:
//  - Optimize order      (master switch — nothing moves until it is on)
//  - Respect times / Minimize backtracking (which stops may move)
//  - Keep manual locks   (per-stop locks that always keep their position)
// The result is a PREVIEW: applying it only re-orders this map, never the
// itinerary's own times, and the note says so.
function Chip({ active, onClick, icon: Icon, label }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold min-h-[36px] transition-colors ${active ? 'bg-terra text-cream' : 'bg-foreground/5 text-foreground/70 border border-foreground/10 hover:text-foreground'}`}
    >
      {Icon && <Icon className="w-3.5 h-3.5" />}
      {label}
    </button>
  );
}

export default function DayMapControls({
  optimize, objective, locksOn, plan, applied,
  onToggleOptimize, onPickObjective, onToggleLocks, onApply, onReset,
}) {
  const { t } = useI18n();
  return (
    <div className="px-3 py-2.5 border-t border-ink-charcoal/10 space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <Chip active={optimize} onClick={onToggleOptimize} icon={Sparkles} label={t('dayMap.optimize')} />
        {optimize && (
          <>
            <Chip
              active={objective === 'times'}
              onClick={() => onPickObjective('times')}
              icon={Clock}
              label={t('dayMap.respectTimes')}
            />
            <Chip
              active={objective === 'shortest'}
              onClick={() => onPickObjective('shortest')}
              icon={Route}
              label={t('dayMap.minimize')}
            />
            <Chip active={locksOn} onClick={onToggleLocks} icon={Lock} label={t('dayMap.locks')} />
          </>
        )}
      </div>

      {plan && (
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-xs text-ink-deep/60 flex-1 min-w-0">
            {plan.changed
              ? t('dayMap.savings', { km: plan.savedKm, min: plan.savedMinutes })
              : t('dayMap.alreadyOptimal')}
          </p>
          {plan.changed && (applied ? (
            <Button size="sm" variant="outline" onClick={onReset}>{t('dayMap.reset')}</Button>
          ) : (
            <Button size="sm" onClick={onApply}>{t('dayMap.apply')}</Button>
          ))}
        </div>
      )}

      {applied && <p className="text-[11px] text-ink-deep/45">{t('dayMap.previewNote')}</p>}
    </div>
  );
}