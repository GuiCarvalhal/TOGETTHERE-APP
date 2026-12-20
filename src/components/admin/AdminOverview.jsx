import React from 'react';
import { Users, Eye, Clock, Layers } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import AdminStatCard from '@/components/admin/AdminStatCard';
import AdminDailyChart from '@/components/admin/AdminDailyChart';
import AdminHoursStrip from '@/components/admin/AdminHoursStrip';
import AdminFlows from '@/components/admin/AdminFlows';

// The first screen of the admin area: the four numbers that answer "is this app
// being used, by how many people, and for how long", then the shape of the week.
export default function AdminOverview({ stats }) {
  const { t, fmt } = useI18n();
  const totals = stats.totals;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <AdminStatCard
          Icon={Users}
          label={t('admin.stats.users')}
          value={fmt.formatNumber(totals.users)}
          hint={t('admin.stats.today', { count: fmt.formatNumber(totals.activeToday) })}
        />
        <AdminStatCard Icon={Eye} label={t('admin.stats.views')} value={fmt.formatNumber(totals.pageViews)} />
        <AdminStatCard Icon={Layers} label={t('admin.stats.sessions')} value={fmt.formatNumber(totals.sessions)} />
        <AdminStatCard
          Icon={Clock}
          label={t('admin.stats.sessionLength')}
          value={t('admin.units.minutes', { value: totals.avgSessionMinutes })}
          hint={t('admin.units.seconds', { value: totals.avgDwellSeconds })}
        />
      </div>

      <AdminDailyChart daily={stats.daily} />

      <div className="grid md:grid-cols-2 gap-3">
        <AdminHoursStrip hours={stats.hours} />
        <AdminFlows flows={stats.flows} />
      </div>

      <div className="grid md:grid-cols-2 gap-3">
        <div className="tt-card p-4 min-w-0">
          <p className="tt-label text-ink-deep/45 mb-3">{t('admin.deviceTitle')}</p>
          <ul className="space-y-1.5 text-xs">
            {stats.devices.map((d) => (
              <li key={d.key} className="flex items-center justify-between gap-2">
                <span className="text-ink-deep/70">{t(`admin.device.${d.key}`)}</span>
                <span className="font-semibold text-ink-deep">{fmt.formatNumber(d.count)}</span>
              </li>
            ))}
            {stats.modes.map((m) => (
              <li key={m.key} className="flex items-center justify-between gap-2">
                <span className="text-ink-deep/70">{t(`admin.mode.${m.key}`)}</span>
                <span className="font-semibold text-ink-deep">{fmt.formatNumber(m.count)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="tt-card p-4 min-w-0">
          <p className="tt-label text-ink-deep/45 mb-3">{t('admin.localeTitle')}</p>
          <ul className="space-y-1.5 text-xs">
            {stats.locales.map((l) => (
              <li key={l.key} className="flex items-center justify-between gap-2">
                <span className="text-ink-deep/70">{l.key}</span>
                <span className="font-semibold text-ink-deep">{fmt.formatNumber(l.count)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}