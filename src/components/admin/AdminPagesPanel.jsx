import React from 'react';
import { useI18n } from '@/lib/i18n';

function PageList({ title, pages, max, t, fmt, emptyLabel }) {
  return (
    <div className="tt-card p-4 min-w-0">
      <p className="tt-label text-ink-deep/45 mb-3">{title}</p>
      {pages.length === 0 ? (
        <p className="text-xs text-ink-deep/50">{emptyLabel}</p>
      ) : (
        <ul className="space-y-2.5">
          {pages.map((p) => (
            <li key={p.path} className="min-w-0">
              <div className="flex items-baseline justify-between gap-2 min-w-0">
                <span className="text-xs font-semibold text-ink-deep truncate">{p.path}</span>
                <span className="text-xs text-ink-deep/50 shrink-0">{fmt.formatNumber(p.views)}</span>
              </div>
              <div className="h-1 rounded-full bg-foreground/8 mt-1.5 overflow-hidden">
                <div className="h-full rounded-full bg-terra/70" style={{ width: `${Math.max(3, (p.views / max) * 100)}%` }} />
              </div>
              <p className="text-[0.65rem] text-ink-deep/40 mt-1">
                {t('admin.pages.users')}: {p.users} · {t('admin.pages.avgDwell')}: {t('admin.units.seconds', { value: p.avgDwellSeconds })}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Which screens carry the product and which ones nobody opens. Both matter: the
// top of the list is what to protect, the bottom is what to fix or drop.
export default function AdminPagesPanel({ pages = [] }) {
  const { t, fmt } = useI18n();
  if (!pages.length) return <p className="text-sm text-ink-deep/55 px-1">{t('admin.pages.empty')}</p>;

  const max = Math.max(1, ...pages.map((p) => p.views));
  const most = pages.slice(0, 8);
  const least = pages.slice(-8).reverse().filter((p) => !most.some((m) => m.path === p.path));

  return (
    <div className="space-y-4">
      <PageList title={t('admin.pages.most')} pages={most} max={max} t={t} fmt={fmt} emptyLabel={t('admin.pages.empty')} />
      <PageList title={t('admin.pages.least')} pages={least} max={max} t={t} fmt={fmt} emptyLabel={t('admin.pages.empty')} />
    </div>
  );
}