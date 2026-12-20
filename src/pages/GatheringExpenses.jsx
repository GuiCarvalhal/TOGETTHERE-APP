import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { useExpensesData } from '@/hooks/useExpensesData';
import { useViewPrefs } from '@/hooks/useViewPrefs';
import { useDeviceLayout } from '@/hooks/useDeviceLayout';
import { useStickyBarHeight, deskTopOffset } from '@/hooks/useStickyBarHeight';
import { canSeeExpenses, canAddExpense, EXPENSE_CATEGORIES, mineExpenses } from '@/lib/gatheringHelpers';
import ExpenseForm from '@/components/expenses/ExpenseForm';
import ExpenseTimelineCard from '@/components/tt/cards/ExpenseTimelineCard';
import PageToolbar from '@/components/tt/PageToolbar';
import FilterChips from '@/components/tt/FilterChips';
import { Timeline, TimelineDay } from '@/components/tt/Timeline';
import { Button } from '@/components/ui/button';
import CurrencySelect from '@/components/expenses/CurrencySelect';
import { Plus, Receipt as ReceiptIcon, AlertTriangle, Scale, HandCoins, ChevronRight } from 'lucide-react';
import { participationOf } from '@/lib/expenseParticipation';
import Skeleton from '@/components/tt/Skeleton';
import EmptyState from '@/components/tt/EmptyState';
import { useI18n } from '@/lib/i18n';
import { softDeleteFields, restoreFields } from '@/lib/softDelete';
import useRecentlyDeleted from '@/hooks/useRecentlyDeleted';
import RecentlyDeletedRow from '@/components/tt/RecentlyDeletedRow';
import RecentlyDeletedSheet from '@/components/tt/RecentlyDeletedSheet';
import { useToast } from '@/components/ui/use-toast';
import { ToastAction } from '@/components/ui/toast';
import TripClosingSheet from '@/components/expenses/TripClosingSheet';
import { useGathering } from '@/lib/gatheringContext';
import { gatheringDateStatus } from '@/lib/gatheringDates';

// Journey-style timeline skeleton: dashboard + nav placeholders, then the rail
// with day markers and rows (medallion + amount block + card) so loading reads
// the same as the Journey page.
function ExpenseTimelineSkeleton() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-28 w-full" />
      <div className="grid sm:grid-cols-3 gap-3">
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)}
      </div>
      <div className="relative">
        <div className="absolute left-6 top-0 bottom-0 w-px bg-foreground/12" aria-hidden />
        <div className="space-y-6">
          {[0, 1].map((i) => (
            <div key={i} className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-12 flex justify-center shrink-0">
                  <Skeleton className="w-10 h-10 rounded-full" />
                </div>
                <div className="space-y-2"><Skeleton className="h-3 w-14" /><Skeleton className="h-5 w-36" /></div>
              </div>
              <div className="space-y-3">
                {[0, 1].map((j) => (
                  <div key={j} className="flex gap-2">
                    <div className="w-12 shrink-0 flex flex-col items-center pt-2.5">
                      <Skeleton className="w-10 h-10 rounded-full" />
                      <Skeleton className="h-3 w-10 mt-1.5" />
                    </div>
                    <div className="flex-1 tt-card p-3 space-y-2">
                      <Skeleton className="h-3 w-1/4" tone="cream" />
                      <Skeleton className="h-4 w-2/3" tone="cream" />
                      <Skeleton className="h-3 w-1/2" tone="cream" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const CAT_FILTER_KEYS = [{ key: 'all', tk: 'common.all' }, ...EXPENSE_CATEGORIES.map((c) => ({ key: c.key, tk: `expenseCategories.${c.key}` }))];

export default function GatheringExpenses() {
  const { t, fmt } = useI18n();
  const navigate = useNavigate();
  const d = useExpensesData();
  const CAT_FILTER_OPTIONS = CAT_FILTER_KEYS.map((o) => ({ key: o.key, label: t(o.tk) }));
  const { gatheringId, setFab, role, currentMember } = d;
  const { gathering, journeyItems, silentRefresh: refreshGathering } = useGathering();
  const [closingOpen, setClosingOpen] = useState(false);
  const { scope, setScope, images } = useViewPrefs(gatheringId);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [catFilter, setCatFilter] = useState('all');
  // Recoverable deletes: soft-deleted expenses stay restorable for 30 days and
  // are already excluded from every figure by the data layer.
  const deleted = useRecentlyDeleted('Expense', gatheringId);
  const [deletedOpen, setDeletedOpen] = useState(false);
  const [restoringId, setRestoringId] = useState(null);
  const { toast } = useToast();
  // Phone + tablet-portrait keep this single column (unchanged). Desktop
  // (landscape tablet / laptop / monitor) uses the Journey model: the card
  // timeline on the left and a pinned summary panel on the right.
  const isDesktop = useDeviceLayout() === 'desktop';
  const barH = useStickyBarHeight(isDesktop);

  // No floating Add button — the sticky PageToolbar Add button is the single
  // entry point, matching the Journey page.
  useEffect(() => { setFab(null); return () => setFab(null); }, [setFab]);

  if (!canSeeExpenses(role)) {
    return (
      <div className="tt-card p-10 text-center max-w-md mx-auto">
        <ReceiptIcon className="w-10 h-10 text-terra mx-auto mb-4" />
        <p className="font-display text-2xl mb-2 text-ink-deep">{t('expenses.viewersExcluded')}</p>
        <p className="text-ink-deep/60 text-sm">{t('expenses.viewersExcludedBody')}</p>
      </div>
    );
  }
  if (d.loading) return <ExpenseTimelineSkeleton />;
  if (d.error) return (
    <div className="tt-card p-10 text-center max-w-md mx-auto">
      <ReceiptIcon className="w-10 h-10 text-terra mx-auto mb-4" />
      <p className="font-display text-2xl mb-2 text-ink-deep">{t('expenses.couldNotLoad')}</p>
      <p className="text-ink-deep/60 mb-6 text-sm">{d.error.message || t('common.error')}</p>
      <Button onClick={d.reload}>{t('common.tryAgain')}</Button>
    </div>
  );

  const { expenses, splits, members, baseCurrency, changeBaseCurrency, currencyOptions, splitsByExpense, memberById, expenseInBase, displayFor, ratesAvailable, ratesLoading, ratesAsOf, ratesError } = d;

  // Mine = expenses where the current member is the PAYER (not merely in the
  // split). Group = all gathering expenses. Uses the shared helper so the
  // payer-vs-split semantics are unit-tested.
  const visibleExpenses = scope === 'mine'
    ? mineExpenses(expenses, currentMember?.id)
    : expenses;
  // Category filter composes with scope + currency/settlement behavior: it
  // narrows only the timeline list. The summary (group total, your balance,
  // rates) stays on the full visible set so the financial picture is unchanged.
  const filteredExpenses = catFilter === 'all' ? visibleExpenses : visibleExpenses.filter((e) => e.category === catFilter);

  const me = currentMember;
  const groupTotal = expenses.reduce((s, e) => s + expenseInBase(e), 0);
  const myBalance = d.balanceFor(me?.id) || 0;

  // Close-out ritual: offered once the trip's own dates are behind us, and kept
  // as the way back to the summary after the owner has closed it.
  const closingAvailable = !!gathering && (
    !!gathering.closed_at
    || gatheringDateStatus(gathering, journeyItems, currentMember?.user_id, role).key === 'past'
  );

  // Chronological ascending + day grouping, mirroring the Journey timeline.
  // Expense dates are date-only (YYYY-MM-DD), so lexical sort == chronological.
  const sorted = [...filteredExpenses].sort((a, b) => new Date(a.date || a.created_date) - new Date(b.date || b.created_date));
  const byDay = {};
  sorted.forEach((e) => {
    const k = e.date || 'unscheduled';
    (byDay[k] = byDay[k] || []).push(e);
  });
  const days = Object.keys(byDay).sort();

  // Rail display amount/currency: same-currency => original; snapshot =>
  // persisted display amount; otherwise live conversion (or original when rates
  // are unavailable). displayFor always returns the currency matching the amount.
  const railDisplay = (exp) => displayFor(exp);

  // Soft delete: the expense is flagged, never removed, so it leaves every
  // list/total/balance at once while Undo (and Recently deleted) can bring it
  // back with its splits, date and family-unit attribution intact.
  async function deleteExpense(exp) {
    await base44.entities.Expense.update(exp.id, softDeleteFields(currentMember?.user_id));
    await Promise.all([d.reload(), deleted.reload()]);
    toast({
      title: t('recentlyDeleted.expenseDeleted'),
      description: t('recentlyDeleted.expenseDeletedDesc', { title: exp.title }),
      duration: 10000,
      action: (
        <ToastAction altText={t('recentlyDeleted.undo')} onClick={() => restoreExpense(exp)}>
          {t('recentlyDeleted.undo')}
        </ToastAction>
      ),
    });
  }

  async function restoreExpense(exp) {
    setRestoringId(exp.id);
    try {
      await base44.entities.Expense.update(exp.id, restoreFields());
      await Promise.all([d.reload(), deleted.reload()]);
      toast({ title: t('recentlyDeleted.restored'), description: t('recentlyDeleted.restoredDesc', { title: exp.title }) });
    } catch (e) {
      toast({ variant: 'destructive', title: t('recentlyDeleted.restoreFailed'), description: e?.message });
    } finally {
      setRestoringId(null);
    }
  }

  // Top action row, fixed order: scope (toolbar switcher) · Balance · images
  // toggle (toolbar) · Add. The chart and the individual statement are not page
  // actions anymore — they live on the Balance page, which owns the advanced
  // expense actions.
  const balanceAction = (
    <Button asChild variant="outline" size="sm" className="shrink-0 px-2" aria-label={t('expenses.balance')} title={t('expenses.balance')}>
      <Link to={`/gathering/${gatheringId}/expenses/balance`}><Scale /><span className="hidden sm:inline">{t('expenses.balance')}</span></Link>
    </Button>
  );

  const addAction = canAddExpense(role) ? (
    <Button variant="default" size="sm" onClick={() => { setEditing(null); setOpen(true); }} className="shrink-0">
      <Plus />
      <span className="hidden sm:inline">{t('expenses.addExpense')}</span>
      <span className="sm:hidden">{t('toolbar.add')}</span>
    </Button>
  ) : null;

  return (
    <PageToolbar
      scope={scope}
      setScope={setScope}
      leadAction={balanceAction}
      action={addAction}
      filtersActive={catFilter !== 'all'}
      filterRow={<FilterChips options={CAT_FILTER_OPTIONS} value={catFilter} onChange={setCatFilter} />}
    >
      {closingAvailable && (
        <button
          type="button"
          onClick={() => setClosingOpen(true)}
          className="tt-card w-full p-3.5 mb-5 flex items-center gap-3 text-left transition-colors hover:border-terra/40"
        >
          <div className="w-9 h-9 rounded-xl bg-terra/10 border border-terra/20 flex items-center justify-center shrink-0">
            <HandCoins className="w-4 h-4 text-terra-deep" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-display text-sm font-bold text-ink-deep">{t('closing.title')}</p>
            <p className="text-xs text-ink-deep/55 truncate">
              {gathering.closed_at ? t('closing.closedOn', { date: fmt.formatDate(gathering.closed_at) }) : t('closing.cta')}
            </p>
          </div>
          <ChevronRight className="w-4 h-4 text-ink-deep/40 shrink-0" />
        </button>
      )}
      <div className={isDesktop ? 'grid grid-cols-3 gap-6 items-start' : 'space-y-5'} style={isDesktop ? { '--tt-desk-top': deskTopOffset(barH) } : undefined}>
      {/* Compact summary: group total + currency, then one line of context.
          Balance lives in the page's top action row. */}
      <section className={`tt-card p-3 space-y-1.5${isDesktop ? ' col-span-1 order-2 self-start sticky' : ''}`} style={isDesktop ? { top: 'var(--tt-desk-top)' } : undefined}>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="tt-label text-ink-deep/40">{t('expenses.groupTotal')}</p>
            <p className="font-display text-lg font-bold text-ink-deep truncate leading-tight">{fmt.formatCurrency(groupTotal, baseCurrency)}</p>
          </div>
          <CurrencySelect value={baseCurrency} onChange={changeBaseCurrency} options={currencyOptions} triggerClass="w-32 h-8 shrink-0" />
        </div>

        <div className="flex items-center justify-between gap-2 text-[0.6875rem] text-ink-deep/50">
          <span className="truncate">{t('expenses.expenseCount', { count: expenses.length })}</span>
          <span className="whitespace-nowrap">
            {t('expenses.yourBalance')}{' '}
            <span className={`font-semibold ${myBalance > 0.01 ? 'text-terra-deep' : myBalance < -0.01 ? 'text-ink-deep/70' : 'text-ink-deep/40'}`}>
              {myBalance > 0.01 ? '+' : ''}{fmt.formatCurrency(myBalance, baseCurrency)}
            </span>
          </span>
        </div>

        <p className="text-[0.625rem] text-ink-deep/40 flex items-center gap-1">
          {ratesLoading ? t('expenses.loadingRates') :
            ratesAvailable ? t('expenses.liveRatesAsOf', { time: ratesAsOf ? new Date(ratesAsOf).toLocaleString(fmt.locale, { dateStyle: 'medium', timeStyle: 'short' }) : 'now' }) :
            (<><AlertTriangle className="w-3 h-3" /> {t('expenses.ratesUnavailable')}</>)}
        </p>
      </section>

      {/* Expense timeline — same rail, day markers and card rhythm as Journey */}
      <section className={isDesktop ? 'col-span-2 order-1 min-w-0' : undefined}>
        <h3 className="tt-label text-foreground/50 mb-2.5">{scope === 'mine' ? t('expenses.yourExpenses') : t('expenses.allExpenses')}</h3>
        {filteredExpenses.length === 0 ? (
          <EmptyState
            icon={ReceiptIcon}
            title={catFilter !== 'all' ? t('expenses.noExpensesType') : (scope === 'mine' ? t('expenses.noExpensesMine') : t('expenses.noExpenses'))}
            body={catFilter !== 'all' ? t('expenses.noExpensesTypeBody') : (scope === 'mine' ? t('expenses.noExpensesMineBody') : t('expenses.noExpensesBody'))}
            action={canAddExpense(role) && catFilter === 'all' ? (
              <Button onClick={() => { setEditing(null); setOpen(true); }}>
                <Plus /> {t('expenses.addExpense')}
              </Button>
            ) : undefined}
          />
        ) : (
          <Timeline>
            {days.map((day) => (
              <div key={day} className="space-y-3">
                <TimelineDay day={day} />
                <div className="space-y-3">
                  {byDay[day].map((exp) => {
                    const disp = railDisplay(exp);
                    return (
                      <ExpenseTimelineCard
                        key={exp.id}
                        exp={exp}
                        payer={memberById[exp.payer_member_id]}
                        payerUnit={d.unitOf(exp.payer_member_id)}
                        splits={splitsByExpense[exp.id] || []}
                        members={members}
                        participation={participationOf(splitsByExpense[exp.id] || [], memberById, d.unitOf)}
                        onOpen={() => navigate(`/gathering/${gatheringId}/expenses/${exp.id}`)}
                        displayAmount={disp.amount}
                        displayCurrency={disp.currency}
                        showImages={images}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </Timeline>
        )}
        <RecentlyDeletedRow
          count={deleted.items.length}
          label={t('recentlyDeleted.openAction')}
          onClick={() => setDeletedOpen(true)}
        />
      </section>

      </div>
      {open && (
        <ExpenseForm
          gatheringId={gatheringId}
          members={members}
          currentMember={currentMember}
          expense={editing}
          splits={editing ? splitsByExpense[editing.id] || [] : []}
          baseCurrency={baseCurrency}
          onClose={() => setOpen(false)}
          onSaved={d.reload}
          onDelete={() => deleteExpense(editing)}
        />
      )}

      <RecentlyDeletedSheet
        open={deletedOpen}
        onClose={() => setDeletedOpen(false)}
        title={t('recentlyDeleted.expenseTitle')}
        items={deleted.items.map((exp) => ({
          id: exp.id,
          title: exp.title || t('common.untitled'),
          meta: `${fmt.formatCurrency(exp.amount, exp.currency || 'USD')}${exp.date ? ` · ${exp.date}` : ''}`,
          deletedAt: exp.deleted_at,
        }))}
        loading={deleted.loading}
        onRestore={(it) => {
          const exp = deleted.items.find((e) => e.id === it.id);
          if (exp) restoreExpense(exp);
        }}
        restoringId={restoringId}
        emptyLabel={t('recentlyDeleted.expenseEmpty')}
      />

      <TripClosingSheet
        open={closingOpen}
        onOpenChange={setClosingOpen}
        data={d}
        journeyItems={journeyItems}
        gathering={gathering}
        role={role}
        onChanged={refreshGathering}
      />
    </PageToolbar>
  );
}