import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { useGathering } from '@/lib/gatheringContext';
import { useAuth } from '@/lib/AuthContext';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/components/ui/use-toast';
import StickyBar from '@/components/tt/StickyBar';
import FilterChips from '@/components/tt/FilterChips';
import EmptyState from '@/components/tt/EmptyState';
import Skeleton from '@/components/tt/Skeleton';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Eye, Lightbulb, Plus, RefreshCw, Users } from 'lucide-react';
import InspirationCard from '@/components/inspiration/InspirationCard';
import InspirationAddSheet from '@/components/inspiration/InspirationAddSheet';
import SendToItinerarySheet from '@/components/inspiration/SendToItinerarySheet';
import PlanningSummary from '@/components/inspiration/PlanningSummary';
import { dayKey, haversineKm } from '@/lib/inspirationOrder';
import { voteSummary, nextVoteState, canParticipate as canParticipateRole } from '@/lib/inspirationVote';
import { markJourneyDay } from '@/lib/journeyScrollTarget';
import RemoveIdeaDialog from '@/components/inspiration/RemoveIdeaDialog';

// Group idea inbox: collect links/places, vote keep/pass, send the winners to
// the itinerary. Lives inside the gathering shell next to Journey, so the
// bottom dock, hero and safe areas are inherited unchanged.
export default function GatheringInspiration() {
  const { gatheringId, members, role, journeyItems, silentRefresh } = useGathering();
  const { user } = useAuth();
  const { t, fmt } = useI18n();
  const { toast } = useToast();
  const navigate = useNavigate();

  const canParticipate = canParticipateRole(role);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [addOpen, setAddOpen] = useState(false);
  const [sendTarget, setSendTarget] = useState(null);
  const [busyVote, setBusyVote] = useState({});
  const [removingId, setRemovingId] = useState('');
  const [removeTarget, setRemoveTarget] = useState(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const page = await base44.entities.InspirationItem.filter(
        { gathering_id: gatheringId },
        { sort: '-created_date', limit: 100 },
      );
      setItems(page.items || []);
    } catch {
      setError(t('inspiration.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [gatheringId, t]);

  useEffect(() => { load(); }, [load]);

  const votes = (item) => voteSummary(item);

  const active = items.filter((i) => i.status !== 'filed');
  const readyCount = active.filter((i) => { const v = votes(i); return v.up >= 2 && v.score >= 2; }).length;

  // One bucket per filter, computed once: the chips show their own count (so a
  // filter never looks empty until you tap it) and the list reuses the bucket.
  const buckets = useMemo(() => ({
    all: items,
    mine: items.filter((i) => i.created_by_id === user?.id),
    top: active.filter((i) => votes(i).score > 0),
    unreviewed: active.filter((i) => { const v = votes(i); return v.up === 0 && v.down === 0; }),
    rejected: active.filter((i) => { const v = votes(i); return v.down > v.up; }),
  }), [items, user?.id]);

  const filters = ['all', 'mine', 'top', 'unreviewed', 'rejected'].map((key) => ({
    key,
    label: `${t(`inspiration.filters.${key}`)} ${buckets[key].length}`,
  }));

  const visible = useMemo(() => [...(buckets[filter] || items)].sort((a, b) => {
    const fa = a.status === 'filed' ? 1 : 0;
    const fb = b.status === 'filed' ? 1 : 0;
    if (fa !== fb) return fa - fb;
    const byScore = votes(b).score - votes(a).score;
    if (byScore) return byScore;
    return new Date(b.created_date) - new Date(a.created_date);
  }), [buckets, filter, items]);

  const days = useMemo(() => {
    const set = new Set(journeyItems.map((i) => i.start_datetime && dayKey(i.start_datetime)).filter(Boolean));
    const out = [...set].sort();
    if (!out.length) {
      for (let i = 0; i < 7; i += 1) {
        const d = new Date();
        d.setDate(d.getDate() + i);
        out.push(dayKey(d.toISOString()));
      }
    }
    return out;
  }, [journeyItems]);

  // How far each idea sits from the closest planned stop, so the inbox reads
  // against the real route ("0.8 km from Osteria") instead of as a bare list.
  const nearestById = useMemo(() => {
    const stops = journeyItems
      .map((it) => ({
        title: it.title,
        lat: it.place?.lat ?? it.to_place?.lat,
        lng: it.place?.lng ?? it.to_place?.lng,
      }))
      .filter((s) => typeof s.lat === 'number' && typeof s.lng === 'number');
    const out = {};
    if (!stops.length) return out;
    items.forEach((idea) => {
      const loc = idea.location;
      if (typeof loc?.lat !== 'number' || typeof loc?.lng !== 'number') return;
      let best = null;
      stops.forEach((stop) => {
        const km = haversineKm(loc, stop);
        if (km != null && (!best || km < best.km)) best = { title: stop.title, km };
      });
      if (best) out[idea.id] = { ...best, km: Math.round(best.km * 10) / 10 };
    });
    return out;
  }, [items, journeyItems]);

  // Hand the journey a specific day, so "see this day" lands where the reader
  // is looking instead of at today.
  function openDay(day) {
    markJourneyDay(day);
    navigate(`/gathering/${gatheringId}/journey`);
  }

  async function handleVote(idea, vote) {
    if (!canParticipate) {
      // Never a silent no-op: a viewer who reaches a vote control is told why.
      toast({ title: t('inspiration.viewerTitle'), description: t('inspiration.viewerBody') });
      return;
    }
    if (busyVote[idea.id] || !user?.id) return;
    const previous = idea;
    const optimistic = nextVoteState(idea, user.id, vote);

    // Optimistic: the tap lands immediately; a failure restores the exact item.
    setItems((list) => list.map((it) => (it.id === idea.id
      ? { ...it, vote_up_user_ids: optimistic.vote_up_user_ids, vote_down_user_ids: optimistic.vote_down_user_ids }
      : it)));
    setBusyVote((b) => ({ ...b, [idea.id]: true }));
    try {
      const res = await base44.functions.invoke('voteInspiration', { item_id: idea.id, vote });
      const data = res.data || res;
      setItems((list) => list.map((it) => (it.id === idea.id
        ? { ...it, vote_up_user_ids: data.vote_up_user_ids || [], vote_down_user_ids: data.vote_down_user_ids || [] }
        : it)));
    } catch {
      setItems((list) => list.map((it) => (it.id === idea.id ? previous : it)));
      toast({ title: t('inspiration.voteFailed'), variant: 'destructive' });
    } finally {
      setBusyVote((b) => { const next = { ...b }; delete next[idea.id]; return next; });
    }
  }

  async function handleRemove(idea) {
    setRemovingId(idea.id);
    try {
      await base44.entities.InspirationItem.delete(idea.id);
      setItems((list) => list.filter((it) => it.id !== idea.id));
      setRemoveTarget(null);
      toast({ title: t('inspiration.removed') });
    } catch {
      toast({ title: t('inspiration.removeFailed'), variant: 'destructive' });
    } finally {
      setRemovingId('');
    }
  }

  function handleFiled(journeyItem, filedIdea) {
    setItems((list) => list.map((it) => (it.id === filedIdea.id
      ? { ...it, status: 'filed', filed_item_id: journeyItem.id, filed_day: filedIdea.filed_day || '' }
      : it)));
    toast({
      title: t('inspiration.filed'),
      description: filedIdea.filed_day
        ? t('inspiration.filedBody', { title: journeyItem.title, day: fmt.formatDate(filedIdea.filed_day) })
        : t('inspiration.filedNoDay', { title: journeyItem.title }),
    });
    silentRefresh?.();
  }

  function handleSaved() {
    load();
  }

  return (
    <div>
      <StickyBar footer={<FilterChips options={filters} value={filter} onChange={setFilter} />}>
        <Button
          variant="default"
          size="icon"
          className="shrink-0"
          onClick={() => navigate(`/gathering/${gatheringId}/journey`)}
          aria-label={t('detailActionBar.backToPrevious')}
        >
          <ArrowLeft />
        </Button>
        <div className="min-w-0">
          <p className="font-display text-base font-bold text-ink-deep leading-tight truncate">{t('inspiration.title')}</p>
          {/* The group itself is one tap away: ideas belong to these people. */}
          <button
            type="button"
            onClick={() => navigate(`/gathering/${gatheringId}/members`)}
            aria-label={t('inspiration.openMembers')}
            className="flex items-center gap-1 text-[0.65rem] text-ink-deep/55 hover:text-ink-deep/85 transition-colors min-w-0"
          >
            <Users className="w-3 h-3 shrink-0" />
            <span className="truncate">
              {t('inspiration.count', { count: active.length })} · {t('inspiration.membersCount', { count: members.length })}
            </span>
          </button>
        </div>
        <div className="ml-auto flex items-center gap-2 shrink-0">
          <Button variant="outline" size="icon" onClick={load} aria-label={t('inspiration.refresh')} title={t('inspiration.refresh')}>
            <RefreshCw />
          </Button>
          {canParticipate && (
            <Button size="sm" onClick={() => setAddOpen(true)}>
              <Plus />
              <span className="hidden sm:inline">{t('inspiration.add')}</span>
            </Button>
          )}
        </div>
      </StickyBar>

      <div className="mt-5 space-y-3">
        {!canParticipate && (
          <div className="tt-ink-panel p-3.5 flex items-start gap-3">
            <Eye className="w-4 h-4 text-ink-deep/60 mt-0.5 shrink-0" />
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-ink-deep">{t('inspiration.viewerTitle')}</p>
              <p className="text-xs text-ink-deep/55 mt-0.5">{t('inspiration.viewerBody')}</p>
            </div>
          </div>
        )}

        {loading ? (
          <div className="space-y-3">
            <Skeleton tone="cream" className="h-24 w-full" />
            <Skeleton tone="cream" className="h-32 w-full" />
            <Skeleton tone="cream" className="h-32 w-full" />
          </div>
        ) : error ? (
          <EmptyState
            icon={Lightbulb}
            title={t('inspiration.loadFailedTitle')}
            body={error}
            action={<Button onClick={load}>{t('common.tryAgain')}</Button>}
          />
        ) : (
          <>
            <PlanningSummary days={days} journeyItems={journeyItems} readyCount={readyCount} onOpenDay={openDay} />

            {visible.length === 0 ? (
              <EmptyState
                icon={Lightbulb}
                title={items.length ? t('inspiration.emptyFilterTitle') : t('inspiration.emptyTitle')}
                body={items.length ? t('inspiration.emptyFilterBody') : t('inspiration.emptyBody')}
                action={canParticipate && !items.length ? (
                  <Button onClick={() => setAddOpen(true)}>
                    <Plus /> {t('inspiration.add')}
                  </Button>
                ) : undefined}
              />
            ) : (
              <div className="space-y-3">
                {visible.map((idea) => (
                  <InspirationCard
                    key={idea.id}
                    idea={idea}
                    members={members}
                    myUserId={user?.id}
                    canVote={canParticipate}
                    canAdd={canParticipate}
                    voting={!!busyVote[idea.id]}
                    removing={removingId === idea.id}
                    nearest={nearestById[idea.id]}
                    onVote={(vote) => handleVote(idea, vote)}
                    onSend={() => setSendTarget(idea)}
                    onRemove={() => setRemoveTarget(idea)}
                    onOpenFiledDay={idea.filed_day ? () => openDay(idea.filed_day) : undefined}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <InspirationAddSheet
        open={addOpen}
        onOpenChange={setAddOpen}
        gatheringId={gatheringId}
        onSaved={handleSaved}
      />
      <SendToItinerarySheet
        open={!!sendTarget}
        onOpenChange={(open) => { if (!open) setSendTarget(null); }}
        idea={sendTarget}
        days={days}
        journeyItems={journeyItems}
        onFiled={handleFiled}
      />
      <RemoveIdeaDialog
        idea={removeTarget}
        open={!!removeTarget}
        busy={!!removingId}
        onOpenChange={(open) => { if (!open && !removingId) setRemoveTarget(null); }}
        onConfirm={() => removeTarget && handleRemove(removeTarget)}
      />
    </div>
  );
}