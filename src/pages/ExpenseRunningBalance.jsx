import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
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
import { useGathering } from '@/lib/gatheringContext';
import { firstName } from '@/components/expenses/UnitIdentity';
import { Button } from '@/components/ui/button';
import Skeleton from '@/components/tt/Skeleton';
import { ArrowRight, AlertTriangle, FileText, BarChart3 } from 'lucide-react';

export default function ExpenseRunningBalance() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { t, fmt } = useI18n();
  const d = useExpensesData();
  // The chart is no longer a main-Expenses action: the Balance page owns it, so
  // it reads/writes the same persisted graphOpen preference here.
  const { scope, graphOpen, setGraphOpen } = useViewPrefs(id);
  // The settle-up summary closes with the gathering-level payment switch, so
  // this page needs the gathering's own state (not only its expenses).
  const { gathering } = useGathering();
  const paymentsFinalized = Boolean(gathering?.settled_at);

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

  const { units, settle, baseCurrency, changeBaseCurrency, currencyOptions, ratesAvailable, ratesLoading, ratesAsOf, balanceFor, unitOf, currentMember, expenses, memberById, expenseInBase, displayFor, isManager, myDebts } = d;

  // A settle-up party is an expense UNIT: an individual, or a whole family
  // (shown with its household name), so a household settles in one transfer.
  const unitLabel = (u) => (u?.type === 'family' ? u.name : (u?.members?.[0]?.full_name || '—'));
  const UnitFace = ({ unit }) => (unit?.type === 'family'
    ? <AvatarStack people={unit.members} max={3} size="xs" />
    : <MemberAvatar member={unit?.members?.[0]} size="sm" />);

  return (
    <div>
      {/* Action row, fixed order: Back · Expenses · Individual Statement · Chart.
          Gathering-level actions (edit, delete) belong to the gathering settings,
          never to this page's own bar. */}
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
          </>
        }
      />

      <div className="mt-5 space-y-5">
      <div className="flex items-center gap-3">
        <h1 className="font-display text-xl font-bold text-foreground">{t('expenseBalance.runningBalance')}</h1>
        <div className="ml-auto"><CurrencySelect value={baseCurrency} onChange={changeBaseCurrency} options={currencyOptions} triggerClass="w-44 h-9" /></div>
      </div>

      {/* The chart sums the trip's spending, so it is only shown to the people
          who can see every expense (owner and admins). */}
      {graphOpen && isManager && (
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

      {/* A member sees the expenses they are involved in, never the trip's whole
          ledger, so the group's balance grid and settle-up belong to the owner
          and admins only. A member gets their own pairwise debts below. */}
      {!isManager && (
        <section>
          <h3 className="tt-label text-foreground/50 mb-2.5">{t('expenseBalance.youSettleWith')}</h3>
          <div className="tt-card p-4 space-y-3">
            <p className="text-sm text-ink-deep/60">
              {t('expenses.yourBalance')}:{' '}
              <span className="font-semibold text-ink-deep">
                {fmt.formatCurrency(currentMember ? balanceFor(currentMember.id) : 0, baseCurrency)}
              </span>
            </p>
            {myDebts.length === 0 ? (
              <p className="text-sm text-ink-deep/50">{t('expenseBalance.youAreEven')}</p>
            ) : myDebts.map((debt) => {
              const label = debt.unit?.type === 'family'
                ? debt.unit.name
                : (debt.unit?.members?.[0]?.full_name || '—');
              return (
                <div key={debt.unit.key} className="flex items-center gap-2 sm:gap-3 min-w-0">
                  <UnitFace unit={debt.unit} />
                  <div className="min-w-0">
                    <p className="text-sm text-ink-deep font-medium truncate">{label}</p>
                    <p className="text-[0.6875rem] text-ink-deep/50 truncate">
                      {debt.amount > 0 ? t('expenseBalance.debtOwedToMe') : t('expenseBalance.debtIOwe')}
                    </p>
                  </div>
                  <span className="ml-auto font-display text-base font-bold text-terra-deep shrink-0">
                    {fmt.formatCurrency(Math.abs(debt.amount), baseCurrency)}
                  </span>
                </div>
              );
            })}
            <p className="text-[0.6875rem] text-ink-deep/45 pt-2 border-t border-ink-charcoal/15">{t('expenseBalance.onlyInvolved')}</p>
          </div>
        </section>
      )}

      {isManager && (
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
      )}

      {/* Settle-up summary: who owes whom, closed by the gathering's payment
          switch. Once the payments are finalized the amounts stay on screen for
          reference but are struck through — they are no longer live debts. */}
      {isManager && (settle.length > 0 || paymentsFinalized) && (
        <section>
          <h3 className="tt-label text-foreground/50 mb-2.5">{t('expenseBalance.settleUp')}</h3>
          <div className="tt-card p-4 space-y-2">
            {settle.map((tx, i) => (
              <div key={i} className={`flex items-center gap-2 sm:gap-3 min-w-0${paymentsFinalized ? ' opacity-50' : ''}`}>
                <UnitFace unit={tx.from} />
                <span className="text-sm text-ink-deep font-medium min-w-0 truncate">{unitLabel(tx.from)}</span>
                <ArrowRight className="w-4 h-4 text-terra-deep mx-1 shrink-0" />
                <UnitFace unit={tx.to} />
                <span className="text-sm text-ink-deep font-medium min-w-0 truncate">{unitLabel(tx.to)}</span>
                <span className={`ml-auto font-display text-base font-bold shrink-0 ${paymentsFinalized ? 'text-ink-deep/60 line-through decoration-ink-deep/40' : 'text-terra-deep'}`}>
                  {fmt.formatCurrency(tx.amount, baseCurrency)}
                </span>
              </div>
            ))}
            {settle.length === 0 && paymentsFinalized && (
              <p className="text-sm text-ink-deep/50">{t('expenseBalance.paymentsFinalized')}</p>
            )}
            <SettleGatheringBar canManage={isManager} inline />
          </div>
        </section>
      )}
      </div>
    </div>
  );
}