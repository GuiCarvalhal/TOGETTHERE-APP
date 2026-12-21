import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { UsersRound } from 'lucide-react';
import AccountAreaHeader from '@/components/account/AccountAreaHeader';
import FriendRow from '@/components/friends/FriendRow';
import FriendCandidates from '@/components/friends/FriendCandidates';
import FriendIndicator from '@/components/friends/FriendIndicator';
import Skeleton from '@/components/tt/Skeleton';
import { addFriend, loadFriends, removeFriend } from '@/lib/friends';
import { buildFriendIndicators } from '@/lib/friendStats';
import { useToast } from '@/components/ui/use-toast';
import { useI18n } from '@/lib/i18n';

// Friends area of the account flow: the people the owner marked, plus everyone
// they have shared a gathering with, ready to be marked. The mark is one-way and
// immediate, so a host can add a friend to a trip without waiting for anything.
export default function AccountAreaFriends() {
  const { t } = useI18n();
  const { toast } = useToast();
  const [friends, setFriends] = useState(null);
  const [stats, setStats] = useState(null);
  const [people, setPeople] = useState([]);
  const [error, setError] = useState('');
  const [addingId, setAddingId] = useState('');
  const [removingId, setRemovingId] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [rows, candidatesRes, statsRes] = await Promise.all([
        loadFriends(),
        base44.functions.invoke('getFamilyCandidates', {}).catch(() => null),
        base44.functions.invoke('getFriendStats', {}).catch(() => null),
      ]);
      setFriends(rows);
      const payload = candidatesRes ? (candidatesRes.data || candidatesRes) : {};
      setPeople(payload.candidates || []);
      setStats(statsRes ? (statsRes.data || statsRes) : null);
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || '');
      setFriends([]);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Current account name/photo for each mark: the snapshot on the row is only a
  // fallback, so a renamed friend always reads with their real name.
  const personById = useMemo(
    () => new Map(people.map((p) => [p.user_id, p])),
    [people]
  );
  const friendIds = new Set((friends || []).map((f) => f.friend_user_id));
  const addable = people.filter((p) => !friendIds.has(p.user_id));

  // Up to three comparative indicators — the community read of this circle.
  const indicators = useMemo(() => buildFriendIndicators(stats).slice(0, 10), [stats]);

  async function handleAdd(person) {
    setAddingId(person.user_id);
    try {
      await addFriend(person);
      await load();
      toast({ title: t('friends.added', { name: person.full_name }) });
    } catch (e) {
      toast({ title: e?.message || t('friends.addFailed'), variant: 'destructive' });
    } finally {
      setAddingId('');
    }
  }

  async function handleRemove(friend) {
    setRemovingId(friend.id);
    try {
      await removeFriend(friend.id);
      await load();
      toast({ title: t('friends.removed', { name: friend.full_name || '' }) });
    } catch (e) {
      toast({ title: e?.message || t('friends.removeFailed'), variant: 'destructive' });
    } finally {
      setRemovingId('');
    }
  }

  return (
    <>
      <AccountAreaHeader Icon={UsersRound} titleKey="account.menuFriends" descKey="account.secFriendsDesc" />

      {friends === null ? (
        <div className="tt-card p-4 space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="w-9 h-9 rounded-full" />
              <Skeleton className="h-3.5 flex-1" tone="cream" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="tt-card p-6 text-center">
          <p className="text-sm text-ink-deep/60">{error || t('friends.loadFailed')}</p>
        </div>
      ) : (
        <div className="space-y-6">
          {indicators.length ? (
            <section className="space-y-2.5">
              <h2 className="tt-label text-ink-deep/50">{t('friends.circleTitle')}</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                {indicators.map((indicator) => (
                  <FriendIndicator key={indicator.id} indicator={indicator} variant="card" />
                ))}
              </div>
            </section>
          ) : null}

          <section className="tt-card-hairline overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-ink-charcoal/10">
              <h2 className="tt-label text-ink-deep/50">{t('friends.listTitle')}</h2>
              <span className="text-xs text-ink-deep/40">
                {t('friends.friendCount', { count: friends.length })}
              </span>
            </div>
            {friends.length === 0 ? (
              <div className="px-4 py-6 text-center">
                <p className="text-sm font-semibold text-ink-deep">{t('friends.listEmpty')}</p>
                <p className="text-xs text-ink-deep/55 mt-1 leading-relaxed">{t('friends.listEmptyBody')}</p>
              </div>
            ) : (
              <div className="divide-y divide-ink-charcoal/10">
                {friends.map((row) => {
                  const current = personById.get(row.friend_user_id);
                  return (
                    <FriendRow
                      key={row.id}
                      friend={{
                        id: row.id,
                        full_name: current?.full_name || row.friend_name,
                        email: current?.email || row.friend_email,
                        photo: current?.photo || row.friend_photo,
                      }}
                      removing={removingId === row.id}
                      onRemove={handleRemove}
                    />
                  );
                })}
              </div>
            )}
          </section>

          <section className="space-y-2.5">
            <div>
              <h2 className="tt-label text-ink-deep/50">{t('friends.addTitle')}</h2>
              <p className="text-xs text-ink-deep/55 mt-1">
                {addable.length ? t('friends.addHint') : t('friends.noCandidatesBody')}
              </p>
            </div>
            {addable.length > 0 ? (
              <FriendCandidates people={addable} addingId={addingId} onAdd={handleAdd} />
            ) : null}
          </section>
        </div>
      )}
    </>
  );
}