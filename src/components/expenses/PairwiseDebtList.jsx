import React from 'react';
import { ArrowRight } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import UnitFace, { unitLabel } from '@/components/expenses/UnitFace';

// The DETAILED view of the debts: one row per pair of parties that still owes
// money, exactly as it stands in the ledger — before the group's netting turns
// several of these into one transfer. A household appears as one party, so its
// debt to each person is a line of its own.
export default function PairwiseDebtList({ debts, currency }) {
  const { fmt } = useI18n();
  if (!debts.length) return null;
  return (
    <div className="divide-y divide-ink-charcoal/10">
      {debts.map((d) => (
        <div key={`${d.from.key}->${d.to.key}`} className="py-2 first:pt-0 flex items-center gap-2 sm:gap-3 min-w-0">
          <UnitFace unit={d.from} />
          <span className="text-sm text-ink-deep font-medium min-w-0 truncate">{unitLabel(d.from)}</span>
          <ArrowRight className="w-4 h-4 text-terra-deep mx-1 shrink-0" />
          <UnitFace unit={d.to} />
          <span className="text-sm text-ink-deep font-medium min-w-0 truncate">{unitLabel(d.to)}</span>
          <span className="ml-auto font-display text-base font-bold shrink-0 text-ink-deep">
            {fmt.formatCurrency(d.amount, currency)}
          </span>
        </div>
      ))}
    </div>
  );
}