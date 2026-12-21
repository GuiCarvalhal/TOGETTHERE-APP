import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import FormSheet from '@/components/tt/FormSheet';
import { Skeleton } from '@/components/tt/Skeleton';
import { useI18n } from '@/lib/i18n';
import { Check, Loader2, X } from 'lucide-react';

// A refund is money coming back, never a cost of its own, so it is attached to
// the expense it reverses instead of becoming a new one. The user picks the
// gathering (when the import already matched one it comes preselected) and then
// the expense itself from that gathering's live expenses.
export default function RefundLinkSheet({ transaction, gatherings, onClose, onLinked }) {
  const { t, fmt } = useI18n();
  const [gatheringId, setGatheringId] = useState(transaction.gathering_suggestion_id || '');
  const [expenses, setExpenses] = useState([]);
  const [selected, setSelected] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!gatheringId) {
      setExpenses([]);
      setSelected('');
      return;
    }
    let active = true;
    setLoading(true);
    setSelected('');
    setError('');
    base44.entities.Expense
      .filter({ gathering_id: gatheringId, is_deleted: { $ne: true } }, { sort: '-date', limit: 50 })
      .then((page) => { if (active) setExpenses(Array.isArray(page) ? page : (page?.items || [])); })
      .catch((err) => { if (active) setError(err.response?.data?.error || err.message || t('finance.loadFailed')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [gatheringId, t]);

  async function confirm() {
    if (!selected || !gatheringId) return;
    setBusy(true);
    setError('');
    try {
      await base44.functions.invoke('updateFinancialTransaction', {
        id: transaction.id,
        action: 'link',
        expense_id: selected,
        gathering_id: gatheringId,
      });
      onLinked();
    } catch (err) {
      setError(err.response?.data?.error || err.message || t('finance.refundLinkFailed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormSheet open onOpenChange={(o) => { if (!o) onClose(); }} title={t('finance.linkRefundTitle')}>
      <div className="space-y-4">
        <p className="text-xs text-ink-deep/60">{t('finance.linkRefundHint')}</p>

        <div className="tt-card-flat p-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink-deep truncate">{transaction.merchant || transaction.description}</p>
            <p className="text-[11px] text-ink-deep/55">{fmt.formatDate(transaction.date)} ···· {transaction.account_mask}</p>
          </div>
          <p className="text-sm font-bold text-emerald-600 shrink-0">+{fmt.formatCurrency(transaction.amount, transaction.currency)}</p>
        </div>

        <div className="space-y-2">
          <Label className="text-ink-deep">{t('finance.gathering')}</Label>
          <Select value={gatheringId} onValueChange={setGatheringId}>
            <SelectTrigger className="bg-cream-pale border-ink-charcoal/20 text-ink-deep h-10">
              <SelectValue placeholder={t('finance.selectGathering')} />
            </SelectTrigger>
            <SelectContent>
              {(gatherings || []).map((g) => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {gatheringId && (
          <div className="space-y-2">
            <Label className="text-ink-deep">{t('finance.refundExpenseLabel')}</Label>
            {loading ? (
              <div className="space-y-2">
                <Skeleton className="h-12 rounded-xl" />
                <Skeleton className="h-12 rounded-xl" />
              </div>
            ) : !expenses.length ? (
              <p className="text-xs text-ink-deep/55">{t('finance.refundNoExpenses')}</p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {expenses.map((e) => {
                  const active = selected === e.id;
                  return (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => setSelected(e.id)}
                      className={`w-full text-left px-3 py-2 rounded-xl border flex items-center gap-2 transition-colors ${active ? 'border-terra bg-terra/10' : 'border-ink-charcoal/20 bg-cream-pale'}`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-ink-deep truncate">{e.title}</p>
                        <p className="text-[11px] text-ink-deep/55">
                          {fmt.formatDate(e.date)} · {fmt.formatCurrency(e.amount, e.currency)}
                        </p>
                      </div>
                      {active && <Check className="w-4 h-4 text-terra-deep shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {error && <p className="text-xs text-terra-deep">{error}</p>}

        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onClose} className="flex-1"><X /> {t('common.cancel')}</Button>
          <Button type="button" onClick={confirm} disabled={!selected || busy} className="flex-1">
            {busy ? <Loader2 className="animate-spin" /> : <Check />} {t('finance.linkRefundAction')}
          </Button>
        </div>
      </div>
    </FormSheet>
  );
}