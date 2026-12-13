import React from 'react';
import MemberAvatar from '@/components/tt/MemberAvatar';
import AvatarStack from '@/components/tt/AvatarStack';

// First name only: a family row lists its people compactly under the household
// name, where full names would wrap and bury the family itself.
export function firstName(member) {
  return (member?.display_name || member?.full_name || '').trim().split(/\s+/)[0] || '';
}

// One expense PARTY — a household (avatar stack + family name + its people) or
// a single person. The amount or action belongs to the caller, so this is only
// the identity block: it keeps "paid by" and "split between" on the same rule,
// where a family is always one party and never a list of individuals.
export default function UnitIdentity({ unit, members = [], size = 'xs' }) {
  const isFamily = unit?.type === 'family';
  const people = isFamily && unit.members?.length ? unit.members : members;
  if (!people.length) return null;
  const names = people.map(firstName).filter(Boolean).join(', ');
  return (
    <div className="flex items-center gap-3 min-w-0 flex-1">
      {isFamily
        ? <AvatarStack people={people} max={4} size={size} />
        : <MemberAvatar member={people[0]} size={size} />}
      <div className="min-w-0">
        <p className="text-sm font-semibold text-ink-deep truncate">
          {isFamily ? (unit.name || names || '—') : (people[0].full_name || '—')}
        </p>
        {isFamily && names && (
          <p className="text-[0.6875rem] text-ink-deep/45 truncate">{names}</p>
        )}
      </div>
    </div>
  );
}