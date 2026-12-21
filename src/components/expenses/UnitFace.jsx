import React from 'react';
import MemberAvatar from '@/components/tt/MemberAvatar';
import AvatarStack from '@/components/tt/AvatarStack';

// One expense PARTY on screen: an individual, or a whole household shown as a
// stack of its faces. Shared by the settle-up rows and the "who settles with
// you" list so a family always reads the same way in both places.
export function unitLabel(unit) {
  return unit?.type === 'family' ? unit.name : (unit?.members?.[0]?.full_name || '—');
}

export default function UnitFace({ unit, size = 'sm' }) {
  if (unit?.type === 'family') return <AvatarStack people={unit.members} max={3} size={size === 'sm' ? 'xs' : size} />;
  return <MemberAvatar member={unit?.members?.[0]} size={size} />;
}