import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import usePolling from '@/hooks/usePolling';
import { useViewPrefs } from '@/hooks/useViewPrefs';
import { useGathering } from '@/lib/gatheringContext';
import { base44 } from '@/api/base44Client';
import { JOURNEY_TYPES, canAddJourney, canEditJourneyItem, journeyViewerForcedPrefs, itemParticipantUserIds, filterJourneyByMembers, eligibleRosterMembers } from '@/lib/gatheringHelpers';
import { tzDateKey } from '@/lib/formatPlaceTime';
import { Timeline } from '@/components/tt/Timeline';
import { useItemStartTzMap } from '@/lib/useItemPlace';
import JourneyCard from '@/components/tt/cards/JourneyCard';
import JourneyDayHeader from '@/components/journey/JourneyDayHeader';
import JourneyLegRow from '@/components/journey/JourneyLegRow';
import JourneyDayMap from '@/components/journey/JourneyDayMap';
import JourneyAgenda from '@/components/journey/JourneyAgenda';
import { invalidateHomeShell } from '@/lib/homeShellCache';
import { consumeJourneyDay, consumeJourneyReturn, FROM_JOURNEY_STATE, pickLandingDay, todayKeyInTz } from '@/lib/journeyScrollTarget';
import FullscreenMapLayer from '@/components/journey/FullscreenMapLayer';
import JourneyMapFullscreen from '@/components/journey/JourneyMapFullscreen';
import JourneyExtensionCard from '@/components/journey/JourneyExtensionCard';
import DayAgentButton from '@/components/journey/DayAgentButton';
import { useDeviceLayout } from '@/hooks/useDeviceLayout';
import { useStickyBarHeight, deskTopOffset, deskPanelHeight } from '@/hooks/useStickyBarHeight';
import useJourneyRoutes from '@/hooks/useJourneyRoutes';
import { legKey } from '@/lib/journeyDistance';
import { itemRouteNumbers, mapRouteLegs } from '@/lib/journeyMap';
import { useJourneyItemCoords, augmentItemsWithCoords } from '@/lib/useJourneyItemCoords';
import { useOfflineJourneyCache } from '@/lib/useOfflineSync';
import PageToolbar from '@/components/tt/PageToolbar';
import FilterChips from '@/components/tt/FilterChips';
import ViewerMemberFilter from '@/components/tt/ViewerMemberFilter';
import { Button } from '@/components/ui/button';
import { Compass, Plus, Inbox, Lightbulb } from 'lucide-react';
import Skeleton from '@/components/tt/Skeleton';
import EmptyState from '@/components/tt/EmptyState';
import { useI18n } from '@/lib/i18n';
import { journeyIcon } from '@/lib/journeyIcons';
import { activeRecords } from '@/lib/softDelete';
import useRecentlyDeleted from '@/hooks/useRecentlyDeleted';
import RecentlyDeletedRow from '@/components/tt/RecentlyDeletedRow';
import RecentlyDeletedSheet from '@/components/tt/RecentlyDeletedSheet';
import { useToast } from '@/components/ui/use-toast';
const TYPE_COLOR = Object.fromEntries(JOURNEY_TYPES.map((t) => [t.key, t.color]));
const TYPE_FILTER_KEYS = [{ key: 'all', tk: 'common.all' }, ...JOURNEY_TYPES.map((t) => ({ key: t.key, tk: `journeyTypes.${t.key}` }))];

function dayKey(d, tz) { return d ? tzDateKey(d, tz) : 'unscheduled'; }

const EMPTY_SET = new Set();

// Per-item participants as member objects — maps the shared
// itemParticipantUserIds helper (same logic drives card avatars and the
// viewer member filter, so they never disagree).
function itemParticipants(item, memberById) {
  return itemParticipantUserIds(item).map((uid) => memberById[uid]).filter(Boolean);
}

export default function GatheringJourney() {
  const { t } = useI18n();
  const { gatheringId, gathering, members, currentMember, role, setFab } = useGathering();
  const TYPE_FILTER_OPTIONS = TYPE_FILTER_KEYS.map((o) => ({ key: o.key, label: t(o.tk) }));
  const { scope, setScope, images, mapOpen, setMapOpen, ready: prefsReady } = useViewPrefs(gatheringId);
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  // Which gathering the items in state belong to. The route element is reused
  // when the user opens another gathering, so the landing effect must never act
  // on the previous gathering's list during the switch.
  const itemsGatheringRef = useRef(null);
  const [error, setError] = useState(null);
  const [typeFilter, setTypeFilter] = useState('all');
  // Segment the list must land on, when the user is coming back from one (or
  // asked to open this journey from one). Read ONCE on mount: it is consumed
  // here, so any later visit through normal navigation lands on today.
  const [returnItemId] = useState(() => consumeJourneyReturn());
  // Desktop only: the segment hovered in the list, highlighted in place on the
  // route map (never a zoom/fit change — the overview stays put). Phones and
  // portrait tablets have no hover, so it stays null there.
  const [hoverId, setHoverId] = useState(null);
  // Phone / portrait tablet: the map is opened as a FULL-SCREEN layer over the
  // journey (the map is the surface, the day menu and stop sheet float on it).
  // It is a session state, not the persisted map preference: closing it always
  // returns to the itinerary, so a reload never lands on a map.
  const [mapLayerOpen, setMapLayerOpen] = useState(false);
  // What the route map is showing right now: null = all days, or the one day
  // picked on its chips, with that day's stop numbers. The map reports it, so
  // the timeline numbers its cards from the very same list — a card and its pin
  // can never disagree, and the fullscreen layer shows the same subset.
  const [mapView, setMapView] = useState({ items: null, numbers: null });
  // Route map expanded to the whole content area: the slim app bar and the page
  // toolbar stay in place, the map fills everything below them (over the
  // floating bottom tab bar). The same control on the map collapses it again.
  const [mapFull, setMapFull] = useState(false);
  // Calendar view: the itinerary drawn on an hour axis, one column per day.
  // One surface at a time — opening the calendar closes the map, and opening
  // the map closes the calendar.
  const [agendaOpen, setAgendaOpen] = useState(false);
  // Full screen map also collapses the gathering's cover header, so the map
  // owns every pixel below the app bar. Restored when the map shrinks back.
  const { setCompactHeader } = useOutletContext() || {};
  useEffect(() => {
    if (!setCompactHeader) return undefined;
    setCompactHeader(mapFull);
    return () => setCompactHeader(false);
  }, [mapFull, setCompactHeader]);
  const layout = useDeviceLayout();
  const isDesktop = layout === 'desktop';
  // Measured height of the pinned toolbar, so the desktop map layer pins with
  // the exact same offset — toolbar + map read as one fixed block and the map
  // never scrolls itself.
  // Measured on every layout: the desktop panels pin to it, and the calendar
  // uses it to size itself to the band under the toolbar on phones too.
  const barH = useStickyBarHeight();
  const isViewer = role === 'viewer';
  // Viewers get forced Group scope, map OFF, images ON — the map/images
  // toggles are hidden but the effective values still drive the content
  // underneath (no stale map overlay, images always on).
  const forced = isViewer ? journeyViewerForcedPrefs() : null;
  const effectiveScope = forced ? forced.scope : scope;
  const effectiveMapOpen = forced ? forced.mapOpen : mapOpen;
  const effectiveImages = forced ? forced.images : images;

  // Viewer member filter: in-memory off-ids keyed by gatheringId. A new
  // gathering starts with an empty off-set (all ON) — no reset render race.
  // New participating members default ON (not in the off-set); removed members
  // simply don't match (not in the active roster). No backend writes, no
  // shared Mine/Group pref changes.
  const [viewerOffByKey, setViewerOffByKey] = useState({});
  const viewerOff = viewerOffByKey[gatheringId] || EMPTY_SET;
  const toggleViewerOff = (uid) => {
    const cur = viewerOffByKey[gatheringId] || new Set();
    const next = new Set(cur);
    if (next.has(uid)) next.delete(uid); else next.add(uid);
    setViewerOffByKey({ ...viewerOffByKey, [gatheringId]: next });
  };

  async function load(silent) {
    if (!silent) { setLoading(true); setError(null); }
    try {
      const data = await base44.entities.JourneyItem.filter({ gathering_id: gatheringId });
      data.sort((a, b) => new Date(a.start_datetime || 0) - new Date(b.start_datetime || 0));
      // Soft-deleted segments moved to Recently deleted never reach the list,
      // map, day totals or summaries.
      itemsGatheringRef.current = gatheringId;
      setItems(activeRecords(data));
    } catch (e) {
      if (!silent) setError(e);
    } finally { if (!silent) setLoading(false); }
  }
  useEffect(() => { load(); }, [gatheringId]);
  usePolling(() => load(true), 25000);

  // Recoverable deletes: soft-deleted segments stay restorable for 30 days.
  // The queries above never return them, so a restore simply reappears in its
  // original date group on the next load.
  const deleted = useRecentlyDeleted('JourneyItem', gatheringId);
  const [deletedOpen, setDeletedOpen] = useState(false);
  const [restoringId, setRestoringId] = useState(null);
  const { toast } = useToast();

  // An Undo fired on the detail page (its toast survives the navigation back
  // here) asks this list to refresh immediately instead of waiting for polling.
  useEffect(() => {
    const onRestored = () => { load(true); deleted.reload(); };
    window.addEventListener('tt-journey-restored', onRestored);
    return () => window.removeEventListener('tt-journey-restored', onRestored);
  }, [deleted.reload]);

  async function restoreItem(it) {
    setRestoringId(it.id);
    try {
      const res = await base44.functions.invoke('restoreJourneyItem', { gathering_id: gatheringId, item_id: it.id });
      const data = res?.data || res;
      if (data?.error) throw { message: data.error };
      // A restored segment can become Home's NOW again: drop the cached shell so
      // Home repaints from a fresh payload instead of a stale one.
      invalidateHomeShell();
      await Promise.all([deleted.reload(), load(true)]);
      toast({ title: t('recentlyDeleted.restored'), description: t('recentlyDeleted.restoredDesc', { title: it.title }) });
    } catch (e) {
      const msg = e?.response?.data?.error || e?.data?.error || e?.message || t('recentlyDeleted.restoreFailed');
      toast({ variant: 'destructive', title: t('recentlyDeleted.restoreFailed'), description: msg });
    } finally {
      setRestoringId(null);
    }
  }

  // Save the FULL journey items to the offline cache after a successful load
  // (the context's journeyItems are minimal date-range projections, not the
  // complete data with notes/places/airline/attendees).
  useOfflineJourneyCache({
    userId: currentMember?.user_id,
    gatheringId, role,
    items, error, loading,
  });

  // No floating Add button on the timeline — it's a terminal rail node below.
  useEffect(() => { setFab(null); return () => setFab(null); }, [setFab]);

  const memberById = Object.fromEntries(members.map((m) => [m.user_id, m]));
  const uid = currentMember?.user_id;
  // MINE = items the signed-in user owns/created (owner_id is the item creator)
  // OR is an explicit attendee of (attendee_user_ids is the opt-in list,
  // distinct from the ACL member_user_ids which every visible item shares).
  // owner_user_id is the gathering owner (set on every item), NOT the item
  // creator, so it is intentionally not used here. GROUP = the complete
  // combined journey for all participating members (everything the user reads).
  // VIEWER = items where at least one selected member participates (ANY/OR),
  // using the shared itemParticipantUserIds helper — never member_user_ids
  // (ACL) or owner_user_id (gathering owner). All OFF => no items.
  let visibleItems;
  if (isViewer) {
    const roster = new Set(eligibleRosterMembers(members).map((m) => m.user_id));
    const selectedIds = new Set([...roster].filter((id) => !viewerOff.has(id)));
    visibleItems = filterJourneyByMembers(items, selectedIds);
  } else if (effectiveScope === 'mine') {
    visibleItems = items.filter((it) => it.owner_id === uid || (it.attendee_user_ids || []).includes(uid));
  } else {
    visibleItems = items;
  }
  // Type filter composes with scope: narrows the visible set to a single
  // journey type (or all). Feeds both the timeline entries and the route map
  // so pins and card numbers reflect exactly the filtered visible list.
  const filteredItems = typeFilter === 'all' ? visibleItems : visibleItems.filter((it) => it.type === typeFilter);
  // Runtime-only geocoding for items that lack native coords (most legacy items
  // carry only free-text location strings). Resolves lazily, only while the map
  // panel is open, via the shared engine (localStorage cache + dedupe). Never
  // writes a record — coords live in state + localStorage for the session.
  const destName = gathering?.destination_places?.[0]?.name || gathering?.destinations?.[0] || '';
  const { coords: itemCoords, pending: itemCoordsPending } = useJourneyItemCoords(
    effectiveMapOpen ? visibleItems : [], destName
  );
  // Batch: keep the native-only item set while resolving (no per-pin flicker),
  // then swap in the augmented set once resolution finishes — a single map
  // re-render with all newly-mappable pins.
  const mapItems = itemCoordsPending > 0 ? visibleItems : augmentItemsWithCoords(visibleItems, itemCoords);
  const filteredMapItems = typeFilter === 'all' ? mapItems : mapItems.filter((it) => it.type === typeFilter);
  const tzMap = useItemStartTzMap(visibleItems);
  // Expand stays (hotel) into a check-in entry at the start and a check-out
  // entry at the end — one underlying record, two timeline positions, each on
  // its correct day in chronological order. Other types stay single.
  const entries = [];
  filteredItems.forEach((it) => {
    const tz = tzMap[it.id];
    if (it.type === 'hotel' && it.start_datetime && it.end_datetime && it.start_datetime !== it.end_datetime) {
      entries.push({ key: `${it.id}-in`, leg: 'check-in', at: it.start_datetime, item: it, dayKey: dayKey(it.start_datetime, tz) });
      entries.push({ key: `${it.id}-out`, leg: 'check-out', at: it.end_datetime, item: it, dayKey: dayKey(it.end_datetime, tz) });
    } else {
      entries.push({ key: it.id, leg: null, at: it.start_datetime, item: it, dayKey: dayKey(it.start_datetime, tz) });
    }
  });
  entries.sort((a, b) => new Date(a.at || 0) - new Date(b.at || 0));
  // Driving distance + duration for each leg between CONSECUTIVE segments, plus
  // the road geometry the route map draws. Both come from ONE Directions
  // request, session-cached per leg: the rows read their own leg from it and the
  // map reads the same response's shape — never a second call. Adding, deleting,
  // reordering or moving one segment only asks Google about the legs that
  // changed; the toolbar's Refresh re-measures everything on purpose.
  const mapLegs = mapRouteLegs(filteredMapItems);
  const {
    legStates,
    routes: mapRoutes,
    loading: routesLoading,
    stale: routesStale,
    refresh: refreshRoutes,
  } = useJourneyRoutes({ entries, mapLegs, mapEnabled: effectiveMapOpen });
  const byDay = {};
  entries.forEach((e) => {
    const k = dayKey(e.at, tzMap[e.item.id]);
    (byDay[k] = byDay[k] || []).push(e);
  });
  const days = Object.keys(byDay).sort();
  // Landing position on a fresh Journey visit, in priority order:
  //  1. coming back from a segment (or "Open gathering" on one) → that segment;
  //  2. normal navigation into the journey → TODAY's day block (viewer-local);
  //  3. today is not on the list → the closest FUTURE day block;
  //  4. nothing ahead (a past-only list) → the top of the page, no scroll.
  // A day handed over by the Ideas page wins over "today" for this one visit.
  const [requestedDay] = useState(() => consumeJourneyDay());
  const targetDay = requestedDay && days.includes(requestedDay)
    ? requestedDay
    : pickLandingDay(days, todayKeyInTz());
  const targetDayRef = useRef(null);
  // One landing per gathering. A 25s poll, a filter tap or a manual scroll must
  // never pull the reader back to the anchor.
  const landedForRef = useRef(null);
  const userMovedRef = useRef(false);
  useEffect(() => {
    const markMoved = () => { userMovedRef.current = true; };
    const opts = { passive: true };
    window.addEventListener('wheel', markMoved, opts);
    window.addEventListener('touchstart', markMoved, opts);
    window.addEventListener('keydown', markMoved);
    return () => {
      window.removeEventListener('wheel', markMoved);
      window.removeEventListener('touchstart', markMoved);
      window.removeEventListener('keydown', markMoved);
    };
  }, []);
  useEffect(() => {
    if (loading) return undefined;
    // Wait for the saved view prefs: the map row lives INSIDE the pinned
    // toolbar, so landing before they hydrate would measure a toolbar that is
    // about to grow — the exact cause of the late post-load jump.
    if (!prefsReady) return undefined;
    // Never act on a previous gathering's list while a switch is loading.
    if (itemsGatheringRef.current !== gatheringId) return undefined;
    if (landedForRef.current === gatheringId) return undefined;
    // The reader already took control before the list settled: leave them be.
    if (userMovedRef.current) { landedForRef.current = gatheringId; return undefined; }
    // ── Deterministic landing ────────────────────────────────────────────────
    // Pure geometry, no inferred offsets. Two live boxes define the band the
    // pinned chrome occupies:
    //   headerBottom   = [data-app-header].getBoundingClientRect().bottom
    //   controlsBottom = [data-sticky-toolbar].getBoundingClientRect().bottom
    //                    (StickyBar: action row + filter chips + optional map row)
    //   stackBottom    = max(headerBottom, controlsBottom)
    //   targetY        = scrollY + dayHeaderRect.top - stackBottom - GAP
    // The notch inset is already inside the header's own height, so it is
    // included exactly once here — no separate env() term, and no scroll-margin.
    const GAP = window.matchMedia('(max-width: 767px)').matches ? 16 : 12;

    // The day header itself: the day block's first child is the header row
    // (JourneyDayHeader + its agent button). Returning from an item instead
    // targets that item's card.
    const dayHeaderEl = () => {
      if (returnItemId) {
        const card = document.querySelector(`[data-journey-item="${returnItemId}"]`);
        if (card) return card;
      }
      const block = targetDayRef.current;
      return block ? (block.firstElementChild || block) : null;
    };

    const stackBottom = () => {
      const headerEl = document.querySelector('[data-app-header]');
      const controlsEl = document.querySelector('[data-sticky-toolbar]');
      const headerBottom = headerEl ? headerEl.getBoundingClientRect().bottom : 0;
      if (!controlsEl) return headerBottom;
      const r = controlsEl.getBoundingClientRect();
      // Pinned under the header → its own bottom edge is the real one. Not pinned
      // yet (page still at the top, hero above) → the band it will occupy once
      // pinned is the header plus its full height.
      const controlsBottom = r.top <= headerBottom + 1 ? r.bottom : headerBottom + r.height;
      return Math.max(headerBottom, controlsBottom);
    };

    // Is the day header fully clear of the pinned band (with the gap)?
    const clearOfStack = () => {
      const el = dayHeaderEl();
      if (!el) return true;
      return el.getBoundingClientRect().top >= stackBottom() + GAP - 1;
    };

    const land = () => {
      const el = dayHeaderEl();
      if (!el) return 'none';
      const targetY = window.scrollY + el.getBoundingClientRect().top - stackBottom() - GAP;
      if (Math.abs(targetY - window.scrollY) > 1) {
        window.scrollTo({ top: Math.max(0, targetY), left: 0, behavior: 'auto' });
      }
      return 'ok';
    };

    landedForRef.current = gatheringId;
    if (land() === 'none') {
      // No segment to return to and no day ahead: start at the top.
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      return undefined;
    }

    // Convergence INSIDE the landing task only (≤400ms, ≤6 passes): the same
    // single landing correcting itself against the measured stack, not a second
    // one. Then the page is LOCKED — this effect is the only programmatic scroll
    // in the page and it is closed after this window, so a late map state, image
    // load, toolbar resize, poll refresh or focus/visibility event can no longer
    // move the page (that late second pass was the jump). Manual scrolling keeps
    // priority throughout: any touch/wheel/key cancels immediately.
    let raf = 0;
    let corrections = 0;
    const deadline = Date.now() + 400;
    const settle = () => {
      if (userMovedRef.current || corrections >= 6 || Date.now() > deadline) return;
      if (clearOfStack()) return;
      corrections += 1;
      land();
      raf = requestAnimationFrame(settle);
    };
    raf = requestAnimationFrame(settle);
    return () => { if (raf) cancelAnimationFrame(raf); };
  }, [loading, prefsReady, returnItemId, targetDay, gatheringId]);
  const canAdd = canAddJourney(role);
  // Numbers come from the map's own view — all days, or the one day its chips
  // selected. Cards outside that view simply carry no number.
  const routeNumbers = effectiveMapOpen
    ? (mapView.numbers || itemRouteNumbers(filteredMapItems))
    : itemRouteNumbers([]);
  const mapViewItems = mapView.items || filteredMapItems;
  // Map → timeline hand-off: tapping a pin brings its card into view, offset by
  // the pinned bar's REAL bottom edge (toolbar + open map), never a guess.
  const focusItem = (id) => {
    setHoverId(id);
    const el = document.querySelector(`[data-journey-item="${id}"]`);
    if (!el) return;
    const bar = document.querySelector('[data-sticky-toolbar]');
    const offset = bar ? bar.getBoundingClientRect().bottom : 0;
    window.scrollTo({
      top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - offset - 12),
      behavior: 'smooth',
    });
  };
  if (loading) return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-4 w-72" />
      </div>
      <div className="relative">
        <div className="absolute left-6 top-0 bottom-0 w-px bg-foreground/12" aria-hidden />
        <div className="space-y-6">
          {[0, 1].map((i) => (
            <div key={i} className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-12 flex justify-center shrink-0">
                  <Skeleton className="w-10 h-10 rounded-full" />
                </div>
                <div className="space-y-2"><Skeleton className="h-3 w-14" /><Skeleton className="h-5 w-36" /></div>
              </div>
              <div className="space-y-3">
                {[0, 1].map((j) => (
                  <div key={j} className="flex gap-2">
                    <div className="w-12 shrink-0 flex flex-col items-center pt-2.5">
                      <Skeleton className="w-10 h-10 rounded-full" />
                      <Skeleton className="h-3 w-10 mt-1.5" />
                    </div>
                    <div className="flex-1 tt-card-hairline p-3 space-y-2">
                      <Skeleton className="h-3 w-1/4" tone="cream" />
                      <Skeleton className="h-4 w-2/3" tone="cream" />
                      <Skeleton className="h-3 w-1/2" tone="cream" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
  if (error) return (
    <div className="tt-card-hairline p-10 text-center max-w-md mx-auto">
      <Compass className="w-10 h-10 text-terra mx-auto mb-4" />
      <p className="font-display text-2xl mb-2 text-ink-deep">{t('journey.couldNotLoad')}</p>
      <p className="text-ink-deep/60 mb-6 text-sm">{error.message || t('common.error')}</p>
      <Button onClick={load}>{t('common.tryAgain')}</Button>
    </div>
  );

  const viewerSwitcher = isViewer ? (
    <ViewerMemberFilter members={members} offIds={viewerOff} onToggle={toggleViewerOff} />
  ) : undefined;

  // `pairRight` (desktop, map OFF) renders every item as ONE grid row: the card
  // in the left 1/3 and its extension in the right 2/3. Both cells sit on the
  // same grid row, so they share that row's height — top and bottom edges line
  // up 1:1 no matter how tall the card's own content gets. No independent
  // left/right lists any more.
  //
  // Card height is the SAME in both map states: the desktop card carries the
  // companion row's 10.5rem floor (map ON has no extension column to stretch
  // it), and the extension cell is capped at that same height so it can never
  // push the row taller than the card. Toggling the map therefore never resizes
  // a card.
  const renderList = (pairRight) => (
    <>
      {filteredItems.length === 0 ? (
        <EmptyState
          icon={Compass}
          title={typeFilter !== 'all' ? t('journey.noSegmentsType') : (isViewer ? t('journey.noSegmentsViewer') : (effectiveScope === 'mine' ? t('journey.noSegmentsMine') : t('journey.noSegments')))}
          body={typeFilter !== 'all' ? t('journey.noSegmentsTypeBody') : (isViewer ? t('journey.noSegmentsViewerBody') : (effectiveScope === 'mine' ? t('journey.noSegmentsMineBody') : t('journey.noSegmentsBody')))}
          action={typeFilter === 'all' ? (
            <div className="flex flex-col items-center gap-2">
              {canAdd && (
                <Button onClick={() => navigate(`/gathering/${gatheringId}/journey/new`)}>
                  <Plus /> {t('journey.addFirstSegment')}
                </Button>
              )}
              {canAdd && (
                <Button variant="outline" onClick={() => navigate('/inbox')}>
                  <Inbox /> {t('journey.openInbox')}
                </Button>
              )}
              {/* Ideas are readable by everyone, viewers included. */}
              <Button variant="outline" onClick={() => navigate(`/gathering/${gatheringId}/agent?tab=ideas`)}>
                <Lightbulb /> {t('inspiration.open')}
              </Button>
            </div>
          ) : undefined}
        />
      ) : (
        <>
          <Timeline>
            {days.map((day) => (
              <div
                key={day}
                ref={day === targetDay ? targetDayRef : undefined}
                className="space-y-3"
              >
                <div className="flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <JourneyDayHeader day={day} />
                  </div>
                  {!isViewer && (
                    <DayAgentButton gatheringId={gatheringId} day={day} />
                  )}
                </div>
                <div className={pairRight ? 'grid grid-cols-3 gap-x-6 gap-y-3 items-stretch' : 'space-y-3'}>
                  {byDay[day].map((entry, i) => (
                    <React.Fragment key={entry.key}>
                      {/* Travel line from the PREVIOUS segment to this one:
                          distance + duration for that exact leg, and a link to
                          Google Maps directions between the two items. */}
                      {i > 0 && (
                        <JourneyLegRow
                          leg={legStates[legKey(day, i - 1)]}
                          stale={routesStale}
                          fromLabel={byDay[day][i - 1]?.item?.title || ''}
                          toLabel={entry.item?.title || ''}
                          className={pairRight ? 'col-span-3' : undefined}
                        />
                      )}
                      <div
                        data-journey-item={entry.item.id}
                        className={pairRight ? 'col-span-1 min-w-0 [&>*]:h-full' : undefined}
                        onMouseEnter={isDesktop && effectiveMapOpen ? () => setHoverId(entry.item.id) : undefined}
                        onMouseLeave={isDesktop && effectiveMapOpen ? () => setHoverId(null) : undefined}
                      >
                        <JourneyCard
                          item={entry.item}
                          leg={entry.leg}
                          typeColor={TYPE_COLOR[entry.item.type] || TYPE_COLOR.other}
                          icon={journeyIcon(entry.item.type)}
                          participants={itemParticipants(entry.item, memberById)}
                          showImages={effectiveImages}
                          routeNumber={effectiveMapOpen ? routeNumbers.get(entry.item.id) : undefined}
                          minHeightClass={isDesktop ? 'min-h-[10.5rem]' : undefined}
                          to={`/gathering/${gatheringId}/journey/${entry.item.id}`}
                          navState={FROM_JOURNEY_STATE}
                        />
                      </div>
                      {pairRight && (
                        <div className="col-span-2 min-w-0 max-h-[10.5rem] overflow-hidden">
                          {/* Every timeline row gets its extension, check-out
                              included. The check-out one is rendered lean inside
                              the card (no duplicated map/date range/people), so
                              the 1:1 row alignment is untouched. */}
                          <JourneyExtensionCard
                            item={entry.item}
                            gatheringId={gatheringId}
                            attendees={itemParticipants(entry.item, memberById)}
                            canEdit={canEditJourneyItem(role, entry.item, currentMember)}
                            leg={entry.leg}
                          />
                        </div>
                      )}
                    </React.Fragment>
                  ))}
                </div>
              </div>
            ))}
          </Timeline>
          {canAdd && (
            <div className="mt-6 tt-ink-panel p-3.5 flex flex-wrap items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-terra/15 border border-terra/25 flex items-center justify-center shrink-0">
                <Inbox className="w-4 h-4 text-terra-coral" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-display text-sm font-bold text-ink-deep leading-tight">{t('journey.inboxCtaTitle')}</p>
                <p className="text-xs text-ink-deep/55 mt-0.5">{t('journey.inboxCtaBody')}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0 ml-auto">
                <Button size="sm" variant="outline" onClick={() => navigate(`/gathering/${gatheringId}/agent?tab=ideas`)}>
                  <Lightbulb /> {t('inspiration.open')}
                </Button>
                <Button size="sm" onClick={() => navigate('/inbox')}>{t('journey.openInbox')}</Button>
              </div>
            </div>
          )}
          <RecentlyDeletedRow
            count={deleted.items.length}
            label={t('recentlyDeleted.openAction')}
            onClick={() => setDeletedOpen(true)}
          />
        </>
      )}
    </>
  );

  // Phone + tablet-portrait: the list is the page (unchanged). Desktop +
  // tablet-landscape follows the existing map toggle: map ON -> card column +
  // pinned route-map layer with hover highlight; map OFF -> one row per item
  // (card 1/3 + extension 2/3 sharing the row height, aligned 1:1).
  return (
    <>
    <PageToolbar scope={scope} setScope={setScope} agendaOpen={agendaOpen} setAgendaOpen={(v) => { setAgendaOpen(v); if (v) { setMapOpen(false); setMapLayerOpen(false); setMapFull(false); } }} showAgendaToggle={!isViewer} mapOpen={isDesktop ? effectiveMapOpen : mapLayerOpen} setMapOpen={(v) => { setAgendaOpen(false); if (isDesktop) { setMapOpen(v); if (!v) setMapFull(false); } else { setMapLayerOpen(v); } }} showMapToggle={!isViewer} mapRow={null} onAdd={() => navigate(`/gathering/${gatheringId}/journey/new`)} canAdd={canAdd} switcher={viewerSwitcher} filtersActive={typeFilter !== 'all'} filterRow={<FilterChips options={TYPE_FILTER_OPTIONS} value={typeFilter} onChange={setTypeFilter} />}>
      {mapFull ? null : agendaOpen && filteredItems.length > 0 ? (
        // The calendar fills the band between the pinned toolbar and the bottom
        // dock (same math as the pinned map panel) and scrolls inside itself, so
        // nothing of it can slide under the header.
        <div
          style={{
            '--tt-agenda-top': `calc(${deskTopOffset(barH)} + 1.25rem)`,
            '--tt-agenda-h': 'max(18rem, calc(100dvh - var(--tt-agenda-top) - 5rem - env(safe-area-inset-bottom)))',
          }}
        >
          <JourneyAgenda
            items={filteredItems}
            memberById={memberById}
            gatheringId={gatheringId}
            tzMap={tzMap}
            wide={isDesktop}
          />
        </div>
      ) : isDesktop && effectiveMapOpen ? (
        // Map ON. The card list stays a single column on the left and the map
        // becomes the right 2/3 panel, pinned under the measured toolbar with no
        // scroll of its own; only the card column scrolls. Hovering a card
        // highlights that segment in place (no camera change).
        //
        // The pinned top includes the same 20px gutter PageToolbar's content
        // wrapper gives the card column (mt-5), so both columns start on one
        // line and the map no longer sits 20px low and then jumps flush under
        // the bar after the first scroll. deskPanelHeight() already subtracts
        // --tt-desk-top (gutter included), so the panel still exactly fits the
        // band between the pinned toolbar and the bottom dock: no page overflow,
        // no inner scroll container of its own.
        <div
          className="grid grid-cols-3 gap-6 items-start"
          style={{ '--tt-desk-top': `calc(${deskTopOffset(barH)} + 1.25rem)` }}
        >
          <div className="col-span-1 min-w-0">{renderList(false)}</div>
          <div
            className="col-span-2 min-w-0 sticky"
            style={{ top: 'var(--tt-desk-top)', height: deskPanelHeight() }}
          >
            <JourneyDayMap
              items={filteredMapItems}
              gatheringId={gatheringId}
              tzMap={tzMap}
              itemsPending={itemCoordsPending}
              routeLegs={mapRoutes}
              routesLoading={routesLoading}
              routesStale={routesStale}
              onRefreshRoutes={refreshRoutes}
              refreshingRoutes={routesLoading}
              highlightItemId={hoverId}
              onToggleFullscreen={() => setMapFull(true)}
              onFocusItem={focusItem}
              onViewChange={setMapView}
              className="h-full"
              heightClass="flex-1 min-h-0"
            />
          </div>
        </div>
      ) : isDesktop ? (
        // Map OFF (desktop / landscape tablet): one row per item across the full
        // content width — card left 1/3, extension right 2/3, same grid row so
        // both share the row height and line up 1:1 top and bottom.
        renderList(true)
      ) : renderList(false)}

      <RecentlyDeletedSheet
        open={deletedOpen}
        onClose={() => setDeletedOpen(false)}
        title={t('recentlyDeleted.journeyTitle')}
        items={deleted.items.map((it) => ({
          id: it.id,
          title: it.title || t('common.untitled'),
          meta: `${t(`journeyTypes.${it.type || 'other'}`)}${it.start_datetime ? ` · ${new Date(it.start_datetime).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}` : ''}`,
          deletedAt: it.deleted_at,
        }))}
        loading={deleted.loading}
        onRestore={restoreItem}
        restoringId={restoringId}
        emptyLabel={t('recentlyDeleted.journeyEmpty')}
      />
    </PageToolbar>

    {/* Phone / portrait tablet: the map opens FULL SCREEN, as the surface —
        the day menu, legend and the selected day's sheet float over it. */}
    {!isDesktop && (
      <JourneyMapFullscreen
        open={mapLayerOpen}
        onClose={() => {
          setMapLayerOpen(false);
          // The layer is gone, so the timeline goes back to its own numbering
          // (a day picked in the map must not leave the list numbered by it).
          setMapView({ items: null, numbers: null });
        }}
        items={filteredMapItems}
        gatheringId={gatheringId}
        tzMap={tzMap}
        itemsPending={itemCoordsPending}
        routeLegs={mapRoutes}
        routesLoading={routesLoading}
        routesStale={routesStale}
        onRefreshRoutes={refreshRoutes}
        refreshingRoutes={routesLoading}
        onFocusItem={focusItem}
        onViewChange={setMapView}
      />
    )}

    <FullscreenMapLayer
      open={mapFull}
      items={mapViewItems}
      gatheringId={gatheringId}
      itemsPending={itemCoordsPending}
      routeLegs={mapRoutes}
      routesLoading={routesLoading}
      routesStale={routesStale}
      highlightItemId={hoverId}
      onToggleFullscreen={() => setMapFull(false)}
    />
    </>
  );
}