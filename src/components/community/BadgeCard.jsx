import React from 'react';
import AvatarStack from '@/components/tt/AvatarStack';
import BadgeInkRing from '@/components/community/BadgeInkRing';
import { useI18n } from '@/lib/i18n';

// One award tile. Every award is stamped as an ink ring whose intensity climbs
// with the level; locked tiles keep the same ring in grey and show the
// requirement instead of a counter, so the two states are unmistakable.
export default function BadgeCard({ badge, locked = false, peers = [] }) {
  const { t } = useI18n();
  const name = `${t(`badges.topic.${badge.topic.id}`)} · ${t(`badges.level${badge.level}`)}`;
  const requirement = t('badges.requirement', {
    count: badge.target,
    unit: t(badge.topic.unitKey, { count: badge.target }),
  });

  return (
    <div
      className={`rounded-2xl border p-3 min-w-0 ${locked ? 'border-ink-charcoal/15 bg-foreground/5' : ''}`}
      title={name}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <div className={`w-11 shrink-0 ${locked ? 'opacity-80' : ''}`}>
          <BadgeInkRing topic={badge.topic} level={badge.level} locked={locked} />
        </div>
        <div className="min-w-0 flex-1">
          <p className={`text-xs font-bold leading-tight ${locked ? 'text-ink-deep/45' : 'text-ink-deep'}`}>
            {t(`badges.topic.${badge.topic.id}`)}
          </p>
          <p className={`text-[0.6875rem] leading-tight mt-0.5 ${locked ? 'text-ink-deep/35' : 'text-terra-deep/80'}`}>
            {t(`badges.level${badge.level}`)}
          </p>
        </div>
      </div>
      <div className="mt-2 flex items-end justify-between gap-1.5">
        <p className={`text-[0.6875rem] leading-snug break-words ${locked ? 'text-ink-deep/40' : 'text-ink-deep/60'}`}>
          {locked ? requirement : t('badges.progress', { current: badge.target, target: badge.target })}
        </p>
        {!locked && peers.length ? (
          <AvatarStack people={peers} max={2} size="xs" ringClass="ring-card" />
        ) : null}
      </div>
    </div>
  );
}