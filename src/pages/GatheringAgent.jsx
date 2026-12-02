import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGathering } from '@/lib/gatheringContext';
import { base44 } from '@/api/base44Client';
import { useViewPrefs } from '@/hooks/useViewPrefs';
import { useDeviceLayout } from '@/hooks/useDeviceLayout';
import { useStickyBarHeight, deskTopOffset, deskPanelHeight } from '@/hooks/useStickyBarHeight';
import PageToolbar from '@/components/tt/PageToolbar';
import Skeleton from '@/components/tt/Skeleton';
import EmptyState from '@/components/tt/EmptyState';
import AgentPlaceCard from '@/components/agent/AgentPlaceCard';
import AgentExtensionCard from '@/components/agent/AgentExtensionCard';
import VibeCard from '@/components/agent/VibeCard';
import GoodToKnowCard from '@/components/agent/GoodToKnowCard';
import TaskChecklist from '@/components/agent/TaskChecklist';
import JourneyItemForm from '@/components/journey/JourneyItemForm';
import JourneyMapPanel from '@/components/journey/JourneyMapPanel';
import { Timeline } from '@/components/tt/Timeline';
import { suggestionRouteNumbers, suggestionKey } from '@/lib/journeyMap';
import { useAgentPlaceCoords, agentPlaceKey } from '@/lib/useAgentPlaceCoords';
import { useJourneyItemCoords, augmentItemsWithCoords } from '@/lib/useJourneyItemCoords';
import { Button } from '@/components/ui/button';
import { Sparkles, Loader2, Plus, Check, UtensilsCrossed, Compass, ClipboardList, CalendarDays, Users } from 'lucide-react';
import { ListChevronsDownUp, ListChevronsUpDown } from '@/components/tt/ListChevronsIcons';
import SegmentedControl from '@/components/tt/SegmentedControl';
import { useI18n } from '@/lib/i18n';
import { sliceAgentData, shouldShowReloadHint } from '@/lib/agentSlice';
import InspirationBoard from '@/components/inspiration/InspirationBoard';
import AgentModeSwitch from '@/components/agent/AgentModeSwitch';
import DayMapView from '@/components/agent/DayMapView';

const CAT_KEYS = [
  { key: 'all', tk: 'agent.catAll' },
  { key: 'today', tk: 'agent.catToday' },
  { key: 'eat', tk: 'agent.catEat' },
  { key: 'do', tk: 'agent.catDo' },
  { key: 'tasks', tk: 'agent.catTasks' },
  { key: 'info', tk: 'agent.catInfo' },
];

function SectionHeader({ icon: Icon, title, count }) {
  return (
    <div className="flex items-center gap-2 mb-2.5">
      <Icon className="w-4 h-4 text-terra-deep" />
      <h3 className="font-display text-base font-bold text-ink-deep">{title}</h3>
      {count != null && <span className="text-xs text-ink-deep/45">· {count}</span>}
    </div>
  );
}

// Loading skeleton matching the rendered layout: a brief-header card + a stack
// of place-card skeletons on the same card surface/rhythm as Journey/Expenses.
function AgentSkeleton() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-20 w-full" />
      <div className="space-y-3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="rounded-2xl border border-ink-charcoal/15 bg-card p-3 space-y-2">
            <div className="flex gap-2"><Skeleton className="h-4 w-16" tone="cream" /><Skeleton className="h-4 w-10" tone="cream" /></div>
            <Skeleton className="h-4 w-2/3" tone="cream" />
            <Skeleton className="h-3 w-full" tone="cream" />
            <Skeleton className="h-8 w-32 mt-1" tone="cream" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function GatheringAgent() {
  const { t, fmt } = useI18n();
  const { gatheringId, gathering, members, currentMember, role, setFab } = useGathering();
  const CATS = CAT_KEYS.map((c) => ({ ...c, label: t(c.tk) }));
  const { images, setImages, mapOpen, setMapOpen, agentLength, setAgentLength } = useViewPrefs(gatheringId);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [cat, setCat] = useState('all');
  const [tasks, setTasks] = useState([]);
  const [loadingTasks, setLoadingTasks] = useState(true);
  const [journeyInitial, setJourneyInitial] = useState(null);
  const [journeyItems, setJourneyItems] = useState([]);
  // Agente holds the PLANNING half of the app: "plan" is the group's idea board
  // (import, voting, planning), "concierge" the AI brief. ?tab=ideas is the
  // handoff target used by the Journey page's Ideas entry.
  // ?tab=map is the handoff target used by the Journey page's per-day map
  // button, so a day opens straight on its own map.
  const [mode, setMode] = useState(() => {
    const tab = new URLSearchParams(window.location.search).get('tab');
    if (tab === 'ideas') return 'plan';
    if (tab === 'map') return 'map';
    return 'concierge';
  });
  const navigate = useNavigate();
  // Same device model as Journey/Expenses/Members: phone and tablet-portrait
  // keep the stacked brief; desktop (landscape tablet included) splits into the
  // place recommendations on the left and the pinned brief on the right.
  const isDesktop = useDeviceLayout() === 'desktop';
  const barH = useStickyBarHeight(isDesktop);

  // Day scope handed over by the Journey page's per-day "Agent" button
  // (?day=YYYY-MM-DD). Same page, same layout — only the brief's scope narrows
  // to that day: its own items plus places near them.
  const dayScope = (() => {
    const raw = new URLSearchParams(window.location.search).get('day') || '';
    return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : '';
  })();
  const dayLabel = dayScope ? fmt.formatDate(dayScope, { weekday: 'short', month: 'short', day: 'numeric' }) : '';

  // Slice the underlying 10+10 set to Short (5+5) or Long (10+10). Switching
  // is instant — no re-generation or network calls. todaysPicks are not sliced.
  const slicedData = sliceAgentData(data, agentLength);
  const eatPlaces = slicedData?.whereToEat || [];
  const doPlaces = slicedData?.whatToDo || [];
  const todaysPicks = slicedData?.todaysPicks || [];
  const showReloadHint = shouldShowReloadHint(data, agentLength);

  // All AI-suggested places on the page (today + eat + do), tagged with their
  // section label, for layering on the route map. Uses the SLICED list so
  // counts, cards, map pins and numbering all stay consistent with the
  // Short/Long toggle. Empty until a brief exists.
  const allSuggestions = [];
  if (data) {
    todaysPicks.forEach((p) => allSuggestions.push({ place: p, categoryLabel: t('agent.catToday') }));
    eatPlaces.forEach((p) => allSuggestions.push({ place: p, categoryLabel: t('agent.catEat') }));
    doPlaces.forEach((p) => allSuggestions.push({ place: p, categoryLabel: t('agent.catDo') }));
  }
  // Resolve suggestion coords only while the map panel is open (lazy), via the
  // existing getPlaceInfo path — cached + deduped in the hook.
  const { coords: suggCoords, pending: suggPending } = useAgentPlaceCoords(
    mapOpen ? allSuggestions.map((s) => s.place) : []
  );

  // Journey items for the map surfaces (the concierge route panel and the
  // day-split map) — fetched only while one of them is open.
  useEffect(() => {
    if (!mapOpen && mode !== 'map') return;
    let active = true;
    (async () => {
      try {
        const list = (await base44.entities.JourneyItem.filter({ gathering_id: gatheringId }))
          .filter((i) => i.is_deleted !== true);
        if (active) setJourneyItems(list);
      } catch { /* ignore — base map just won't draw */ }
    })();
    return () => { active = false; };
  }, [mapOpen, mode, gatheringId]);

  // Runtime-only geocoding for journey items that lack native coords (most
  // legacy items carry only free-text location strings). Same shared engine as
  // suggestions; resolves lazily, only while the map panel is open, and never
  // writes a record. Declared before the viewer early-return so hook order is
  // stable across every render.
  // Agent map uses GROUP context — all journey items, not filtered by Mine.
  const visibleItems = journeyItems;
  const destName = gathering?.destination_places?.[0]?.name || gathering?.destinations?.[0] || '';
  const { coords: itemCoords, pending: itemCoordsPending } = useJourneyItemCoords(
    mapOpen ? visibleItems : [], destName
  );

  const isViewer = role === 'viewer';
  // A viewer's Agente is the plan board: the idea board is read-only for them,
  // and the AI concierge stays participant-only.
  useEffect(() => { if (isViewer) setMode('plan'); }, [isViewer]);

  const storeKey = `tt-agent-data-${gatheringId}${dayScope ? `-${dayScope}` : ''}`;
  const generate = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await base44.functions.invoke('generateRecommendations', {
        gathering_id: gatheringId,
        ...(dayScope ? { day: dayScope } : {}),
      });
      const d = res.data || res;
      setData(d);
      try { localStorage.setItem(storeKey, JSON.stringify(d)); } catch { /* ignore */ }
    } catch (e) {
      setError(e.response?.data?.error || e.message || t('agent.unavailable'));
    } finally {
      setLoading(false);
    }
  }, [gatheringId, storeKey, dayScope]);

  // Load the last cached brief on mount (no API call); the user regenerates
  // manually from the sticky bar.
  useEffect(() => {
    if (isViewer) return;
    try {
      const cached = localStorage.getItem(storeKey);
      if (cached) setData(JSON.parse(cached));
    } catch { /* ignore */ }
  }, [storeKey, isViewer]);

  // Regenerate lives in the sticky PageToolbar (canonical button), not a FAB.
  useEffect(() => { setFab(null); return () => setFab(null); }, [setFab]);

  const loadTasks = useCallback(async () => {
    setLoadingTasks(true);
    try {
      const list = await base44.entities.Task.filter({ gathering_id: gatheringId });
      list.sort((a, b) => (a.done - b.done) || new Date(a.created_date) - new Date(b.created_date));
      setTasks(list);
    } catch { /* ignore */ } finally { setLoadingTasks(false); }
  }, [gatheringId]);
  useEffect(() => { if (!isViewer) loadTasks(); }, [loadTasks, isViewer]);

  const memberIds = (members || []).map((m) => m.user_id).filter(Boolean);
  async function createTask(title) {
    try {
      await base44.entities.Task.create({ gathering_id: gatheringId, title, done: false, member_user_ids: memberIds, source: 'ai' });
      loadTasks();
    } catch (e) {
      alert(e.response?.data?.error || e.message || t('agent.couldNotAddTask'));
    }
  }
  async function toggleTask(t) {
    try { await base44.entities.Task.update(t.id, { done: !t.done }); loadTasks(); } catch { /* ignore */ }
  }
  async function deleteTask(t) {
    try { await base44.entities.Task.delete(t.id); loadTasks(); } catch { /* ignore */ }
  }

  // Viewers still get the plan (the idea board is the group's shared planning
  // surface, read-only for them); only the concierge is participants-only.
  if (isViewer) {
    return (
      <PageToolbar hideBar>
        <InspirationBoard />
      </PageToolbar>
    );
  }

  const phase = data?.phase;
  const showToday = phase === 'during' && todaysPicks.length > 0;
  const cats = CATS.filter((c) => c.key !== 'today' || showToday);
  const activeCat = cats.find((c) => c.key === cat) ? cat : 'all';

  // Agent tasks use GROUP context — all suggested tasks, not filtered by Mine.
  const suggestedTasks = data?.tasks || [];
  const savedTaskTitles = new Set(tasks.map((t) => t.title));

  const show = (key) => activeCat === 'all' || activeCat === key;
  const addPlace = (p) => setJourneyInitial({ type: 'activity', title: p.name, location_name: p.address });
  const placePath = `/gathering/${gatheringId}/agent/place`;

  // Build the suggested-marker layer from resolved coords. Suggestions without
  // coords are counted (quietly) only once resolution has finished.
  const suggMarkers = [];
  let suggWithoutCoords = 0;
  allSuggestions.forEach((s) => {
    const c = suggCoords[agentPlaceKey(s.place)];
    if (c && c.lat != null && c.lng != null) {
      suggMarkers.push({
        lat: c.lat, lng: c.lng, name: s.place.name,
        categoryLabel: s.categoryLabel, rating: s.place.rating,
        to: placePath, place: s.place,
      });
    } else if (!suggPending) {
      suggWithoutCoords += 1;
    }
  });

  // Shared numbering source for suggestion pins (map) and card rail markers.
  // Only resolved suggestions carry a number; while coords are pending the map
  // shows no suggestion pins, so cards show no numbers either — the two can
  // never drift. Both the map and the cards derive from this same pure function
  // over the same resolved list (suggMarkers).
  const suggNumbers = suggPending > 0 ? new Map() : suggestionRouteNumbers(suggMarkers);

  // Batched: keep the native-only set while resolving (no per-pin flicker),
  // then swap in the augmented set once resolution finishes — one map re-render.
  const mapItems = itemCoordsPending > 0 ? visibleItems : augmentItemsWithCoords(visibleItems, itemCoords);

  const mapRow = (
    <JourneyMapPanel
      items={mapItems}
      gatheringId={gatheringId}
      suggestions={suggPending > 0 ? [] : suggMarkers}
      suggestionsWithoutCoords={suggWithoutCoords}
      suggestionsPending={suggPending}
      itemsPending={itemCoordsPending}
    />
  );

  const regenerateAction = (
    <Button onClick={generate} disabled={loading} size="sm" className="shrink-0" aria-label={t('agent.reload')}>
      {loading ? <Loader2 className="animate-spin" /> : <Sparkles />}
      <span className="hidden sm:inline">{t('agent.reload')}</span>
    </Button>
  );
  const modeSwitcher = (
    <AgentModeSwitch
      value={mode}
      onChange={setMode}
      label={t('agent.modeLabel')}
      options={[
        { key: 'plan', label: t('agent.modePlan') },
        { key: 'map', label: t('dayMap.mode') },
        { key: 'concierge', label: t('agent.modeConcierge') },
      ]}
    />
  );
  const lengthSwitcher = (
    <SegmentedControl
      ariaLabel={t('agent.lengthLabel')}
      value={agentLength}
      onChange={setAgentLength}
      options={[
        { key: 'short', ariaLabel: t('agent.short'), icon: <ListChevronsDownUp /> },
        { key: 'long', ariaLabel: t('agent.long'), icon: <ListChevronsUpDown /> },
      ]}
    />
  );

  const filterRow = data && phase !== 'ended' && phase !== 'no_participants' ? (
    cats.map((c) => (
      <button key={c.key} onClick={() => setCat(c.key)} className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${activeCat === c.key ? 'bg-terra text-cream' : 'bg-foreground/5 text-foreground/70 hover:text-foreground border border-foreground/10'}`}>
        {c.label}
      </button>
    ))
  ) : null;

  // Brief groups, kept as individual nodes so the phone order stays exactly as
  // before (today -> vibe -> eat -> do -> tasks -> good-to-know).
  const hasBrief = !!data && phase !== 'ended' && phase !== 'no_participants';

  // One recommendation section. `pairRight` (desktop, map OFF) renders every
  // place as ONE grid row: the card in the left 1/3 and its expansion in the
  // right 2/3, sharing that row's height so both cells line up 1:1 — the same
  // coupled-row model as the Journey page. No independent left/right lists.
  const recSection = ({ pairRight, icon, title, subtitle, places, categoryLabel, count }) => {
    if (!places.length) return null;
    const card = (p) => (
      <AgentPlaceCard
        place={p}
        categoryLabel={categoryLabel}
        gatheringId={gatheringId}
        onAdd={() => addPlace(p)}
        to={placePath}
        showImages={images}
        routeNumber={mapOpen ? suggNumbers.get(suggestionKey({ categoryLabel, place: p })) : undefined}
      />
    );
    return (
      <section>
        <SectionHeader icon={icon} title={title} count={count} />
        {subtitle}
        {pairRight ? (
          <div className="grid grid-cols-3 gap-x-6 gap-y-3 items-stretch">
            {places.map((p, i) => (
              <React.Fragment key={i}>
                <div className="col-span-1 min-w-0 [&>*]:h-full">{card(p)}</div>
                <div className="col-span-2 min-w-0">
                  <AgentExtensionCard place={p} categoryLabel={categoryLabel} onAdd={() => addPlace(p)} />
                </div>
              </React.Fragment>
            ))}
          </div>
        ) : (
          <Timeline>
            <div className="space-y-3">
              {places.map((p, i) => <React.Fragment key={i}>{card(p)}</React.Fragment>)}
            </div>
          </Timeline>
        )}
      </section>
    );
  };

  const todaySection = (pairRight) => ((hasBrief && showToday && show('today'))
    ? recSection({
      pairRight,
      icon: CalendarDays,
      title: dayScope ? t('agent.dayPicks') : t('agent.todaysPicks'),
      subtitle: (
        <p className="text-xs text-ink-deep/55 mb-2.5 -mt-1">
          {t(dayScope ? 'agent.dayPicksFits' : 'agent.todaysFits', {
            date: dayLabel,
            items: data.todayItems?.length ? ` — ${data.todayItems.map((i) => i.title).join(', ')}` : '',
          })}
        </p>
      ),
      places: todaysPicks,
      categoryLabel: t('agent.catToday'),
    })
    : null);

  const secVibe = hasBrief && show('info') && data.vibe ? <VibeCard vibe={data.vibe} /> : null;

  const eatSection = (pairRight) => ((hasBrief && show('eat'))
    ? recSection({ pairRight, icon: UtensilsCrossed, title: t('agent.whereToEat'), count: eatPlaces.length, places: eatPlaces, categoryLabel: t('agent.catEat') })
    : null);

  const doSection = (pairRight) => ((hasBrief && show('do'))
    ? recSection({ pairRight, icon: Compass, title: t('agent.whatToDo'), count: doPlaces.length, places: doPlaces, categoryLabel: t('agent.catDo') })
    : null);

  const secTasks = hasBrief && show('tasks') ? (
    <section className="space-y-3">
      <div>
        <SectionHeader icon={ClipboardList} title={t('agent.tripTasks')} />
        <TaskChecklist tasks={tasks} onToggle={toggleTask} onDelete={deleteTask} loading={loadingTasks} />
      </div>
      {suggestedTasks.length > 0 && (
        <div>
          <p className="tt-label text-ink-deep/45 mb-2">{t('agent.suggestedTasks')}</p>
          <div className="space-y-2">
            {suggestedTasks.map((task, i) => {
              const added = savedTaskTitles.has(task.text);
              return (
                <div key={i} className="tt-card p-3 flex items-center gap-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-ink-deep leading-snug">{task.text}</p>
                    <span className="text-[0.625rem] text-ink-deep/45 capitalize">{task.category}</span>
                  </div>
                  {added ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#4a8b6f]/12 text-[#3f7a5e] text-xs font-semibold shrink-0">
                      <Check className="w-3.5 h-3.5" /> {t('agent.added')}
                    </span>
                    ) : (
                    <Button size="sm" onClick={() => createTask(task.text)} className="shrink-0">
                      <Plus /> {t('common.add')}
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  ) : null;

  const secGoodToKnow = hasBrief && show('info') && data.goodToKnow
    ? <GoodToKnowCard goodToKnow={data.goodToKnow} rate={data.rate} />
    : null;

  return (
    <PageToolbar
      switcher={modeSwitcher}
      images={images}
      setImages={setImages}
      showImagesToggle={mode === 'concierge'}
      mapOpen={mode === 'concierge' && mapOpen}
      setMapOpen={setMapOpen}
      showMapToggle={mode === 'concierge'}
      mapRow={isDesktop ? null : mapRow}
      action={mode === 'concierge' ? (
        <div className="flex items-center gap-2 shrink-0">
          {lengthSwitcher}
          {regenerateAction}
        </div>
      ) : null}
      filterRow={mode === 'concierge' ? filterRow : null}
    >
      <div className="space-y-5">
        {mode === 'plan' && <InspirationBoard />}

        {mode === 'map' && (
          <DayMapView
            items={journeyItems}
            gatheringId={gatheringId}
            destName={destName}
            initialDay={dayScope}
          />
        )}

        {mode === 'concierge' && (<>
        {dayScope && (
          <div className="tt-ink-panel p-3 flex items-center gap-3">
            <CalendarDays className="w-4 h-4 text-terra-coral shrink-0" />
            <p className="text-sm font-semibold text-ink-deep flex-1 min-w-0 truncate">{t('agent.scopedDay', { date: dayLabel })}</p>
            <Button size="sm" variant="outline" className="shrink-0" onClick={() => navigate(`/gathering/${gatheringId}/agent`)}>
              {t('agent.showFullTrip')}
            </Button>
          </div>
        )}

        {showReloadHint && (
          <p className="text-xs text-ink-deep/50 flex items-center gap-1.5 px-1">
            <Sparkles className="w-3 h-3 text-terra-deep shrink-0" />
            {t('agent.reloadHint')}
          </p>
        )}

        {loading && !data && <AgentSkeleton />}

        {error && (
          <div className="tt-card p-6 text-center max-w-md mx-auto border-terra/30">
            <Sparkles className="w-7 h-7 text-terra mx-auto mb-3" />
            <p className="font-display text-xl mb-1 text-ink-deep">{t('agent.conciergeSnag')}</p>
            <p className="text-ink-deep/60 text-sm mb-5">{error}</p>
            <Button onClick={generate}><Sparkles /> {t('common.tryAgain')}</Button>
          </div>
        )}

        {!loading && !data && !error && (
          <EmptyState
            icon={Sparkles}
            title={t('agent.yourConcierge')}
            body={t('agent.conciergeBody')}
            action={<Button onClick={generate}><Sparkles /> {t('agent.generateBrief')}</Button>}
          />
        )}

        {data && phase === 'ended' && (
          <div className="tt-card p-8 text-center max-w-md mx-auto">
            <CalendarDays className="w-10 h-10 text-terra mx-auto mb-4" />
            <p className="font-display text-2xl mb-2 text-ink-deep">{t('agent.tripEnded')}</p>
            <p className="text-ink-deep/60 text-sm">{t('agent.tripEndedBody')}</p>
          </div>
        )}

        {data && phase === 'no_participants' && (
          <div className="tt-card p-8 text-center max-w-md mx-auto">
            <Users className="w-10 h-10 text-terra mx-auto mb-4" />
            <p className="font-display text-2xl mb-2 text-ink-deep">{t('agent.noParticipants')}</p>
            <p className="text-ink-deep/60 text-sm">{data.message || t('agent.noParticipantsBody')}</p>
          </div>
        )}

        {hasBrief && (isDesktop ? (
          <div className="space-y-5">
            {mapOpen ? (
              // Map ON (desktop / landscape tablet): the cards stay a single
              // column in the left 1/3 and the map becomes the pinned right 2/3
              // layer — same model as Journey. The panel fits the band between
              // the pinned toolbar and the bottom dock exactly (no inner
              // scroll), so header + filters + map stay put and only the card
              // column scrolls.
              <div className="grid grid-cols-3 gap-6 items-start" style={{ '--tt-desk-top': deskTopOffset(barH) }}>
                <div className="col-span-1 min-w-0 space-y-5">
                  {todaySection(false)}
                  {eatSection(false)}
                  {doSection(false)}
                </div>
                <div className="col-span-2 min-w-0 sticky" style={{ top: 'var(--tt-desk-top)' }}>
                  <div className="flex flex-col" style={{ height: deskPanelHeight() }}>
                    <JourneyMapPanel
                      items={mapItems}
                      gatheringId={gatheringId}
                      suggestions={suggPending > 0 ? [] : suggMarkers}
                      suggestionsWithoutCoords={suggWithoutCoords}
                      suggestionsPending={suggPending}
                      itemsPending={itemCoordsPending}
                      className="h-full flex flex-col"
                      heightClass="flex-1 min-h-0"
                    />
                  </div>
                </div>
              </div>
            ) : (
              // Map OFF: one coupled row per place — card left 1/3, expanded
              // card right 2/3 on the same row, aligned 1:1.
              <div className="space-y-5">
                {todaySection(true)}
                {eatSection(true)}
                {doSection(true)}
              </div>
            )}
            <div className="space-y-5">
              {secVibe}
              {secTasks}
              {secGoodToKnow}
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {todaySection(false)}
            {secVibe}
            {eatSection(false)}
            {doSection(false)}
            {secTasks}
            {secGoodToKnow}
          </div>
        ))}
        </>)}
      </div>

      {journeyInitial && (
        <JourneyItemForm
          gatheringId={gatheringId}
          currentMember={currentMember}
          initial={journeyInitial}
          onClose={() => setJourneyInitial(null)}
          onSaved={() => setJourneyInitial(null)}
        />
      )}
    </PageToolbar>
  );
}