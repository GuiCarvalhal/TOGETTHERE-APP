import React from 'react';
import { useI18n } from '@/lib/i18n';

// Compact side-by-side split-method tabs, in the order a bill is usually
// reasoned about: same for each party, same for each person, weighted shares,
// exact amounts. Each tab is a 44px touch target; selecting one updates the
// allocation table below.
const METHODS = [
  { key: 'equal', symbol: '' },
  { key: 'by_people', symbol: '#' },
  { key: 'by_share', symbol: '%' },
  { key: 'custom', symbol: '$' },
];

export default function SplitMethodTabs({ value, onChange }) {
  const { t } = useI18n();
  return (
    <div className="inline-flex w-full rounded-full bg-cream-pale p-1 border border-ink-charcoal/15">
      {METHODS.map((m) => {
        const active = value === m.key;
        return (
          <button
            key={m.key}
            type="button"
            onClick={() => onChange(m.key)}
            aria-pressed={active}
            className={`flex-1 min-w-0 min-h-[44px] px-1 rounded-full text-[0.6875rem] font-semibold whitespace-nowrap transition-colors ${active ? 'bg-terra text-cream' : 'text-ink-deep/60 hover:text-ink-deep'}`}
          >
            {t('splitMethodsShort.' + m.key)}
            {m.symbol && (
              <span className={`ml-0.5 ${active ? 'text-cream/70' : 'text-ink-deep/40'}`}>{m.symbol}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}