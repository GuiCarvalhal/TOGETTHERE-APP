import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import usePolling from '@/hooks/usePolling';
import { useViewPrefs } from '@/hooks/useViewPrefs';
import { useGathering } from '@/lib/gatheringContext';
import { base44 } from '@/api/base44Client';
import {
  JOURNEY_TYPES, canAddJourney, journeyViewerForcedPrefs,
  filterJourneyByMembers, eligibleRosterMembers,
} from '@/lib/gatheringHelpers';
import { useItemStartTzMap } from '@/lib/useItemPlace';
import { useDeviceLayout } from '@/hooks/useDeviceLayout';
import { useStickyBarHeight, deskTopOffset } from '@/hooks/useStickyBarHeight';
import PageToolbar from '@/components/tt/PageToolbar';
import FilterChips from '@/components/tt/FilterChips';
import ViewerMemberFilter from '@/components/tt/ViewerMemberFilter';
import JourneyAgenda from '@/components/journey/JourneyAgenda';
import EmptyState from '@/components/tt/EmptyState';
import Skeleton from '@/components/tt/Skeleton';
import { activeRecords } from '@/lib/softDelete';
import { agendaScrollKey, savedScroll, useRememberScroll } from '@/lib/scrollMemory';
import { useI18n } from '@/lib/i18n';
import { Compass } from 'lucide-react';

const TYPE_FILTER_KEYS = [{ key: 'all', tk: 'common.all' }, ...JOURNEY_TYPES.map((t) => ({ key: t.key, tk: `journeyTypes.${t.key}` }))];
const EMPTY_SET = new Set();

// The journey as a calendar — its own route, so the calendar is part of the page
// (the same app bar, gathering header, toolbar and bottom menu as the timeline)
// instead of a box floating inside the itinerary.
//
// It reads the SAME journey items through the SAME scope and type filters, so
// the two surfaces can never disagree about what the trip contains; only the
// drawing differs. Coming from the timeline it restores the position the reader
// left, and leaving it (via the calendar button) sends the timeline back to its
// own last position.
export default function GatheringAgenda() {
  const { gatheringId, members, currentMember, role } = useGathering();
  const { t } = useI18n();
  const navigate = useNavigate();
  const routeLocation = useLocation();
  const { scope, setScope } = useViewPrefs(gatheringId);
  const layout = useDeviceLayout();
  const isDesktop = layout === 'desktop';
  const barH = useStickyBarHeight();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState('all');
  const [viewerOffByKey, setViewerOffByKey] = useState({});
  const [incomingScroll] = useState(() => (
    routeLocation.state?.fromJourney ? savedScroll(agendaScrollKey(gatheringId)) : null
  ));
  useRememberScroll(agendaScrollKey(gatheringId));

  async function load() {
    const data = await base44.entities.JourneyItem.filter({ gathering_id: gatheringId });
    data.sort((a, b) => new Date(a.start_datetime || 0) - new Date(b.start_datetime || 0));
    setItems(activeRecords(data));
  }

  useEffect(() => {
    let alive = true;
    setLoading(true);
    load().finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [gatheringId]);
  usePolling(() => load(), 25000);

  // Restore the calendar's own position once its content exists — but only if
  // the reader has not already taken the scroll over: a restore that lands on
  // top of their gesture is exactly what makes a page feel stuck.
  const readerScrolled = useRef(false);
  useEffect(() => {
    const mark = () => { readerScrolled.current = true; };
    const opts = { passive: true };
    window.addEventListener('wheel', mark, opts);
    window.addEventListener('touchmove', mark, opts);
    window.addEventListener('keydown', mark, opts);
    return () => {
      window.removeEventListener('wheel', mark);
      window.removeEventListener('touchmove', mark);
      window.removeEventListener('keydown', mark);
    };
  }, []);
  useEffect(() => {
    if (loading || readerScrolled.current) return;
    window.scrollTo({ top: incomingScroll ?? 0, left: 0, behavior: 'auto' });
  }, [loading, incomingScroll]);

  const isViewer = role === 'viewer';
  const forced = isViewer ? journeyViewerForcedPrefs() : null;
  const effectiveScope = forced ? forced.scope : scope;
  const canAdd = canAddJourney(role);
  const memberById = Object.fromEntries(members.map((m) => [m.user_id, m]));

  const viewerOff = viewerOffByKey[gatheringId] || EMPTY_SET;
  const toggleViewerOff = (uid) => {
    const cur = viewerOffByKey[gatheringId] || new Set();
    const next = new Set(cur);
    if (next.has(uid)) next.delete(uid); else next.add(uid);
    setViewerOffByKey({ ...viewerOffByKey, [gatheringId]: next });
  };

  // Same visibility rules as the timeline: viewer roster, MINE, or GROUP.
  let visibleItems;
  if (isViewer) {
    const roster = new Set(eligibleRosterMembers(members).map((m) => m.user_id));
    const selectedIds = new Set([...roster].filter((id) => !viewerOff.has(id)));
    visibleItems = filterJourneyByMembers(items, selectedIds);
  } else if (effectiveScope === 'mine') {
    const uid = currentMember?.user_id;
    visibleItems = items.filter((it) => it.owner_id === uid || (it.attendee_user_ids || []).includes(uid));
  } else {
    visibleItems = items;
  }
  const filteredItems = typeFilter === 'all' ? visibleItems : visibleItems.filter((it) => it.type === typeFilter);
  const tzMap = useItemStartTzMap(visibleItems);
  const typeFilterOptions = useMemo(() => TYPE_FILTER_KEYS.map((o) => ({ key: o.key, label: t(o.tk) })), [t]);
  const viewerSwitcher = isViewer ? (
    <ViewerMemberFilter members={members} offIds={viewerOff} onToggle={toggleViewerOff} />
  ) : undefined;

  return (
    <PageToolbar
      scope={scope}
      setScope={setScope}
      agendaOpen
      setAgendaOpen={() => navigate(`/gathering/${gatheringId}/journey`, { state: { fromAgenda: true } })}
      showAgendaToggle={!isViewer}
      onAdd={() => navigate(`/gathering/${gatheringId}/journey/new`)}
      canAdd={canAdd}
      switcher={viewerSwitcher}
      filtersActive={typeFilter !== 'all'}
      filterRow={<FilterChips options={typeFilterOptions} value={typeFilter} onChange={setTypeFilter} />}
    >
      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-[26rem] w-full" />
        </div>
      ) : filteredItems.length === 0 ? (
        <EmptyState
          icon={Compass}
          title={typeFilter !== 'all' ? t('journey.noSegmentsType') : (isViewer ? t('journey.noSegmentsViewer') : (effectiveScope === 'mine' ? t('journey.noSegmentsMine') : t('journey.noSegments')))}
          body={typeFilter !== 'all' ? t('journey.noSegmentsTypeBody') : (isViewer ? t('journey.noSegmentsViewerBody') : (effectiveScope === 'mine' ? t('journey.noSegmentsMineBody') : t('journey.noSegmentsBody')))}
        />
      ) : (
        <JourneyAgenda
          items={filteredItems}
          memberById={memberById}
          gatheringId={gatheringId}
          tzMap={tzMap}
          wide={isDesktop}
          stickyTop={deskTopOffset(barH)}
        />
      )}
    </PageToolbar>
  );
}