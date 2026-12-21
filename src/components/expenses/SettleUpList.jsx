import React, { useCallback, useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { ArrowRight, Check, CheckCircle2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import UnitFace, { unitLabel } from '@/components/expenses/UnitFace';

// The settle-up suggestions: who pays whom, and — on the receiving side only —
// whether the money has already arrived. The receiver confirms; once confirmed
// the amount is struck through so the number stays readable but is clearly no
// longer an open debt. Finalizing the whole trip (the switch below) strikes
// every row at once, whether or not it was confirmed individually.
export default function SettleUpList({ gatheringId, settle, currentMember, paymentsFinalized, currency }) {
  const { t, fmt } = useI18n();
  const [confirmed, setConfirmed] = useState([]);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!gatheringId) return;
    const rows = await base44.entities.SettlementPayment.filter({ gathering_id: gatheringId }).catch(() => []);
    setConfirmed(Array.isArray(rows) ? rows : (rows?.items || []));
  }, [gatheringId]);

  useEffect(() => { load(); }, [load]);

  const byPair = new Map(confirmed.map((row) => [row.pair_key, row]));

  async function toggle(tx, confirm) {
    const key = `${tx.from.key}->${tx.to.key}`;
    setBusy(key);
    setError('');
    try {
      await base44.functions.invoke('confirmSettlement', {
        gathering_id: gatheringId,
        confirm,
        from_unit_key: tx.from.key,
        from_member_ids: tx.from.members.map((m) => m.id),
        from_label: unitLabel(tx.from),
        to_unit_key: tx.to.key,
        to_member_ids: tx.to.members.map((m) => m.id),
        to_label: unitLabel(tx.to),
        amount: tx.amount,
        currency,
      });
      await load();
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || t('common.error'));
    } finally {
      setBusy('');
    }
  }

  if (!settle.length) return null;

  return (
    <div>
      <div className="divide-y divide-ink-charcoal/10">
        {settle.map((tx) => {
          const key = `${tx.from.key}->${tx.to.key}`;
          const record = byPair.get(key);
          const iReceive = Boolean(currentMember) && tx.to.members.some((m) => m.id === currentMember.id);
          const struck = paymentsFinalized || Boolean(record);
          const working = busy === key;
          return (
            <div key={key} className={`py-2 first:pt-0${paymentsFinalized ? ' opacity-50' : ''}`}>
              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                <UnitFace unit={tx.from} />
                <span className="text-sm text-ink-deep font-medium min-w-0 truncate">{unitLabel(tx.from)}</span>
                <ArrowRight className="w-4 h-4 text-terra-deep mx-1 shrink-0" />
                <UnitFace unit={tx.to} />
                <span className="text-sm text-ink-deep font-medium min-w-0 truncate">{unitLabel(tx.to)}</span>
                <span className={`ml-auto font-display text-base font-bold shrink-0 ${struck ? 'text-ink-deep/60 line-through decoration-ink-deep/40' : 'text-terra-deep'}`}>
                  {fmt.formatCurrency(tx.amount, currency)}
                </span>
              </div>

              {/* Only the receiver acts here, and only while the trip is open. */}
              {!paymentsFinalized && (record || iReceive) && (
                <div className="flex items-center gap-1.5 mt-1.5">
                  {record ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-terra-deep shrink-0" />
                      <span className="text-[0.6875rem] text-ink-deep/55 truncate">
                        {t('expenseBalance.receivedOn', {
                          date: record.confirmed_at
                            ? fmt.formatDate(record.confirmed_at, { dateStyle: 'medium' })
                            : '',
                        })}
                      </span>
                      {iReceive && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="ml-auto h-7 px-2 text-[0.6875rem] shrink-0"
                          onClick={() => toggle(tx, false)}
                          disabled={working}
                        >
                          {working ? <Loader2 className="animate-spin" /> : null}
                          {t('expenseBalance.undoReceived')}
                        </Button>
                      )}
                    </>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      className="ml-auto h-7 px-2.5 text-[0.6875rem] shrink-0"
                      onClick={() => toggle(tx, true)}
                      disabled={working}
                    >
                      {working ? <Loader2 className="animate-spin" /> : <Check />}
                      {t('expenseBalance.markReceived')}
                    </Button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {error && <p className="text-[0.6875rem] text-destructive pt-1">{error}</p>}
    </div>
  );
}