import React from 'react';
import { useI18n } from '@/lib/i18n';

// When the app is used, hour by hour in the owner's timezone. The quiet hours
// are as informative as the peaks: they say when a reminder would land unread.
export default function AdminHoursStrip({ hours = [] }) {
  const { t } = useI18n();
  if (hours.length !== 24) return null;
  const max = Math.max(1, ...hours);

  return (
    <div className="tt-card p-4 min-w-0">
      <p className="tt-label text-ink-deep/45 mb-3">{t('admin.hoursTitle')}</p>
      <div className="flex items-end gap-[2px] h-16">
        {hours.map((count, hour) => (
          <div
            key={hour}
            title={`${hour}h · ${count}`}
            className="flex-1 rounded-[2px]"
            style={{
              height: `${Math.max(6, (count / max) * 100)}%`,
              background: count ? 'hsl(var(--terra) / 0.75)' : 'hsl(var(--ink-charcoal) / 0.3)',
            }}
          />
        ))}
      </div>
      <div className="flex justify-between text-[0.65rem] text-ink-deep/40 mt-2">
        <span>0h</span>
        <span>12h</span>
        <span>23h</span>
      </div>
    </div>
  );
}