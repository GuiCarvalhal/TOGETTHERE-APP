import React from 'react';
import { useI18n } from '@/lib/i18n';

// One card per person: how much they use the app, how long they stay, and where
// they spend that time — the answer to "quem está acessando e como usa".
export default function AdminUsersTable({ users = [] }) {
  const { t, fmt } = useI18n();

  if (!users.length) {
    return <p className="text-sm text-ink-deep/55 px-1">{t('admin.users.empty')}</p>;
  }

  return (
    <div className="space-y-3">
      {users.map((u) => (
        <div key={u.id || u.email} className="tt-card p-4 min-w-0">
          <div className="flex items-start justify-between gap-3 min-w-0">
            <div className="min-w-0">
              <p className="text-sm font-bold text-ink-deep truncate">{u.name || u.email || '—'}</p>
              <p className="text-xs text-ink-deep/50 truncate">{u.email}</p>
            </div>
            <span className="tt-stamp border-terra/25 bg-terra/10 text-terra-deep shrink-0">
              {fmt.formatNumber(u.views)}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 mt-3">
            <div className="min-w-0">
              <p className="tt-label text-ink-deep/40">{t('admin.users.sessions')}</p>
              <p className="text-sm font-semibold text-ink-deep mt-0.5">{fmt.formatNumber(u.sessions)}</p>
            </div>
            <div className="min-w-0">
              <p className="tt-label text-ink-deep/40">{t('admin.users.avgSession')}</p>
              <p className="text-sm font-semibold text-ink-deep mt-0.5">
                {t('admin.units.seconds', { value: u.avgDwellSeconds })}
              </p>
            </div>
            <div className="min-w-0">
              <p className="tt-label text-ink-deep/40">{t('admin.users.lastSeen')}</p>
              <p className="text-sm font-semibold text-ink-deep mt-0.5 truncate">
                {u.lastSeen ? fmt.formatDateTime(u.lastSeen) : t('admin.users.never')}
              </p>
            </div>
          </div>

          {u.topPages?.length ? (
            <div className="flex flex-wrap gap-1.5 mt-3">
              {u.topPages.map((p) => (
                <span key={p.path} className="text-[0.65rem] px-2 py-1 rounded-full bg-foreground/5 text-ink-deep/65 border border-ink-charcoal/15">
                  {p.path} · {p.views}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}