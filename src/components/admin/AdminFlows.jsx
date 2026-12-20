import React from 'react';
import { ArrowRight } from 'lucide-react';
import { useI18n } from '@/lib/i18n';

// The paths people actually take, screen to screen. Where a flow is a loop back
// to the same two screens, that is the app asking for a shortcut.
export default function AdminFlows({ flows = [] }) {
  const { t, fmt } = useI18n();

  return (
    <div className="tt-card p-4 min-w-0">
      <p className="tt-label text-ink-deep/45 mb-3">{t('admin.flowsTitle')}</p>
      {flows.length === 0 ? (
        <p className="text-xs text-ink-deep/50">{t('admin.flowsEmpty')}</p>
      ) : (
        <ul className="space-y-2">
          {flows.map((f) => (
            <li key={`${f.from}-${f.to}`} className="flex items-center gap-2 text-xs min-w-0">
              <span className="truncate text-ink-deep/70">{f.from}</span>
              <ArrowRight className="w-3 h-3 shrink-0 text-ink-deep/30" />
              <span className="truncate text-ink-deep font-semibold">{f.to}</span>
              <span className="ml-auto shrink-0 text-ink-deep/45">{fmt.formatNumber(f.count)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}