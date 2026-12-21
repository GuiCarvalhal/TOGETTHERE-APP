import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { ChevronRight, UsersRound } from 'lucide-react';
import AvatarStack from '@/components/tt/AvatarStack';
import { Skeleton } from '@/components/tt/Skeleton';
import FriendIndicator from '@/components/friends/FriendIndicator';
import { buildFriendIndicators, rotateIndicators } from '@/lib/friendStats';
import { useI18n } from '@/lib/i18n';

const HOME_INDICATORS = 2;

// Home box: how your circle compares to you — most trips together, most places
// in common, who paid the most for you, who is ahead on awards. Two of those
// rotate into view on every visit, so the box keeps showing something new.
// The whole card opens the friends page. Loads on its own; a failed load simply
// shows the empty state.
export default function FriendsCaixa() {
  const { t } = useI18n();
  const [data, setData] = useState(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await base44.functions.invoke('getFriendStats', {});
        if (active) setData(res.data || res);
      } catch {
        if (active) setData({ friendCount: 0, me: null, friends: [] });
      }
    })();
    return () => { active = false; };
  }, []);

  const friends = data?.friends || [];
  const friendCount = data?.friendCount || 0;
  const indicators = useMemo(
    () => rotateIndicators(buildFriendIndicators(data), HOME_INDICATORS),
    [data]
  );

  return (
    <Link
      to="/account/friends"
      className="tt-card block p-4 sm:p-5 space-y-3.5 transition-colors hover:bg-foreground/[0.03]"
    >
      <div className="flex items-center gap-2">
        <UsersRound className="w-4 h-4 text-terra-coral shrink-0" />
        <h3 className="font-display text-lg font-bold text-ink-deep flex-1 min-w-0 truncate">
          {t('friends.boxTitle')}
        </h3>
        <ChevronRight className="w-4 h-4 text-ink-deep/35 shrink-0" />
      </div>

      {data === null ? (
        <div className="space-y-2">
          <Skeleton className="h-4 w-1/3" tone="cream" />
          <Skeleton className="h-12 w-full" tone="cream" />
          <Skeleton className="h-12 w-full" tone="cream" />
        </div>
      ) : friendCount === 0 ? (
        <p className="text-sm text-ink-deep/65">{t('friends.boxEmpty')}</p>
      ) : (
        <>
          <div className="flex items-center gap-2.5 min-w-0">
            <AvatarStack people={friends} size="sm" />
            <span className="text-xs font-semibold text-ink-deep/55 truncate">
              {t('friends.friendCount', { count: friendCount })}
            </span>
          </div>

          {indicators.length ? (
            <div className="space-y-2">
              {indicators.map((indicator) => (
                <FriendIndicator key={indicator.id} indicator={indicator} />
              ))}
            </div>
          ) : (
            <p className="text-sm text-ink-deep/65">{t('friends.circleEmpty')}</p>
          )}
        </>
      )}
    </Link>
  );
}