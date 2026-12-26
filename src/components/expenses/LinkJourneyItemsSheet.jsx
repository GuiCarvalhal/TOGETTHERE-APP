import React, { useEffect, useMemo, useState } from 'react';
import FormSheet from '@/components/tt/FormSheet';
import { Input } from '@/components/ui/input';
import { base44 } from '@/api/base44Client';
import { useI18n } from '@/lib/i18n';
import { toast } from '@/components/ui/use-toast';
import { Check, Loader2, Search } from 'lucide-react';
import { JOURNEY_TYPES } from '@/lib/gatheringHelpers';

const TYPE_LABEL = Object.fromEntries(JOURNEY_TYPES.map((t) => [t.key, t.label]));

// Attaches ONE expense to journey segments, from the expense's own action bar.
// Tapping a row links/unlinks it immediately (no confirm step), so the list is
// the whole interaction: the check mark is the state, the write is the tap.
export default function LinkJourneyItemsSheet({ open, onOpenChange, gatheringId, expense, onChanged }) {
  const { t, fmt } = useI18n();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [linked, setLinked] = useState([]);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    if (!open) return;
    setLinked(expense?.journey_item_ids || []);
    setQuery('');
    let active = true;
    setLoading(true);
    base44.entities.JourneyItem.filter({ gathering_id: gatheringId })
      .then((rows) => {
        if (!active) return;
        const list = Array.isArray(rows) ? rows : (rows?.items || []);
        setItems(list
          .filter((i) => i.is_deleted !== true)
          .sort((a, b) => String(a.start_datetime || '9999').localeCompare(String(b.start_datetime || '9999'))));
      })
      .catch(() => { if (active) setItems([]); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [open, gatheringId, expense?.id]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((i) => `${i.title || ''} ${i.location_name || ''} ${i.location_from || ''} ${i.location_to || ''}`.toLowerCase().includes(q));
  }, [items, query]);

  async function toggle(item) {
    if (busyId) return;
    const prev = linked;
    const next = prev.includes(item.id) ? prev.filter((v) => v !== item.id) : [...prev, item.id];
    setBusyId(item.id);
    setLinked(next);
    try {
      const res = await base44.functions.invoke('linkExpenseJourneyItem', {
        gathering_id: gatheringId,
        expense_id: expense.id,
        journey_item_ids: next,
      });
      const data = res.data || res;
      if (data?.error) throw { message: data.error };
      onChanged?.(next);
    } catch (e) {
      setLinked(prev);
      toast({
        variant: 'destructive',
        title: t('expenseDetail.linkFailed'),
        description: e?.response?.data?.error || e?.message || t('common.error'),
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <FormSheet open={open} onOpenChange={onOpenChange} title={t('expenseDetail.linkJourneyTitle')}>
      <div className="space-y-3 pb-2">
        <p className="text-sm text-ink-deep/60">{t('expenseDetail.linkJourneyHint')}</p>

        {items.length > 4 && (
          <div className="relative">
            <Search className="w-4 h-4 text-ink-deep/35 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('expenseDetail.linkJourneySearch')}
              className="pl-9 bg-cream-pale border-ink-charcoal/20 text-ink-deep"
            />
          </div>
        )}

        {loading ? (
          <div className="flex items-center gap-2 text-sm text-ink-deep/50 py-4">
            <Loader2 className="w-4 h-4 animate-spin" /> {t('common.loading')}
          </div>
        ) : items.length === 0 ? (
          <p className="text-sm text-ink-deep/55 py-2">{t('expenseDetail.linkJourneyNone')}</p>
        ) : filtered.length === 0 ? (
          <p className="text-sm text-ink-deep/55 py-2">{t('expenseDetail.linkJourneyNoneMatch')}</p>
        ) : (
          <ul className="space-y-1.5">
            {filtered.map((item) => {
              const isLinked = linked.includes(item.id);
              const busy = busyId === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => toggle(item)}
                    aria-pressed={isLinked}
                    className={`w-full flex items-center gap-3 text-left rounded-xl border px-3 py-2.5 transition-colors ${isLinked ? 'border-terra/45 bg-terra/10' : 'border-ink-charcoal/15 bg-cream-pale/60 hover:bg-cream-pale'}`}
                  >
                    <span className={`w-6 h-6 rounded-full shrink-0 flex items-center justify-center border ${isLinked ? 'bg-terra border-terra text-cream' : 'border-ink-charcoal/30 text-transparent'}`}>
                      {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin text-cream" /> : <Check className="w-3.5 h-3.5" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-ink-deep truncate">{item.title}</span>
                      <span className="block text-[0.6875rem] text-ink-deep/55 truncate">
                        {t('journeyTypes.' + item.type) || TYPE_LABEL[item.type] || ''}
                        {item.start_datetime ? ` · ${fmt.formatDate(item.start_datetime.slice(0, 10), { month: 'short', day: 'numeric' })}` : ''}
                        {item.location_name || item.location_to ? ` · ${item.location_name || item.location_to}` : ''}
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