import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { ChevronRight, UsersRound } from 'lucide-react';
import MemberAvatar from '@/components/tt/MemberAvatar';
import { Skeleton } from '@/components/tt/Skeleton';
import { countryName, flagEmoji } from '@/lib/passport';
import { useI18n } from '@/lib/i18n';

// Home box: what the people marked as friends are up to. Only three real,
// cheap signals — trips you are both on, the newest passport stamps they added,
// and how many friends are marked. Loads on its own so Home's main payload is
// untouched; a failed load simply shows the empty state.
export default function FriendsCaixa() {
  const { t, fmt } = useI18n();
  const [data, setData] = useState(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await base44.functions.invoke('getFriendsPulse', {});
        if (active) setData(res.data || res);
      } catch {
        if (active) setData({ friendCount: 0, trips: [], stamps: [] });
      }
    })();
    return () => { active = false; };
  }, []);

  const trips = data?.trips || [];
  const stamps = data?.stamps || [];
  const friendCount = data?.friendCount || 0;

  const whenLabel = (trip) => {
    if (trip.ongoing) return t('friends.tripsNow');
    if (trip.days_until <= 0) return t('friends.tripsToday');
    if (trip.days_until === 1) return t('friends.tripsTomorrow');
    return t('friends.tripsIn', { count: trip.days_until });
  };

  return (
    <div className="tt-card p-4 sm:p-5 space-y-4">
      <div className="flex items-center gap-2">
        <UsersRound className="w-4 h-4 text-terra-coral shrink-0" />
        <h3 className="font-display text-lg font-bold text-ink-deep flex-1 min-w-0 truncate">
          {t('friends.boxTitle')}
        </h3>
        <Link
          to="/account/friends"
          className="inline-flex items-center gap-1 text-xs font-semibold text-terra-deep hover:underline shrink-0"
        >
          {t('friends.openFriends')}
          <ChevronRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {data === null ? (
        <div className="space-y-2">
          <Skeleton className="h-4 w-1/3" tone="cream" />
          <Skeleton className="h-12 w-full" tone="cream" />
          <Skeleton className="h-4 w-1/4" tone="cream" />
        </div>
      ) : friendCount === 0 ? (
        <p className="text-sm text-ink-deep/65">{t('friends.boxEmpty')}</p>
      ) : (
        <>
          {trips.length > 0 ? (
            <section className="space-y-2">
              <p className="tt-label text-ink-deep/45">{t('friends.tripsTitle')}</p>
              <div className="space-y-2">
                {trips.map((trip) => (
                  <Link
                    key={trip.gathering_id}
                    to={`/gathering/${trip.gathering_id}/journey`}
                    className="flex items-center gap-3 rounded-2xl border border-ink-charcoal/12 bg-cream-pale/60 p-2.5 transition-colors hover:bg-foreground/5"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-ink-deep truncate">{trip.name}</span>
                      <span className="block text-[11px] text-ink-deep/55 truncate">
                        {whenLabel(trip)} · {(trip.friends || []).map((f) => f.full_name.split(' ')[0]).join(', ')}
                      </span>
                    </span>
                    <span className="flex -space-x-2 shrink-0">
                      {(trip.friends || []).slice(0, 3).map((f) => (
                        <span key={f.user_id} className="rounded-full ring-2 ring-card">
                          <MemberAvatar member={f} size="xs" />
                        </span>
                      ))}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}

          {stamps.length > 0 ? (
            <section className="space-y-2">
              <p className="tt-label text-ink-deep/45">{t('friends.stampsTitle')}</p>
              <div className="flex flex-wrap gap-2">
                {stamps.map((stamp) => (
                  <span
                    key={`${stamp.user_id}-${stamp.country_code}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-ink-charcoal/12 bg-card px-2.5 py-1"
                  >
                    <span className="text-sm leading-none">{flagEmoji(stamp.country_code)}</span>
                    <span className="text-[11px] font-semibold text-ink-deep/75 truncate max-w-[9rem]">
                      {countryName(stamp.country_code, fmt.locale)}
                    </span>
                    <span className="text-[11px] text-ink-deep/40 truncate max-w-[7rem]">
                      {stamp.full_name.split(' ')[0]}
                    </span>
                  </span>
                ))}
              </div>
            </section>
          ) : null}

          {trips.length === 0 && stamps.length === 0 ? (
            <p className="text-sm text-ink-deep/65">{t('friends.pulseEmpty')}</p>
          ) : null}
        </>
      )}
    </div>
  );
}