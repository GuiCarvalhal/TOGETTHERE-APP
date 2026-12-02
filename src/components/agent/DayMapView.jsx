import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Map as MapIcon, MapPin, Compass, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import EmptyState from '@/components/tt/EmptyState';
import DayMapCanvas from '@/components/agent/DayMapCanvas';
import DayStopList from '@/components/agent/DayStopList';
import DayMapControls from '@/components/agent/DayMapControls';
import { buildDayMaps, optimizeDayStops, dayTotals, reorderStops, resolveActiveDayKey, UNSCHEDULED } from '@/lib/dayMap';
import { useItemStartTzMap } from '@/lib/useItemPlace';
import { useJourneyItemCoords, augmentItemsWithCoords } from '@/lib/useJourneyItemCoords';
import { markJourneyDay } from '@/lib/journeyScrollTarget';
import { useI18n } from '@/lib/i18n';

// ── Map by day ──────────────────────────────────────────────────────────────
// Agente's planning map: one day at a time, its own colour, numbered stops in
// itinerary order, a route line through them, and an optional optimized order
// shown as a preview. The model lives in @/lib/dayMap (pure + tested); this
// component owns only the selection, the optimization preview state and the
// handoff back to the Journey timeline.
//
// Selection is DERIVED (activeKey) rather than stored-and-synced, so a day that
// disappears after a refresh can never leave the page pointing at nothing.
function Stat({ label, value }) {
  return (
    <div className="min-w-0 px-3 py-2">
      <p className="tt-label text-ink-deep/40">{label}</p>
      <p className="text-sm font-semibold text-ink-deep truncate">{value}</p>
    </div>
  );
}

export default function DayMapView({ items = [], gatheringId, destName = '', initialDay = '' }) {
  const { t, fmt } = useI18n();
  const navigate = useNavigate();
  const tzMap = useItemStartTzMap(items);
  // Most legacy items carry only free-text locations: resolve them lazily with
  // the same shared engine the route map uses, then batch the swap in one
  // render so pins never flicker one by one.
  const { coords, pending } = useJourneyItemCoords(items, destName);
  const resolved = pending > 0 ? items : augmentItemsWithCoords(items, coords);
  const days = useMemo(() => buildDayMaps(resolved, { tzMap }), [resolved, tzMap]);

  const [selectedKey, setSelectedKey] = useState(initialDay || '');
  const [optimize, setOptimize] = useState(false);
  const [objective, setObjective] = useState('shortest');
  const [locksOn, setLocksOn] = useState(false);
  const [lockedIds, setLockedIds] = useState([]);
  const [appliedOrder, setAppliedOrder] = useState(null);
  const [activeStopId, setActiveStopId] = useState(null);

  const activeKey = resolveActiveDayKey(days, selectedKey);
  const day = days.find((d) => d.key === activeKey) || null;
  const baseStops = day?.stops || [];
  const plan = optimize ? optimizeDayStops(baseStops, { objective, lockedIds }) : null;
  const displayStops = appliedOrder && appliedOrder.length ? reorderStops(baseStops, appliedOrder) : baseStops;
  const totals = dayTotals(displayStops);
  const dayLabel = !day ? '' : day.key === UNSCHEDULED
    ? t('dayMap.unscheduled')
    : `${t('dayMap.day', { n: day.index + 1 })} · ${fmt.formatDate(day.key)}`;

  const pickDay = (key) => {
    setSelectedKey(key);
    setAppliedOrder(null);
    setActiveStopId(null);
  };
  const toggleOptimize = () => { setOptimize((v) => !v); setAppliedOrder(null); };
  const pickObjective = (o) => { setObjective(o); setAppliedOrder(null); };
  const toggleLocks = () => {
    const next = !locksOn;
    setLocksOn(next);
    if (!next) setLockedIds([]);
    setAppliedOrder(null);
  };
  const toggleLock = (id) => {
    setLockedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    setAppliedOrder(null);
  };
  const openInJourney = () => {
    if (day?.key && day.key !== UNSCHEDULED) markJourneyDay(day.key);
    navigate(`/gathering/${gatheringId}/journey`);
  };

  if (!days.length) {
    return (
      <EmptyState
        icon={MapIcon}
        title={t('dayMap.emptyTitle')}
        body={t('dayMap.emptyBody')}
        action={(
          <Button onClick={() => navigate(`/gathering/${gatheringId}/journey/new`)}>
            <Compass /> {t('journey.addFirstSegment')}
          </Button>
        )}
      />
    );
  }

  return (
    <div className="space-y-3">
      {/* Day chips — one horizontal strip, scrolled by the user, never the page. */}
      <div className="overflow-x-auto tt-no-scrollbar">
        <div className="flex gap-1.5 w-max py-0.5">
          {days.map((d) => {
            const active = d.key === activeKey;
            return (
              <button
                key={d.key}
                type="button"
                onClick={() => pickDay(d.key)}
                aria-pressed={active}
                className={`shrink-0 inline-flex items-center gap-1.5 pl-2 pr-3 py-1.5 rounded-full text-xs font-semibold min-h-[36px] border transition-colors ${active ? 'bg-card text-ink-deep border-ink-charcoal/30' : 'bg-foreground/5 text-foreground/65 border-transparent hover:text-foreground'}`}
              >
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: d.color }} aria-hidden />
                {d.key === UNSCHEDULED ? t('dayMap.unscheduled') : t('dayMap.day', { n: d.index + 1 })}
                {d.key !== UNSCHEDULED && (
                  <span className="font-normal text-ink-deep/50">{fmt.formatDate(d.key)}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {day && (
        <div className="tt-card overflow-hidden">
          <div className="flex items-center gap-2 px-3 pt-3">
            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: day.color }} aria-hidden />
            <p className="text-sm font-semibold text-ink-deep flex-1 min-w-0 truncate">{dayLabel}</p>
            <Button
              size="sm"
              variant="outline"
              className="shrink-0"
              aria-label={t('dayMap.openJourney')}
              onClick={openInJourney}
            >
              <Compass />
              <span className="hidden sm:inline">{t('dayMap.openJourney')}</span>
            </Button>
          </div>

          {pending > 0 && (
            <p className="px-3 pt-2 text-[11px] text-ink-deep/50 flex items-center gap-1.5">
              <Loader2 className="w-3 h-3 animate-spin" /> {t('dayMap.locating')}
            </p>
          )}

          {displayStops.length > 0 ? (
            <DayMapCanvas
              day={day}
              stops={displayStops}
              activeStopId={activeStopId}
              onSelectStop={setActiveStopId}
              className="h-[38vh] min-h-[240px] max-h-[420px] mt-3"
            />
          ) : (
            <div className="px-4 py-7 text-center">
              <MapPin className="w-6 h-6 text-terra/40 mx-auto mb-2" />
              <p className="text-sm font-semibold text-ink-deep">{t('dayMap.emptyDayTitle')}</p>
              <p className="text-xs text-ink-deep/55 mt-1">{t('dayMap.emptyDayBody')}</p>
            </div>
          )}

          <div className="grid grid-cols-3 divide-x divide-ink-charcoal/10 border-t border-ink-charcoal/10">
            <Stat label={t('dayMap.stopsLabel')} value={t('dayMap.stops', { count: displayStops.length })} />
            <Stat label={t('dayMap.areaLabel')} value={day.area || '—'} />
            <Stat
              label={t('dayMap.travelLabel')}
              value={displayStops.length > 1 ? `${totals.distanceKm} km · ${totals.minutes} min` : '—'}
            />
          </div>

          {day.unmapped.length > 0 && (
            <p className="px-3 py-2 text-[11px] text-ink-deep/55 border-t border-ink-charcoal/10 flex items-start gap-1.5">
              <MapPin className="w-3 h-3 shrink-0 mt-0.5" />
              {t('dayMap.unmapped', { count: day.unmapped.length })} — {day.unmapped.map((u) => u.title).filter(Boolean).join(', ')}
            </p>
          )}

          {baseStops.length > 0 && (
            <DayMapControls
              optimize={optimize}
              objective={objective}
              locksOn={locksOn}
              plan={plan}
              applied={!!appliedOrder}
              onToggleOptimize={toggleOptimize}
              onPickObjective={pickObjective}
              onToggleLocks={toggleLocks}
              onApply={() => plan && setAppliedOrder(plan.order)}
              onReset={() => setAppliedOrder(null)}
            />
          )}

          {/* The day's stops behave as a sheet under the map: it scrolls on
              its own on a phone, so the map and the stats stay in view. */}
          <div className="max-h-[42vh] overflow-y-auto overscroll-contain border-t border-ink-charcoal/10">
            <DayStopList
              stops={displayStops}
              color={day.color}
              activeStopId={activeStopId}
              onSelect={setActiveStopId}
              gatheringId={gatheringId}
              tzMap={tzMap}
              locksOn={locksOn && optimize}
              lockedIds={lockedIds}
              onToggleLock={toggleLock}
            />
          </div>
        </div>
      )}
    </div>
  );
}