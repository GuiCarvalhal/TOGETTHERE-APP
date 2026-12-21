import React from 'react';
import { Loader2, UserMinus } from 'lucide-react';
import MemberAvatar from '@/components/tt/MemberAvatar';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';

// One marked friend. Removing is a single tap and reversible (mark the person
// again from the list right below), so it needs no confirmation step.
export default function FriendRow({ friend, removing, onRemove }) {
  const { t } = useI18n();
  const name = friend.full_name || friend.email || '';

  return (
    <div className="flex items-center gap-3 px-3 py-2.5">
      <MemberAvatar member={{ full_name: name, photo: friend.photo }} size="sm" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-ink-deep truncate">{name}</span>
        {friend.email ? (
          <span className="block text-[11px] text-ink-deep/45 truncate">{friend.email}</span>
        ) : null}
      </span>
      <Button
        variant="ghost"
        size="icon"
        onClick={() => onRemove(friend)}
        disabled={removing}
        aria-label={t('friends.remove', { name })}
        title={t('friends.remove', { name })}
      >
        {removing ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserMinus className="w-4 h-4" />}
      </Button>
    </div>
  );
}