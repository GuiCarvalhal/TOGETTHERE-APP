import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { canManageGathering } from '@/lib/gatheringHelpers';
import { useExpensesData } from '@/hooks/useExpensesData';
import { useViewPrefs } from '@/hooks/useViewPrefs';
import { useI18n } from '@/lib/i18n';
import { goBack } from '@/lib/goBack';
import MemberAvatar from '@/components/tt/MemberAvatar';
import AvatarStack from '@/components/tt/AvatarStack';
import CurrencySelect from '@/components/expenses/CurrencySelect';
import DetailActionBar from '@/components/tt/DetailActionBar';
import ExpenseGraphPanel from '@/components/expenses/ExpenseGraphPanel';
import SettleGatheringBar from '@/components/expenses/SettleGatheringBar';
import { firstName } from '@/components/expenses/UnitIdentity';
import { Button } from '@/components/ui/button';
import Skeleton from '@/components/tt/Skeleton';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { ArrowRight, AlertTriangle, FileText, BarChart3, Pencil, Trash2, Loader2 } from 'lucide-react';

export default function ExpenseRunningBalance() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { t, fmt } = useI18n();
  const d = useExpensesData();
  // The chart is no longer a main-Expenses action: the Balance page owns it, so
  // it reads/writes the same persisted graphOpen preference here.
  const { scope, graphOpen, setGraphOpen } = useViewPrefs(id);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (d.loading) return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <Skeleton className="w-11 h-11 rounded-full" />
        <Skeleton className="h-7 w-44" />
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20" />)}
      </div>
    </div>
  );
  if (d.error) return (
    <div className="tt-card p-10 text-center max-w-md mx-auto">
      <p className="font-display text-2xl mb-2 text-ink-deep">{t('expenseBalance.couldNotLoad')}</p>
      <button onClick={d.reload} className="px-5 py-2.5 rounded-full bg-terra text-cream font-semibold">{t('common.tryAgain')}</button>
    </div>
  );

  const { units, settle, baseCurrency, changeBaseCurrency, currencyOptions, ratesAvailable, ratesLoading, ratesAsOf, balanceFor, unitOf, currentMember, expenses, memberById, expenseInBase, displayFor } = d;

  // Gathering-level edit/delete: same gate as the settings page (owner only) and
  // the same delete function it calls, so nothing about permissions changes.
  const canManage = canManageGathering(d.role);

  async function handleDeleteGathering() {
    setDeleting(true);
    try {
      await base44.functions.invoke('deleteGathering', { gathering_id: id });
      navigate('/');
    } catch (err) {
      setDeleting(false);
      alert(err.response?.data?.error || err.message || t('settings.couldNotDelete'));
    }
  }

  // A settle-up party is an expense UNIT: an individual, or a whole family
  // (shown with its household name), so a household settles in one transfer.
  const unitLabel = (u) => (u?.type === 'family' ? u.name : (u?.members?.[0]?.full_name || '—'));
  const UnitFace = ({ unit }) => (unit?.type === 'family'
    ? <AvatarStack people={unit.members} max={3} size="xs" />
    : <MemberAvatar member={unit?.members?.[0]} size="sm" />);

  return (
    <div>
      {/* Action row, fixed order: Back · Expenses · Individual Statement · Chart
          (Edit / Delete follow the same pattern once they have a target here). */}
      <DetailActionBar
        onBack={() => goBack(navigate, `/gathering/${id}/expenses`)}
        onOpenGathering={() => navigate(`/gathering/${id}/expenses`)}
        openGatheringLabel={t('expenses.goToExpenses')}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              className="shrink-0 px-2"
              onClick={() => navigate(`/gathering/${id}/expenses/statement/${currentMember?.id || ''}`)}
              aria-label={t('expenses.individualStatement')}
              title={t('expenses.individualStatement')}
            >
              <FileText />
              <span className="hidden sm:inline">{t('expenses.individualStatement')}</span>
            </Button>
            <Button
              variant={graphOpen ? 'default' : 'outline'}
              size="sm"
              onClick={() => setGraphOpen(!graphOpen)}
              aria-pressed={graphOpen}
              aria-label={graphOpen ? t('toolbar.hideGraph') : t('toolbar.showGraph')}
              className={`shrink-0${graphOpen ? ' bg-terra/10 text-terra-deep hover:bg-terra/15 border border-terra/25' : ''}`}
            >
              <BarChart3 />
            </Button>
            {canManage && (
              <Button
                variant="secondary"
                size="sm"
                className="shrink-0 px-2"
                onClick={() => navigate(`/gathering/${id}/settings`)}
                aria-label={t('detailActionBar.edit')}
                title={t('detailActionBar.edit')}
              >
                <Pencil />
                <span className="hidden sm:inline">{t('detailActionBar.edit')}</span>
              </Button>
            )}
            {canManage && (
              <Button
                variant="destructive"
                size="icon"
                className="shrink-0"
                onClick={() => setDeleteOpen(true)}
                aria-label={t('settings.deleteGathering')}
                title={t('settings.deleteGathering')}
              >
                <Trash2 />
              </Button>
            )}
          </>
        }
      />

      <div className="mt-5 space-y-5">
      <div className="flex items-center gap-3">
        <h1 className="font-display text-xl font-bold text-foreground">{t('expenseBalance.runningBalance')}</h1>
        <div className="ml-auto"><CurrencySelect value={baseCurrency} onChange={changeBaseCurrency} options={currencyOptions} triggerClass="w-44 h-9" /></div>
      </div>

      {/* Payments finalized: the owner closes the trip's debts so it stops
          feeding the consolidated balances on Home. Reversible. */}
      <SettleGatheringBar canManage={canManage} />

      {graphOpen && (
        <ExpenseGraphPanel
          expenses={expenses}
          memberById={memberById}
          expenseInBase={expenseInBase}
          displayFor={displayFor}
          baseCurrency={baseCurrency}
          ratesAvailable={ratesAvailable}
          scope={scope}
          unitOf={unitOf}
        />
      )}

      <p className="text-[0.6875rem] text-ink-deep/45 flex items-center gap-1">
        {ratesLoading ? t('expenseBalance.loadingRates') :
          ratesAvailable ? t('expenseBalance.liveRatesAsOf', { time: ratesAsOf ? new Date(ratesAsOf).toLocaleString(fmt.locale, { dateStyle: 'medium', timeStyle: 'short' }) : t('flightStatus.justNow') }) :
          (<><AlertTriangle className="w-3 h-3" /> {t('expenseBalance.ratesUnavailable')}</>)}
      </p>

      <section>
        <h3 className="tt-label text-foreground/50 mb-2.5">{t('expenseBalance.balances')}</h3>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {/* ONE card per expense PARTY: a household is a single card carrying its
              whole balance (its members' balances summed), never one card per
              person — so a family is never read as separate individuals. */}
          {units.map((u) => {
            const rep = u.members[0];
            const isFamily = u.type === 'family';
            const names = u.members.map(firstName).filter(Boolean).join(', ');
            const bal = balanceFor(rep.id) || 0;
            const positive = bal > 0.01;
            const negative = bal < -0.01;
            return (
              <button
                key={u.key}
                onClick={() => navigate(`/gathering/${id}/expenses/statement/${rep.id}`)}
                className="tt-card p-3.5 flex items-center gap-3 text-left hover:border-terra/30 transition-colors"
              >
                {isFamily ? <AvatarStack people={u.members} max={3} size="md" /> : <MemberAvatar member={rep} size="md" />}
                <div className="min-w-0">
                  <p className="font-semibold text-ink-deep text-sm truncate">{isFamily ? (u.name || names || '—') : (rep.full_name || '—')}</p>
                  {isFamily && names && <p className="text-[0.625rem] text-ink-deep/45 truncate">{names}</p>}
                  <p className={`text-sm font-semibold ${positive ? 'text-terra-deep' : negative ? 'text-ink-deep/70' : 'text-ink-deep/40'}`}>
                    {positive ? t('expenseBalance.isOwed', { amount: fmt.formatCurrency(Math.abs(bal), baseCurrency) }) : negative ? t('expenseBalance.owes', { amount: fmt.formatCurrency(Math.abs(bal), baseCurrency) }) : t('expenseBalance.settled', { amount: fmt.formatCurrency(Math.abs(bal), baseCurrency) })}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {settle.length > 0 && (
        <section>
          <h3 className="tt-label text-foreground/50 mb-2.5">{t('expenseBalance.settleUp')}</h3>
          <div className="tt-card p-4 space-y-2">
            {settle.map((tx, i) => (
              <div key={i} className="flex items-center gap-2 sm:gap-3 min-w-0">
                <UnitFace unit={tx.from} />
                <span className="text-sm text-ink-deep font-medium min-w-0 truncate">{unitLabel(tx.from)}</span>
                <ArrowRight className="w-4 h-4 text-terra-deep mx-1 shrink-0" />
                <UnitFace unit={tx.to} />
                <span className="text-sm text-ink-deep font-medium min-w-0 truncate">{unitLabel(tx.to)}</span>
                <span className="ml-auto font-display text-base font-bold text-terra-deep shrink-0">{fmt.formatCurrency(tx.amount, baseCurrency)}</span>
              </div>
            ))}
          </div>
        </section>
      )}
      </div>

      {/* Delete gathering — the same confirmation and function the settings
          page uses (soft delete with a 30-day restore window). */}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent className="bg-card">
          <AlertDialogHeader>
            <AlertDialogTitle>{t('settings.deleteGathering')}</AlertDialogTitle>
            <AlertDialogDescription>{t('settings.dangerDesc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteGathering}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? <Loader2 className="animate-spin" /> : <Trash2 />}
              {t('settings.deleteGathering')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}