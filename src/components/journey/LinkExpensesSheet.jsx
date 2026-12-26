import React, { useEffect, useMemo, useState } from 'react';
import FormSheet from '@/components/tt/FormSheet';
import { Input } from '@/components/ui/input';
import { base44 } from '@/api/base44Client';
import { useI18n } from '@/lib/i18n';
import { toast } from '@/components/ui/use-toast';
import { Check, Loader2, Search } from 'lucide-react';

// Attaches expenses to ONE journey segment, from the segment's own action bar.
// The list it shows is the caller's (already RLS-filtered) expense list, so it
// never offers an expense the person cannot see. Tapping a row links or
// unlinks it immediately; `onChanged` asks the page to reload its own list.
export default function LinkExpensesSheet({ open, onOpenChange, gatheringId, item, expenses, onChanged }) {
  const { t, fmt } = useI18n();
  const [rows, setRows] = useState([]);
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState(null);

  // Search resets when the sheet opens (never on a data refresh, which would
  // wipe what the person is typing after every tap).
  useEffect(() => { if (open) setQuery(''); }, [open]);
  useEffect(() => { setRows(expenses || []); }, [expenses]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((e) => String(e.title || '').toLowerCase().includes(q));
  }, [rows, query]);

  async function toggle(expense) {
    if (busyId) return;
    const current = Array.isArray(expense.journey_item_ids) ? expense.journey_item_ids : [];
    const linked = !current.includes(item.id);
    const nextIds = linked ? [...current, item.id] : current.filter((v) => v !== item.id);
    const prevRows = rows;
    setBusyId(expense.id);
    setRows((cur) => cur.map((e) => (e.id === expense.id ? { ...e, journey_item_ids: nextIds } : e)));
    try {
      const res = await base44.functions.invoke('linkExpenseJourneyItem', {
        gathering_id: gatheringId,
        journey_item_id: item.id,
        expense_ids: [expense.id],
        linked,
      });
      const data = res.data || res;
      if (data?.error) throw { message: data.error };
      onChanged?.();
    } catch (e) {
      setRows(prevRows);
      toast({
        variant: 'destructive',
        title: t('journeyDetail.linkFailed'),
        description: e?.response?.data?.error || e?.message || t('common.error'),
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <FormSheet open={open} onOpenChange={onOpenChange} title={t('journeyDetail.linkExpensesTitle')}>
      <div className="space-y-3 pb-2">
        <p className="text-sm text-ink-deep/60">{t('journeyDetail.linkExpensesHint')}</p>

        {rows.length > 4 && (
          <div className="relative">
            <Search className="w-4 h-4 text-ink-deep/35 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('journeyDetail.linkExpensesSearch')}
              className="pl-9 bg-cream-pale border-ink-charcoal/20 text-ink-deep"
            />
          </div>
        )}

        {rows.length === 0 ? (
          <p className="text-sm text-ink-deep/55 py-2">{t('journeyDetail.linkExpensesNone')}</p>
        ) : filtered.length === 0 ? (
          <p className="text-sm text-ink-deep/55 py-2">{t('journeyDetail.linkExpensesNoneMatch')}</p>
        ) : (
          <ul className="space-y-1.5">
            {filtered.map((expense) => {
              const isLinked = (expense.journey_item_ids || []).includes(item.id);
              const busy = busyId === expense.id;
              return (
                <li key={expense.id}>
                  <button
                    type="button"
                    onClick={() => toggle(expense)}
                    aria-pressed={isLinked}
                    className={`w-full flex items-center gap-3 text-left rounded-xl border px-3 py-2.5 transition-colors ${isLinked ? 'border-terra/45 bg-terra/10' : 'border-ink-charcoal/15 bg-cream-pale/60 hover:bg-cream-pale'}`}
                  >
                    <span className={`w-6 h-6 rounded-full shrink-0 flex items-center justify-center border ${isLinked ? 'bg-terra border-terra text-cream' : 'border-ink-charcoal/30 text-transparent'}`}>
                      {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin text-cream" /> : <Check className="w-3.5 h-3.5" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-ink-deep truncate">{expense.title}</span>
                      <span className="block text-[0.6875rem] text-ink-deep/55 truncate">
                        {fmt.formatCurrency(expense.amount, expense.currency || 'USD')}
                        {expense.date ? ` · ${fmt.formatDate(expense.date, { month: 'short', day: 'numeric' })}` : ''}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </FormSheet>
  );
}