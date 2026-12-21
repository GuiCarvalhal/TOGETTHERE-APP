import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { CheckCircle2, RotateCcw, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useGathering } from '@/lib/gatheringContext';
import { useI18n } from '@/lib/i18n';

// Finalizing a trip's payments: the owner marks that everyone settled up, so
// the trip stops feeding the outstanding balances summarized on Home. Reversible
// at any time — it only moves the trip out of (or back into) that summary.
// `inline` renders it as the closing row of another card (the settle-up summary
// on the Balance page) instead of standing as its own card.
export default function SettleGatheringBar({ canManage, inline = false }) {
  const { t, fmt } = useI18n();
  const { gathering, refresh } = useGathering();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!gathering) return null;
  const settled = Boolean(gathering.settled_at);
  // Everyone sees that the trip is settled; only the owner can change it.
  if (!settled && !canManage) return null;

  async function toggle() {
    setBusy(true);
    setError('');
    try {
      await base44.functions.invoke('updateGathering', {
        gathering_id: gathering.id,
        fields: { settled_at: settled ? null : new Date().toISOString() },
      });
      if (refresh) await refresh(true);
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={inline
      ? 'pt-3 mt-1 border-t border-ink-charcoal/15 flex items-center gap-3'
      : 'tt-card p-3.5 flex items-center gap-3'}>
      <CheckCircle2 className={`w-4 h-4 shrink-0 ${settled ? 'text-terra-deep' : 'text-ink-deep/35'}`} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-ink-deep truncate">
          {settled ? t('expenseBalance.paymentsFinalized') : t('expenseBalance.finalizePayments')}
        </p>
        <p className="text-[0.6875rem] text-ink-deep/50 truncate">
          {settled
            ? t('expenseBalance.paymentsFinalizedOn', { date: fmt.formatDate(gathering.settled_at, { dateStyle: 'medium' }) })
            : t('expenseBalance.finalizePaymentsHint')}
        </p>
        {error && <p className="text-[0.6875rem] text-destructive mt-0.5">{error}</p>}
      </div>
      {canManage && (
        <Button variant="outline" size="sm" onClick={toggle} disabled={busy} className="shrink-0">
          {busy ? <Loader2 className="animate-spin" /> : settled ? <RotateCcw /> : <CheckCircle2 />}
          <span className="hidden sm:inline">
            {settled ? t('expenseBalance.reopenPayments') : t('expenseBalance.finalizePaymentsAction')}
          </span>
        </Button>
      )}
    </div>
  );
}