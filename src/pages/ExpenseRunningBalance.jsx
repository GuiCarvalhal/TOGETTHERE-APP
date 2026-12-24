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
import SettleUpList from '@/components/expenses/SettleUpList';
import PairwiseDebtList from '@/components/expenses/PairwiseDebtList';
import { useGathering } from '@/lib/gatheringContext';
import { firstName } from '@/components/expenses/UnitIdentity';
import { SETTLE_ROUNDING_TOLERANCE } from '@/lib/gatheringHelpers';
import { Button } from '@/components/ui/button';
import Skeleton from '@/components/tt/Skeleton';
import { AlertTriangle, FileText, BarChart3 } from 'lucide-react';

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

  const { units, settle, pairwiseDebts, baseCurrency, changeBaseCurrency, currencyOptions, ratesAvailable, ratesLoading, ratesAsOf, balanceFor, unitOf, currentMember, expenses, memberById, expenseInBase, displayFor, isManager } = d;
  // How many settle-up legs the receivers already confirmed as received.
  const settledCount = settle.filter((tx) => Boolean(tx.paid)).length;

  // A settle-up party is an expense UNIT (an individual, or a whole household),
  // drawn by the shared UnitFace so every list shows it the same way.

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

      {/* ONE plan for everybody. The balances and the settle-up legs below are
          computed from the trip's whole ledger for every role, so a member and
          the owner read exactly the same numbers and the same simplified
          transfers — nobody sees a different split of the same debt. */}
      {currentMember && (
        <p className="text-sm text-ink-deep/60">
          {t('expenses.yourBalance')}:{' '}
          <span className="font-semibold text-ink-deep">
            {fmt.formatCurrency(balanceFor(currentMember.id), baseCurrency)}
          </span>
        </p>
      )}

      {/* 1 · WHO OWES WHOM — the detailed reading of the trip's money: every
          pair of parties that owes something, each on its own row (opposite
          directions already netted, but never routed through a third party).
          This is the answer to "the Barons owe Emanuele", "the Barons owe
          Nazila", "Nazila owes Emanuele" — one line each. */}
      <section>
        <h3 className="tt-label text-foreground/50 mb-2.5">{t('expenseBalance.whoOwesWhom')}</h3>
        <div className="tt-card p-4">
          {pairwiseDebts.length === 0 ? (
            <p className="text-sm text-ink-deep/50">{t('expenseBalance.noDebts')}</p>
          ) : (
            <>
              <p className="text-[0.6875rem] text-ink-deep/50 mb-2">{t('expenseBalance.whoOwesWhomHint')}</p>
              <PairwiseDebtList debts={pairwiseDebts} currency={baseCurrency} />
            </>
          )}
        </div>
      </section>

      {/* 2 · SETTLEMENT — the same money as a payment plan: the fewest transfers
          that still close every debt, so nobody pays five people when one
          payment does it. Each leg is confirmed by the person RECEIVING the
          money, and a confirmed leg stays on screen struck through. Anything
          within the rounding tolerance counts as settled, so a rounded payment
          never comes back as a leftover cent. */}
      {(settle.length > 0 || paymentsFinalized) && (
        <section>
          <h3 className="tt-label text-foreground/50 mb-2.5">{t('expenseBalance.settleUp')}</h3>
          <div className="tt-card p-4 space-y-2">
            {settle.length > 0 && !paymentsFinalized && (
              <p className="text-[0.6875rem] text-ink-deep/50">
                {t('expenseBalance.settlementProgress', { done: settledCount, total: settle.length })}
              </p>
            )}
            <SettleUpList
              gatheringId={id}
              settle={settle}
              currentMember={currentMember}
              paymentsFinalized={paymentsFinalized}
              currency={baseCurrency}
              onChanged={d.reload}
            />
            {settle.length === 0 && paymentsFinalized && (
              <p className="text-sm text-ink-deep/50">{t('expenseBalance.paymentsFinalized')}</p>
            )}
            {settle.length > 0 && settledCount === settle.length && !paymentsFinalized && (
              <p className="text-sm font-semibold text-terra-deep">{t('expenseBalance.allSettlementsConfirmed')}</p>
            )}
            <SettleGatheringBar canManage={isManager} inline />
          </div>
        </section>
      )}

      {/* 3 · BALANCES — each party's net position, read from the same ledger. */}
      <section>
        <h3 className="tt-label text-foreground/50 mb-2.5">{t('expenseBalance.balances')}</h3>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {/* ONE card per expense PARTY: a household is a single card carrying its
              whole balance (its members' balances summed), never one card per
              person — so a family is never read as separate individuals. */}
          {units.map((u) => {
            const rep = u.members[0];
            const isFamily = u.type === 'family';
            // A statement is built from the expenses the reader may see, so only
            // the owner/admins (and a person's own party) can open one.
            const canOpen = isManager || u.members.some((m) => m.id === currentMember?.id);
            const names = u.members.map(firstName).filter(Boolean).join(', ');
            const bal = balanceFor(rep.id) || 0;
            // A leftover under the rounding tolerance reads as settled: the same
            // rule the two debt views use, so no card claims a debt they drop.
            const positive = bal > SETTLE_ROUNDING_TOLERANCE;
            const negative = bal < -SETTLE_ROUNDING_TOLERANCE;
            return (
              <button
                key={u.key}
                onClick={canOpen ? () => navigate(`/gathering/${id}/expenses/statement/${rep.id}`) : undefined}
                className={`tt-card p-3.5 flex items-center gap-3 text-left transition-colors${canOpen ? ' hover:border-terra/30' : ' cursor-default'}`}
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
      </div>
    </div>
  );
}