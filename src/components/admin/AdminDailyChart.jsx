import React from 'react';
import { useI18n } from '@/lib/i18n';

// Views per day across the whole window. Bars only: the shape is the message,
// and every bar carries its own date and count on hover/tap.
export default function AdminDailyChart({ daily = [] }) {
  const { t, fmt } = useI18n();
  if (!daily.length) return null;
  const max = Math.max(1, ...daily.map((d) => d.views));

  return (
    <div className="tt-card p-4 min-w-0">
      <p className="tt-label text-ink-deep/45 mb-3">{t('admin.dailyTitle')}</p>
      <div className="flex items-end gap-[3px] h-28">
        {daily.map((d) => (
          <div
            key={d.date}
            title={`${fmt.formatDate(d.date)} · ${d.views}`}
            className="flex-1 rounded-t-[3px] bg-terra/60 hover:bg-terra transition-colors min-w-[2px]"
            style={{ height: `${Math.max(4, (d.views / max) * 100)}%` }}
          />
        ))}
      </div>
      <div className="flex justify-between text-[0.65rem] text-ink-deep/40 mt-2">
        <span>{fmt.formatDate(daily[0].date)}</span>
        <span>{fmt.formatDate(daily[daily.length - 1].date)}</span>
      </div>
    </div>
  );
}