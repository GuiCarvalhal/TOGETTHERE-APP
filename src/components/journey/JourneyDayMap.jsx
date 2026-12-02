import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';
import JourneyMapPanel from '@/components/journey/JourneyMapPanel';
import DayMapCanvas from '@/components/agent/DayMapCanvas';
import DayMapControls from '@/components/agent/DayMapControls';
import DayStopList from '@/components/journey/DayStopList';
import DayMapLegend from '@/components/journey/DayMapLegend';
import {
  buildDayMaps, optimizeDayStops, dayTotals, reorderStops, resolveActiveDayKey, stopNumberMap, UNSCHEDULED,
} from '@/lib/dayMap';
import { OVERLAY_VIEWPORT_CLASS } from '@/lib/overlayViewport';
import { useI18n } from '@/lib/i18n';

// ── Map by day, INSIDE the journey route map ────────────────────────────────
// The journey map's own surface, split by day: a chip strip (All days · Day 1 ·
// Day 2 …), the selected day's numbered stops joined by that day's route line,
// a compact stats strip and the optimization controls. Everything happens in
// the same panel the map toggle already opens — no navigation, no second map
// entry point, and the itinerary's own times are never touched.
//
// The model is pure (@/lib/dayMap): this component owns only the selection, the
// optimization preview and the hand-off to the timeline — a pin tap reports its
// segment id upward so the journey card can be highlighted and scrolled to,
// which is what keeps map and list in sync on a phone.
const ALL = '__all__';

function Stat({ label, value }) {
  return (
    <div className="min-w-0 px-2.5 py-1.5">
      <p className="tt-label text-[10px] text-ink-deep/40 truncate">{label}</p>
      <p className="text-[12px] font-semibold text-ink-deep truncate">{value}</p>
    </div>
  );
}

// A day chip IS the day's colour: the dot when idle, the whole chip when
// selected — so the chip, the trajectory and the pins always read as one day.
function Chip({ active, color, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      style={active && color ? { backgroundColor: color, borderColor: color } : undefined}
      className={`shrink-0 inline-flex items-center gap-1.5 pl-2 pr-2.5 py-1.5 rounded-full text-xs font-semibold min-h-[36px] border transition-colors ${active ? (color ? 'text-cream' : 'bg-terra text-cream border-terra') : 'bg-foreground/5 text-foreground/65 border-transparent hover:text-foreground'}`}
    >
      {color && !active && <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} aria-hidden />}
      {children}
    </button>
  );
}

export default function JourneyDayMap({
  items = [], gatheringId, tzMap = {},
  routeLegs = {}, routesLoading = false, routesStale = false, itemsPending = 0,
  highlightItemId = null, onToggleFullscreen, onFocusItem, onViewChange,
  className = '', heightClass, fullscreen = false,
}) {
  const { t, fmt } = useI18n();
  const days = useMemo(() => buildDayMaps(items, { tzMap }), [items, tzMap]);

  const [selectedKey, setSelectedKey] = useState(ALL);
  const [optimize, setOptimize] = useState(false);
  const [objective, setObjective] = useState('shortest');
  const [locksOn, setLocksOn] = useState(false);
  const [lockedIds, setLockedIds] = useState([]);
  const [appliedOrder, setAppliedOrder] = useState(null);
  const [activeStopId, setActiveStopId] = useState(null);

  // The selection is DERIVED every render: a day that disappears after a
  // refresh falls back to the first day instead of leaving the map empty.
  const activeKey = selectedKey === ALL ? ALL : resolveActiveDayKey(days, selectedKey);
  const day = activeKey === ALL ? null : (days.find((d) => d.key === activeKey) || null);

  const baseStops = day?.stops || [];
  const plan = optimize ? optimizeDayStops(baseStops, { objective, lockedIds }) : null;
  const displayStops = appliedOrder && appliedOrder.length ? reorderStops(baseStops, appliedOrder) : baseStops;
  const totals = dayTotals(displayStops);
  // One highlighted stop for both directions (pin → card, card → pin). A stale
  // id from another day is ignored, so switching days never dims every pin.
  const inDay = (id) => !!id && displayStops.some((s) => s.itemId === id);
  const highlightId = inDay(highlightItemId) ? highlightItemId : (inDay(activeStopId) ? activeStopId : null);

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
  // A pin (or a stop row) selects its segment: highlight it on the map and ask
  // the timeline to bring the matching card into view.
  const selectStop = (id) => {
    setActiveStopId(id);
    onFocusItem?.(id);
  };

  // Report the day currently on screen upward: the timeline numbers its cards
  // from these stops (so card and pin always agree) and the fullscreen layer
  // shows the same subset. Notified only when the day or its order changes —
  // the fingerprint keeps a 25s data poll from re-rendering the page.
  const viewFingerprint = day ? `${day.key}|${displayStops.map((s) => `${s.itemId}:${s.seq}`).join(',')}` : 'all';
  const notifyRef = useRef(onViewChange);
  notifyRef.current = onViewChange;
  const dayItemsRef = useRef(null);
  dayItemsRef.current = day ? day.items : null;
  const stopsRef = useRef(displayStops);
  stopsRef.current = displayStops;
  useEffect(() => {
    notifyRef.current?.(dayItemsRef.current
      ? { items: dayItemsRef.current, numbers: stopNumberMap(stopsRef.current) }
      : { items: null, numbers: null });
  }, [viewFingerprint]);

  const chips = days.length > 0 && (
    <div className="flex items-center gap-1.5 overflow-x-auto tt-no-scrollbar border-b border-ink-charcoal/10 px-2 py-1.5" role="group" aria-label={t('dayMap.daysLabel')}>
      <Chip active={activeKey === ALL} onClick={() => pickDay(ALL)}>{t('dayMap.allDays')}</Chip>
      {days.map((d) => (
        <Chip key={d.key} active={d.key === activeKey} color={d.color} onClick={() => pickDay(d.key)}>
          {d.key === UNSCHEDULED ? t('dayMap.unscheduled') : t('dayMap.day', { n: d.index + 1 })}
          {d.key !== UNSCHEDULED && <span className="font-normal opacity-90">{fmt.formatDate(d.key)}</span>}
        </Chip>
      ))}
    </div>
  );

  const unmappedNote = day && day.unmapped.length > 0 && (
    <p className="px-3 py-1.5 text-[11px] text-ink-deep/55 border-t border-ink-charcoal/10 flex items-start gap-1.5">
      <MapPin className="w-3 h-3 shrink-0 mt-0.5" />
      <span className="min-w-0 truncate">
        {t('dayMap.unmapped', { count: day.unmapped.length })} — {day.unmapped.map((u) => u.title).filter(Boolean).join(', ')}
      </span>
    </p>
  );

  // A day whose stops have no coordinates yet: the chips stay usable, the panel
  // says what is missing instead of drawing an empty map.
  if (day && displayStops.length === 0) {
    return (
      <div className={`relative flex flex-col overflow-hidden rounded-2xl border border-ink-charcoal/15 bg-card ${className}`}>
        {chips}
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center px-6 py-8 text-center">
          <MapPin className="w-6 h-6 text-terra/40 mb-2" />
          <p className="text-sm font-semibold text-ink-deep">{t('dayMap.emptyDayTitle')}</p>
          <p className="text-xs text-ink-deep/55 mt-1">{t('dayMap.emptyDayBody')}</p>
        </div>
        {unmappedNote}
      </div>
    );
  }

  const footer = day && (
    <>
      <div className="grid grid-cols-3 divide-x divide-ink-charcoal/10 border-t border-ink-charcoal/10">
        <Stat label={t('dayMap.stopsLabel')} value={t('dayMap.stops', { count: displayStops.length })} />
        <Stat label={t('dayMap.areaLabel')} value={day.area || '—'} />
        <Stat
          label={t('dayMap.travelLabel')}
          value={displayStops.length > 1 ? `${totals.distanceKm} km · ${totals.minutes} min` : '—'}
        />
      </div>
      {unmappedNote}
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
      {/* Only while locks are on: the stop rows are where a lock is placed.
          Capped and self-scrolling, so the map and the stats stay in view. */}
      {optimize && locksOn && displayStops.length > 0 && (
        <div className="max-h-[9.5rem] overflow-y-auto overscroll-contain border-t border-ink-charcoal/10">
          <DayStopList
            stops={displayStops}
            color={day.color}
            activeStopId={highlightId}
            onSelect={selectStop}
            gatheringId={gatheringId}
            tzMap={tzMap}
            locksOn
            lockedIds={lockedIds}
            onToggleLock={toggleLock}
          />
        </div>
      )}
    </>
  );

  return (
    <JourneyMapPanel
      items={day ? day.items : items}
      gatheringId={gatheringId}
      itemsPending={day ? 0 : itemsPending}
      routeLegs={day ? {} : routeLegs}
      routesLoading={day ? false : routesLoading}
      routesStale={day ? false : routesStale}
      highlightItemId={highlightId}
      onToggleFullscreen={onToggleFullscreen}
      fullscreen={fullscreen}
      className={className}
      heightClass={heightClass}
      dayBar={chips}
      footer={footer}
      renderMap={day ? ({ heightClass: hc }) => (
        <DayMapCanvas
          day={day}
          stops={displayStops}
          activeStopId={highlightId}
          onSelectStop={selectStop}
          overlay={<DayMapLegend days={days} activeKey={activeKey} />}
          className={`${hc || OVERLAY_VIEWPORT_CLASS} w-full`}
        />
      ) : null}
    />
  );
}