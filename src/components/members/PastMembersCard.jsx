import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { useToast } from '@/components/ui/use-toast';
import { useI18n } from '@/lib/i18n';
import MemberAvatar from '@/components/tt/MemberAvatar';
import Skeleton from '@/components/tt/Skeleton';
import { Check, History, Loader2, Plus } from 'lucide-react';

// "People from previous gatherings" — accounts you have already traveled with,
// addable in ONE TAP straight into this gathering, no invite link needed.
// Rendered INSIDE the invite flyover, always ABOVE the invite links.
//
// Permission mirrors the invite-link rule (owner / admin / member can share
// links, so they can add from this list too). When the role cannot add, the rows
// are rendered visibly disabled with the reason stated above them — a tap never
// silently does nothing.
export default function PastMembersCard({ gatheringId, onAdded, canAdd = true }) {
  const { t } = useI18n();
  const { toast } = useToast();
  const [candidates, setCandidates] = useState(null);
  const [addingId, setAddingId] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await base44.functions.invoke('getPastMemberCandidates', { gathering_id: gatheringId });
        const data = res.data || res;
        if (active) setCandidates(data.candidates || []);
      } catch {
        if (active) setCandidates([]);
      }
    })();
    return () => { active = false; };
  }, [gatheringId]);

  // One tap = one add. The row leaves the list as soon as the backend confirms,
  // and onAdded() re-reads the gathering so the member list and counts update
  // without a manual refresh.
  async function addOne(c) {
    if (!canAdd || busy) return;
    const name = c.full_name || c.first_name;
    setBusy(true);
    setAddingId(c.user_id);
    try {
      const res = await base44.functions.invoke('addPastMembers', {
        gathering_id: gatheringId,
        user_ids: [c.user_id],
      });
      const data = res.data || res;
      const added = data.added || [];
      const failed = data.failed || [];

      if (added.length) {
        toast({ title: t('members.pastAddedOne', { name }) });
        setCandidates((prev) => (prev || []).filter((x) => x.user_id !== c.user_id));
        if (onAdded) onAdded();
      } else if (data.skipped) {
        // Already in the gathering (added from another device or by someone
        // else): drop the row and say so instead of leaving a dead entry.
        toast({ title: t('members.pastAlreadyMember', { name }) });
        setCandidates((prev) => (prev || []).filter((x) => x.user_id !== c.user_id));
        if (onAdded) onAdded();
      }
      if (failed.length) {
        toast({ title: t('members.pastAddFailed', { name }), variant: 'destructive' });
      }
    } catch (e) {
      toast({
        title: e.response?.data?.error || e.message || t('members.pastAddFailed', { name }),
        variant: 'destructive',
      });
    } finally {
      setBusy(false);
      setAddingId('');
    }
  }

  return (
    <section className="space-y-2.5">
      <div className="flex items-center gap-2">
        <History className="w-3.5 h-3.5 text-terra-deep" />
        <h3 className="tt-label text-ink-deep/55">{t('members.pastTitle')}</h3>
        {candidates && candidates.length > 0 && (
          <span className="text-xs text-ink-deep/40">· {candidates.length}</span>
        )}
      </div>

      {candidates === null ? (
        <div className="space-y-3">
          {[0, 1].map((i) => (
            <div key={i} className="flex items-center gap-3 rounded-2xl border border-ink-charcoal/15 bg-card p-3">
              <Skeleton className="w-9 h-9 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3.5 w-1/3" tone="cream" />
              </div>
            </div>
          ))}
        </div>
      ) : candidates.length === 0 ? (
        <div className="rounded-2xl border border-ink-charcoal/15 bg-card p-5 text-center">
          <p className="text-sm font-semibold text-ink-deep">{t('members.pastEmpty')}</p>
          <p className="text-xs text-ink-deep/55 mt-1 leading-relaxed">{t('members.pastEmptyBody')}</p>
          <Link
            to="/account/friends"
            className="inline-block mt-2 text-xs font-semibold text-terra-deep hover:underline"
          >
            {t('members.pastManageFriends')}
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Reason stated BEFORE any tap when the role cannot add. */}
          <p className="text-xs text-ink-deep/55">
            {canAdd ? t('members.pastTapHint') : t('members.pastNoPermission')}
          </p>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
            {candidates.map((c) => {
              const adding = addingId === c.user_id;
              const displayName = c.full_name || c.first_name;
              const sharedNames = (c.shared_gathering_names || []).join(', ');
              return (
                <button
                  key={c.user_id}
                  type="button"
                  onClick={() => addOne(c)}
                  disabled={!canAdd || busy}
                  aria-label={canAdd ? t('members.pastAddPerson', { name: displayName }) : t('members.pastNoPermission')}
                  title={displayName}
                  className={`flex items-center gap-3 rounded-2xl border p-3 text-left transition-all min-w-0 w-full ${
                    canAdd
                      ? 'border-ink-charcoal/15 bg-card hover:bg-cream-pale active:scale-[0.99]'
                      : 'border-ink-charcoal/10 bg-card opacity-55 cursor-not-allowed'
                  }`}
                >
                  <MemberAvatar member={{ full_name: displayName, photo: c.photo }} size="sm" />
                  {/* Two fixed lines (name, then shared-gathering context) so the
                      row height never jumps between candidates. */}
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm leading-5 font-semibold text-ink-deep truncate">
                      {displayName}
                    </span>
                    <span className="block text-[11px] leading-4 text-ink-deep/50 truncate">
                      {adding
                        ? t('members.pastAdding')
                        : sharedNames
                          ? t('members.pastSharedGatherings', { names: sharedNames })
                          : ''}
                    </span>
                  </span>
                  <span className="w-5 h-5 flex items-center justify-center shrink-0 text-terra-deep">
                    {adding ? <Loader2 className="w-4 h-4 animate-spin" /> : canAdd ? <Plus className="w-4 h-4" /> : <Check className="w-4 h-4 opacity-40" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}