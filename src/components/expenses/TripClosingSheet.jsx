import React, { useMemo, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/components/ui/use-toast';
import FormSheet from '@/components/tt/FormSheet';
import { Button } from '@/components/ui/button';
import { ArrowRight, Check, HandCoins, RotateCcw, X } from 'lucide-react';
import { deriveGatheringRange, inclusiveDayCount } from '@/lib/gatheringDates';

// The trip's closing ritual: the moment a gathering stops being a plan and
// becomes a memory. One screen answers the two questions people actually ask
// once they are home — "who owes whom?" and "what did we do?" — and gives the
// owner a single, reversible act that marks the trip as closed.
//
// Everything is derived from data that already exists (expenses, splits,
// journey items); the only thing this sheet writes is Gathering.closed_at.
export default function TripClosingSheet({ open, onOpenChange, data, journeyItems = [], gathering, role, onChanged }) {
  const { t, fmt } = useI18n();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  const { expenses = [], splits = [], units = [], expenseInBase, splitInBase, settle = [], baseCurrency, currentMember } = data || {};

  const { unitRows, total, days, places, settleRows } = useMemo(() => {
    const paid = {};
    const share = {};
    expenses.forEach((e) => {
      if (!e.payer_member_id) return;
      paid[e.payer_member_id] = (paid[e.payer_member_id] || 0) + expenseInBase(e);
    });
    splits.forEach((s) => {
      if (!s.member_id) return;
      share[s.member_id] = (share[s.member_id] || 0) + splitInBase(s);
    });
    const rows = units.map((u) => {
      const p = u.members.reduce((sum, m) => sum + (paid[m.id] || 0), 0);
      const sh = u.members.reduce((sum, m) => sum + (share[m.id] || 0), 0);
      return {
        key: u.key,
        label: u.type === 'family' ? u.name : (u.members[0]?.full_name || ''),
        paid: p,
        share: sh,
        balance: Math.round((p - sh) * 100) / 100,
      };
    }).sort((a, b) => b.paid - a.paid);

    const range = deriveGatheringRange(gathering, journeyItems, currentMember?.user_id, role);
    const placeSet = new Set(journeyItems
      .map((i) => i.place?.city || i.to_place?.city || i.location_to)
      .filter(Boolean));

    return {
      unitRows: rows,
      total: expenses.reduce((sum, e) => sum + expenseInBase(e), 0),
      days: range.hasRange ? inclusiveDayCount(range.start, range.end) : 0,
      places: placeSet.size,
      settleRows: settle.map((tx) => ({
        key: `${tx.from?.key}-${tx.to?.key}`,
        from: tx.from?.type === 'family' ? tx.from.name : (tx.from?.members?.[0]?.full_name || ''),
        to: tx.to?.type === 'family' ? tx.to.name : (tx.to?.members?.[0]?.full_name || ''),
        amount: tx.amount,
      })),
    };
  }, [expenses, splits, units, expenseInBase, splitInBase, settle, gathering, journeyItems, currentMember?.user_id, role]);

  const closedAt = gathering?.closed_at || null;
  const canClose = role === 'owner';

  async function setClosed(value) {
    setBusy(true);
    try {
      await base44.functions.invoke('updateGathering', {
        gathering_id: gathering.id,
        fields: { closed_at: value ? new Date().toISOString() : null },
      });
      toast({ title: value ? t('closing.closedToast') : t('closing.reopenedToast') });
      onChanged?.();
      onOpenChange(false);
    } catch (e) {
      toast({ variant: 'destructive', title: t('common.error'), description: e?.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormSheet open={open} onOpenChange={onOpenChange} title={t('closing.sheetTitle')} maxWidth="max-w-2xl">
      <div className="space-y-5">
        {closedAt && (
          <p className="text-xs text-ink-deep/55">{t('closing.closedOn', { date: fmt.formatDate(closedAt) })}</p>
        )}

        {/* The trip in three numbers: how long, how much, how many places. */}
        <div className="grid grid-cols-3 gap-2.5">
          {[
            { label: t('closing.daysLabel'), value: days || '—' },
            { label: t('closing.expensesLabel'), value: expenses.length },
            { label: t('closing.placesLabel'), value: places || '—' },
          ].map((tile) => (
            <div key={tile.label} className="tt-ink-panel p-3 text-center">
              <p className="font-display text-lg font-bold text-ink-deep leading-tight">{tile.value}</p>
              <p className="text-[0.625rem] uppercase tracking-[0.08em] text-ink-deep/45 mt-0.5">{tile.label}</p>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between gap-3">
          <p className="tt-label text-ink-deep/50">{t('closing.totalLabel')}</p>
          <p className="font-display text-lg font-bold text-ink-deep">{fmt.formatCurrency(total, baseCurrency)}</p>
        </div>

        {unitRows.length > 0 && (
          <section className="space-y-2">
            <div className="flex items-center gap-2">
              <HandCoins className="w-3.5 h-3.5 text-terra-deep" />
              <h3 className="tt-label text-ink-deep/55">{t('closing.unitsTitle')}</h3>
            </div>
            <div className="space-y-1.5">
              {unitRows.map((row) => (
                <div key={row.key} className="flex items-center gap-2 text-sm">
                  <span className="flex-1 min-w-0 truncate text-ink-deep">{row.label}</span>
                  <span className="text-xs text-ink-deep/45 whitespace-nowrap">{fmt.formatCurrency(row.paid, baseCurrency)}</span>
                  <span className={`w-24 text-right font-semibold whitespace-nowrap ${row.balance > 0.01 ? 'text-terra-deep' : row.balance < -0.01 ? 'text-ink-deep/70' : 'text-ink-deep/35'}`}>
                    {row.balance > 0.01 ? '+' : ''}{fmt.formatCurrency(row.balance, baseCurrency)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="space-y-2">
          <h3 className="tt-label text-ink-deep/55">{t('closing.settleTitle')}</h3>
          {settleRows.length === 0 ? (
            <p className="text-sm text-ink-deep/55">{t('closing.settleEmpty')}</p>
          ) : (
            <div className="space-y-1.5">
              {settleRows.map((row) => (
                <div key={row.key} className="flex items-center gap-2 text-sm">
                  <span className="min-w-0 truncate text-ink-deep">{row.from}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-ink-deep/40 shrink-0" />
                  <span className="min-w-0 truncate text-ink-deep">{row.to}</span>
                  <span className="ml-auto font-semibold text-ink-deep whitespace-nowrap">{fmt.formatCurrency(row.amount, baseCurrency)}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <div className="flex items-center justify-between gap-2 pt-1">
          {canClose ? (
            closedAt ? (
              <Button type="button" variant="outline" onClick={() => setClosed(false)} disabled={busy}>
                <RotateCcw /> {t('closing.reopen')}
              </Button>
            ) : (
              <Button type="button" onClick={() => setClosed(true)} disabled={busy}>
                <Check /> {t('closing.close')}
              </Button>
            )
          ) : <span className="text-xs text-ink-deep/45">{t('closing.ownerOnly')}</span>}
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            <X /> {t('common.done')}
          </Button>
        </div>
      </div>
    </FormSheet>
  );
}