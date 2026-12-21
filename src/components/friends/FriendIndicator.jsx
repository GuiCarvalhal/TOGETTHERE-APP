import React from 'react';
import MemberAvatar from '@/components/tt/MemberAvatar';
import { useI18n } from '@/lib/i18n';

// One friend comparison. "row" is the compact line Home shows, "card" is the
// comparative tile the friends page uses — same numbers, different shape. The
// optional detail is the trip the number comes from (the last one, the next one,
// the longest one), so a count always has a place behind it.
export default function FriendIndicator({ indicator, variant = 'row' }) {
  const { t } = useI18n();
  const friend = indicator.friend || {};
  const firstName = String(friend.full_name || '').split(/\s+/)[0] || friend.full_name || '';
  const sameDay = (indicator.id === 'lastTrip' || indicator.id === 'upcoming') && !indicator.value;
  const value = indicator.ongoing
    ? t('friends.indOngoing')
    : sameDay
      ? t('friends.indToday')
      : t(`friends.indValue.${indicator.id}`, { count: indicator.value });
  const label = t(`friends.ind.${indicator.id}`);
  const detail = indicator.detail ? String(indicator.detail) : '';
  const diff = indicator.id === 'awards' ? Number(indicator.diff) || 0 : 0;
  const note = diff > 0
    ? t('friends.indAhead', { count: diff })
    : diff < 0
      ? t('friends.indBehind', { count: Math.abs(diff) })
      : t('friends.indTied');

  if (variant === 'card') {
    return (
      <div className="tt-card-hairline p-3 flex flex-col items-center text-center gap-1 min-w-0">
        <MemberAvatar member={{ full_name: friend.full_name, photo: friend.photo }} size="md" ring />
        <p className="tt-label text-ink-deep/45 leading-tight mt-1">{label}</p>
        <p className="text-sm font-bold text-ink-deep leading-tight truncate max-w-full">{firstName}</p>
        <p className="text-xs font-semibold text-terra-deep leading-tight">{value}</p>
        {detail ? (
          <p className="text-[10px] text-ink-deep/45 leading-tight truncate max-w-full">{detail}</p>
        ) : null}
        {indicator.id === 'awards' ? (
          <p className="text-[11px] text-ink-deep/50 leading-tight">{note}</p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 rounded-2xl border border-ink-charcoal/12 bg-cream-pale/60 p-2.5">
      <MemberAvatar member={{ full_name: friend.full_name, photo: friend.photo }} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="tt-label text-ink-deep/45 truncate">{label}</p>
        <p className="text-sm font-semibold text-ink-deep truncate">{firstName}</p>
        <p className="text-[11px] text-ink-deep/55 truncate">
          {value}{indicator.id === 'awards' && diff ? ` · ${note}` : ''}{detail ? ` · ${detail}` : ''}
        </p>
      </div>
    </div>
  );
}