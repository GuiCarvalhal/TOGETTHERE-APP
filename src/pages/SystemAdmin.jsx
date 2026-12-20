import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, RefreshCw, ShieldCheck, Loader2 } from 'lucide-react';
import AppHeader from '@/components/tt/AppHeader';
import StickyBar from '@/components/tt/StickyBar';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import { goBack } from '@/lib/goBack';
import useSystemAdminUsage from '@/hooks/useSystemAdminUsage';
import AdminOverview from '@/components/admin/AdminOverview';
import AdminUsersTable from '@/components/admin/AdminUsersTable';
import AdminPagesPanel from '@/components/admin/AdminPagesPanel';
import AdminInsights from '@/components/admin/AdminInsights';

const TABS = ['overview', 'users', 'pages', 'assistant'];
const WINDOWS = [7, 30, 90];

// System Administrator — the owner's private control room. Reachable only from
// the account menu and only for the owner account, and the numbers themselves
// are served by a backend function that checks the same rule.
export default function SystemAdmin() {
  const { t, fmt } = useI18n();
  const navigate = useNavigate();
  const [days, setDays] = useState(30);
  const [tab, setTab] = useState('overview');
  const { stats, insight, loading, error, reload, generating, generateError, generate } = useSystemAdminUsage(days);

  const empty = !!stats && stats.totals.pageViews === 0;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppHeader />
      <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 pb-24">
        <StickyBar>
          <Button variant="default" size="icon" onClick={() => goBack(navigate, '/account')} aria-label={t('common.back')} className="shrink-0">
            <ArrowLeft />
          </Button>
          <div className="flex items-center gap-1 rounded-full bg-foreground/5 p-1 border border-foreground/10 shrink-0">
            {WINDOWS.map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setDays(w)}
                aria-pressed={days === w}
                className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-colors ${
                  days === w ? 'bg-terra text-cream' : 'text-ink-deep/60 hover:text-ink-deep'
                }`}
              >
                {w}d
              </button>
            ))}
          </div>
          <div className="ml-auto shrink-0">
            <Button variant="outline" size="icon" onClick={reload} disabled={loading} aria-label={t('admin.refresh')}>
              {loading ? <Loader2 className="animate-spin" /> : <RefreshCw />}
            </Button>
          </div>
        </StickyBar>

        <div className="mt-4 mb-4">
          <h1 className="font-display text-2xl font-bold text-ink-deep flex items-center gap-2">
            <span className="grid place-items-center w-8 h-8 rounded-full bg-terra/10 text-terra-deep shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </span>
            {t('admin.title')}
          </h1>
          <p className="text-sm text-ink-deep/55 mt-1.5">{t('admin.subtitle')}</p>
        </div>

        <div className="flex gap-1.5 overflow-x-auto tt-no-scrollbar mb-4">
          {TABS.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              aria-pressed={tab === key}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors ${
                tab === key
                  ? 'bg-ink-deep text-background border-ink-deep'
                  : 'bg-card text-ink-deep/60 border-ink-charcoal/15 hover:text-ink-deep'
              }`}
            >
              {t(`admin.tabs.${key}`)}
            </button>
          ))}
        </div>

        {error ? (
          <div className="tt-card p-6 text-center">
            <p className="font-display text-lg font-bold text-ink-deep">{t('admin.errorTitle')}</p>
            <p className="text-xs text-ink-deep/50 mt-1 mb-4">{error}</p>
            <Button onClick={reload}>{t('admin.retry')}</Button>
          </div>
        ) : loading && !stats ? (
          <div className="space-y-3">
            <div className="tt-skeleton h-24" />
            <div className="tt-skeleton h-40" />
            <p className="text-xs text-ink-deep/45 text-center">{t('admin.loading')}</p>
          </div>
        ) : empty ? (
          <div className="tt-card p-8 text-center">
            <p className="font-display text-xl font-bold text-ink-deep">{t('admin.emptyTitle')}</p>
            <p className="text-sm text-ink-deep/55 mt-1.5 max-w-sm mx-auto">{t('admin.emptyBody')}</p>
          </div>
        ) : (
          <div className="space-y-3">
            {stats?.truncated ? (
              <p className="text-[0.7rem] text-ink-deep/45 px-1">
                {t('admin.truncated', { rows: fmt.formatNumber(stats.totals.pageViews) })}
              </p>
            ) : null}
            {tab === 'overview' && stats ? <AdminOverview stats={stats} /> : null}
            {tab === 'users' && stats ? <AdminUsersTable users={stats.users} /> : null}
            {tab === 'pages' && stats ? <AdminPagesPanel pages={stats.pages} /> : null}
            {tab === 'assistant' ? (
              <AdminInsights
                insight={insight}
                generating={generating}
                error={generateError}
                onGenerate={generate}
              />
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}