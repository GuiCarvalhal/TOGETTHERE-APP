import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MapPin, X, ChevronDown, ChevronUp } from 'lucide-react';
import JourneyMapPanel from '@/components/journey/JourneyMapPanel';
import JourneyRouteMap from '@/components/journey/JourneyRouteMap';
import DayMapCanvas from '@/components/agent/DayMapCanvas';
import DayMapControls from '@/components/agent/DayMapControls';
import DayStopList from '@/components/journey/DayStopList';
import {
  buildDayMaps, optimizeDayStops, dayTotals, reorderStops, resolveActiveDayKey, stopNumberMap, UNSCHEDULED,
} from '@/lib/dayMap';
import { OVERLAY_VIEWPORT_CLASS } from '@/lib/overlayViewport';
import { useI18n } from '@/lib/i18n';

// ── Map by day, inside the journey map ──────────────────────────────────────
// The journey map's own surface, split by day: a day menu (All days · Day 1 ·
// Day 2 …), the selected day's numbered stops joined by that day's route line,
// a compact stats strip and the optimization controls. No navigation, no second
// map entry point, and the itinerary's own times are never touched.
//
// TWO LAYOUTS, one behaviour:
//  · panel  (desktop side column): chips on top, map in the middle, stats and
//    controls in a footer strip — the map sits inside the page.
//  · floating (phone, full screen): the MAP IS THE PAGE. Chips, legend and the
//    stop sheet float OVER it as safe-area-aware overlays, so the map keeps the
//    whole screen instead of living in a window.
// Selection, colours, ordering and optimization are identical in both.
//
// The model is pure (@/lib/dayMap): this component owns only the selection, the
// optimization preview and the hand-off to the timeline — a pin tap reports its
// segment id upward so the journey card can be highlighted and scrolled to.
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
  // Every day button wears its day's colour even when idle: the buttons ARE the
  // map's day legend (label, border and dot in the day colour; filled when
  // selected), so there is no second, purely informational row of days.
  const style = color
    ? (active ? { backgroundColor: color, borderColor: color } : { borderColor: `${color}59`, color })
    : undefined;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      style={style}
      className={`shrink-0 inline-flex items-center gap-1.5 pl-2 pr-2.5 py-1.5 rounded-full text-xs font-semibold min-h-[36px] border transition-colors ${active ? (color ? 'text-cream' : 'bg-terra text-cream border-terra') : (color ? 'bg-card' : 'bg-foreground/5 text-foreground/65 border-transparent hover:text-foreground')}`}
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
  onRefreshRoutes, refreshingRoutes = false,
  className = '', heightClass, fullscreen = false,
  floating = false, onClose,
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
  const [sheetOpen, setSheetOpen] = useState(true);
  const sheetRef = useRef(null);

  // The selection is DERIVED every render: a day that disappears after a
  // refresh falls back to the first day instead of leaving the map empty.
  const activeKey = selectedKey === ALL ? ALL : resolveActiveDayKey(days, selectedKey);
  const day = activeKey === ALL ? null : (days.find((d) => d.key === activeKey) || null);

  const baseStops = day?.stops || [];
  const plan = optimize ? optimizeDayStops(baseStops, { objective, lockedIds }) : null;
  const displayStops = appliedOrder && appliedOrder.length ? reorderStops(baseStops, appliedOrder) : baseStops;
  const totals = dayTotals(displayStops);
  // One highlighted stop for both directions (pin → list, list → pin). A stale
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
  // A pin (or a stop row) selects its segment. In the page layout it also asks
  // the timeline to bring the matching card into view; in the full-screen
  // layout the timeline is behind the map, so the stop sheet is the list and it
  // is scrolled to instead (below).
  const selectStop = (id) => {
    setActiveStopId(id);
    if (!floating) onFocusItem?.(id);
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

  // Full-screen only: reveal the row of the stop whose pin was tapped.
  useEffect(() => {
    if (!floating || !activeStopId) return;
    const row = sheetRef.current?.querySelector(`[data-stop-id="${activeStopId}"]`);
    row?.scrollIntoView({ block: 'nearest' });
  }, [floating, activeStopId, displayStops.length]);

  const chipsRow = days.length > 0 && (
    <div className="flex items-center gap-1.5 overflow-x-auto tt-no-scrollbar px-2 py-1.5" role="group" aria-label={t('dayMap.daysLabel')}>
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

  const statsRow = day && (
    <div className="grid grid-cols-3 divide-x divide-ink-charcoal/10 border-t border-ink-charcoal/10">
      <Stat label={t('dayMap.stopsLabel')} value={t('dayMap.stops', { count: displayStops.length })} />
      <Stat label={t('dayMap.areaLabel')} value={day.area || '—'} />
      <Stat
        label={t('dayMap.travelLabel')}
        value={displayStops.length > 1 ? `${totals.distanceKm} km · ${totals.minutes} min` : '—'}
      />
    </div>
  );

  const controlsBlock = day && baseStops.length > 0 && (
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
  );

  const stopList = day && displayStops.length > 0 && (
    <DayStopList
      stops={displayStops}
      color={day.color}
      activeStopId={highlightId}
      onSelect={selectStop}
      gatheringId={gatheringId}
      tzMap={tzMap}
      locksOn={locksOn && optimize}
      lockedIds={lockedIds}
      onToggleLock={toggleLock}
    />
  );

  // ── Full-screen (phone): the map fills the screen, everything else floats ──
  if (floating) {
    return (
      <div className="relative h-full w-full overflow-hidden bg-cream-pale">
        <div className="absolute inset-0">
          {day ? (
            <DayMapCanvas
              day={day}
              stops={displayStops}
              activeStopId={highlightId}
              onSelectStop={selectStop}
              gestureHandling="greedy"
              // Keep every pin clear of the floating chrome: the day menu above,
              // and the sheet below (which shrinks to its header when collapsed,
              // letting the camera breathe).
              fitPadding={{
                top: 132,
                right: 24,
                bottom: (sheetOpen ? Math.round((typeof window !== 'undefined' ? window.innerHeight : 700) * 0.42) + 56 : 56) + 16,
                left: 24,
              }}
              className="h-full w-full"
            />
          ) : (
            <JourneyRouteMap
              bare
              items={items}
              gatheringId={gatheringId}
              routeLegs={routeLegs}
              heightClass="h-full w-full"
              highlightItemId={highlightItemId}
            />
          )}
        </div>

        {/* Day menu over the map, below the notch. */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 tt-safe-top">
          <div className="flex items-start gap-2 px-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              aria-label={t('toolbar.exitFullscreenMap')}
              title={t('toolbar.exitFullscreenMap')}
              className="pointer-events-auto shrink-0 inline-flex items-center justify-center w-10 h-10 rounded-full bg-card text-ink-deep border border-ink-charcoal/20 active:scale-95 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          {chipsRow && (
            <div className="pointer-events-auto mx-2.5 mt-1.5 rounded-full border border-ink-charcoal/20 bg-card/95 overflow-hidden">
              {chipsRow}
            </div>
          )}
        </div>

        {/* Selected day sheet over the map: collapsible, never taller than the
            lower half, so the map's key content stays visible. */}
        {day && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 tt-safe-bottom px-2.5 pb-2.5">
            <div className="pointer-events-auto overflow-hidden rounded-2xl border border-ink-charcoal/15 bg-card/95">
              <button
                type="button"
                onClick={() => setSheetOpen((v) => !v)}
                aria-expanded={sheetOpen}
                className="w-full flex items-center gap-2 px-3 py-2.5 text-left"
              >
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: day.color }} aria-hidden />
                <span className="min-w-0 truncate text-sm font-semibold text-ink-deep">
                  {day.key === UNSCHEDULED
                    ? t('dayMap.unscheduled')
                    : `${t('dayMap.day', { n: day.index + 1 })} · ${fmt.formatDate(day.key)}`}
                </span>
                <span className="ml-auto shrink-0 text-ink-deep/50">
                  {sheetOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                </span>
              </button>
              {sheetOpen && (
                <div ref={sheetRef} className="max-h-[42vh] overflow-y-auto overscroll-contain">
                  {statsRow}
                  {unmappedNote}
                  {displayStops.length === 0 ? (
                    <p className="px-4 py-5 text-center text-xs text-ink-deep/55">{t('dayMap.emptyDayBody')}</p>
                  ) : (
                    <>
                      {controlsBlock}
                      {stopList && <div className="border-t border-ink-charcoal/10">{stopList}</div>}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // A day whose stops have no coordinates yet: the chips stay usable, the panel
  // says what is missing instead of drawing an empty map.
  if (day && displayStops.length === 0) {
    return (
      <div className={`relative flex flex-col overflow-hidden rounded-2xl border border-ink-charcoal/15 bg-card ${className}`}>
        <div className="shrink-0 border-b border-ink-charcoal/10">{chipsRow}</div>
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
      {statsRow}
      {unmappedNote}
      {controlsBlock}
      {/* Only while locks are on: the stop rows are where a lock is placed.
          Capped and self-scrolling, so the map and the stats stay in view. */}
      {locksOn && optimize && stopList && (
        <div className="max-h-[9.5rem] overflow-y-auto overscroll-contain border-t border-ink-charcoal/10">
          {stopList}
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
      onRefreshRoutes={onRefreshRoutes}
      refreshingRoutes={refreshingRoutes}
      fullscreen={fullscreen}
      className={className}
      heightClass={heightClass}
      dayBar={chipsRow && <div className="shrink-0 border-b border-ink-charcoal/10">{chipsRow}</div>}
      footer={footer}
      renderMap={day ? ({ heightClass: hc }) => (
        <DayMapCanvas
          day={day}
          stops={displayStops}
          activeStopId={highlightId}
          onSelectStop={selectStop}
          className={`${hc || OVERLAY_VIEWPORT_CLASS} w-full`}
        />
      ) : null}
    />
  );
}