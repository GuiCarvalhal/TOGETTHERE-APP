import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useExpensesData } from '@/hooks/useExpensesData';
import { useI18n } from '@/lib/i18n';
import { goBack } from '@/lib/goBack';
import { isParticipant } from '@/lib/gatheringHelpers';
import { useGathering } from '@/lib/gatheringContext';
import MemberAvatar from '@/components/tt/MemberAvatar';
import AvatarStack from '@/components/tt/AvatarStack';
import { firstName } from '@/components/expenses/UnitIdentity';
import PairwiseDebtList from '@/components/expenses/PairwiseDebtList';
import SettleUpList from '@/components/expenses/SettleUpList';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import Skeleton from '@/components/tt/Skeleton';
import EmptyState from '@/components/tt/EmptyState';
import { ChevronLeft, FileText } from 'lucide-react';

export default function ExpenseStatement() {
  const navigate = useNavigate();
  const { id, memberId } = useParams();
  const { t, fmt } = useI18n();
  const d = useExpensesData();
  const { gathering } = useGathering();
  const paymentsFinalized = Boolean(gathering?.settled_at);
  const [selectedMember, setSelectedMember] = useState(memberId || d.currentMember?.id || d.participantMembers[0]?.id || '');

  if (d.loading) return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <Skeleton className="w-11 h-11 rounded-full" />
        <Skeleton className="h-7 w-40" />
      </div>
      <Skeleton className="h-28 w-full" />
    </div>
  );
  if (d.error) return (
    <div className="tt-card p-10 text-center max-w-md mx-auto">
      <p className="font-display text-2xl mb-2 text-ink-deep">{t('expenseStatement.couldNotLoad')}</p>
      <button onClick={d.reload} className="px-5 py-2.5 rounded-full bg-terra text-cream font-semibold">{t('common.tryAgain')}</button>
    </div>
  );

  const { memberById, expenses, splits, baseCurrency, expenseInBase, splitInBase, unitIdsOf, familyNameFor, balanceFor, units, unitOf, settle, pairwiseDebts } = d;
  // A statement is only truthful for somebody who sees every expense, so the
  // party picker belongs to the owner and admins. A member gets their own.
  const isManager = d.role === 'owner' || d.role === 'admin';
  const activeId = isManager ? selectedMember : (d.currentMember?.id || selectedMember);
  const member = memberById[activeId];
  // A statement belongs to a PARTY, not a person: a family is one party, so it is
  // named by the household and its people are listed by first name only.
  const unit = unitOf?.(activeId) || null;
  const isFamily = unit?.type === 'family';
  const unitNames = isFamily ? unit.members.map(firstName).filter(Boolean).join(', ') : '';
  const displayName = isFamily ? (unit.name || unitNames || '—') : (member?.full_name || t('profileView.member'));
  // The picker selects a party; a family keeps a representative member id in the
  // URL so the statement math (already unit-wide) stays unchanged.
  const selectValue = unit ? unit.members[0].id : activeId;

  // Family unit: a household's paid/share/net are reported whole for each of
  // its members, so a share assigned to the family is never halved on screen.
  const unitIds = new Set(unitIdsOf(activeId));
  const paid = expenses.filter((e) => unitIds.has(e.payer_member_id));
  const unitSplits = splits.filter((s) => unitIds.has(s.member_id));
  const shareExpIds = new Set(unitSplits.map((s) => s.expense_id));
  const sharedWith = expenses.filter((e) => shareExpIds.has(e.id));
  const net = balanceFor(activeId);
  const totalPaid = paid.reduce((s, e) => s + expenseInBase(e), 0);
  const totalShare = unitSplits.reduce((s, sp) => s + splitInBase(sp), 0);

  const myShareOf = (exp) => unitSplits
    .filter((s) => s.expense_id === exp.id)
    .reduce((sum, s) => sum + splitInBase(s), 0);

  const Row = ({ exp, showShare }) => {
    // Viewers never appear in an expense list: a legacy viewer payer is kept in
    // the balance math but filtered from the displayed payer name.
    const payerMember = memberById[exp.payer_member_id];
    // A payer inside a family is named by the household, never by one member.
    const payerName = payerMember && isParticipant(payerMember.role)
      ? (familyNameFor(exp.payer_member_id) || payerMember.full_name)
      : '—';
    return (
    <div className="tt-card p-3 flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-ink-deep text-sm truncate">{exp.title}</p>
        <p className="text-xs text-ink-deep/50 truncate">{fmt.formatDate(exp.date)} · {payerName}</p>
      </div>
      <div className="text-right shrink-0">
        <p className="font-display font-bold text-ink-deep whitespace-nowrap">{fmt.formatCurrency(expenseInBase(exp), baseCurrency)}</p>
        {showShare && <p className="text-xs text-ink-deep/50 whitespace-nowrap">{t('expenseStatement.yourShare', { amount: fmt.formatCurrency(myShareOf(exp), baseCurrency) })}</p>}
      </div>
    </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <button onClick={() => goBack(navigate, `/gathering/${id}/expenses`)} aria-label={t('common.back')} className="w-11 h-11 flex items-center justify-center rounded-full hover:bg-foreground/5 text-foreground"><ChevronLeft className="w-5 h-5" /></button>
        <h1 className="font-display text-xl font-bold text-foreground">{t('expenseStatement.statement')}</h1>
      </div>

      {/* Member selector + summary */}
      <section className="tt-card p-4 space-y-3">
        <div className="flex items-center gap-3">
          {isFamily ? <AvatarStack people={unit.members} max={3} size="md" /> : <MemberAvatar member={member} size="md" />}
          {isManager ? (
          <Select
            value={selectValue}
            onValueChange={(v) => { setSelectedMember(v); navigate(`/gathering/${id}/expenses/statement/${v}`, { replace: true }); }}
          >
            <SelectTrigger className="bg-cream-pale border-ink-charcoal/20 text-ink-deep flex-1 h-10"><SelectValue /></SelectTrigger>
            <SelectContent>
              {/* Parties, not people: a family is one option, named by the family. */}
              {units.map((u) => (
                <SelectItem key={u.key} value={u.members[0].id}>
                  {u.type === 'family'
                    ? (u.name || u.members.map(firstName).filter(Boolean).join(', '))
                    : (u.members[0].full_name || t('account.member'))}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          ) : (
            <p className="flex-1 min-w-0 text-sm font-semibold text-ink-deep truncate">{displayName}</p>
          )}
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          <div>
            <p className="tt-label text-ink-deep/40">{t('expenseStatement.paid')}</p>
            <p className="font-display text-lg font-bold text-ink-deep truncate">{fmt.formatCurrency(totalPaid, baseCurrency)}</p>
          </div>
          <div>
            <p className="tt-label text-ink-deep/40">{t('expenseStatement.share')}</p>
            <p className="font-display text-lg font-bold text-ink-deep truncate">{fmt.formatCurrency(totalShare, baseCurrency)}</p>
          </div>
          <div>
            <p className="tt-label text-ink-deep/40">{t('expenseStatement.net')}</p>
            <p className={`font-display text-lg font-bold truncate ${net > 0.01 ? 'text-terra-deep' : net < -0.01 ? 'text-ink-deep/70' : 'text-ink-deep/40'}`}>
              {net > 0.01 ? '+' : ''}{fmt.formatCurrency(net, baseCurrency)}
            </p>
          </div>
        </div>
        <p className="text-xs text-ink-deep/55">
          {net > 0.01 ? t('expenseStatement.isOwed', { name: displayName, amount: fmt.formatCurrency(net, baseCurrency) }) : net < -0.01 ? t('expenseStatement.owes', { name: displayName, amount: fmt.formatCurrency(Math.abs(net), baseCurrency) }) : t('expenseStatement.settledUp', { name: displayName })}
        </p>
        {isFamily && unitNames && (
          <p className="text-[0.6875rem] text-ink-deep/45 truncate">{unitNames}</p>
        )}
      </section>

      {/* Two views of the same money, in this order:
          1) the DETAILED map — every pair of parties that owes money, each on its
             own line, exactly as the ledger stands (a household's debt to each
             person shows separately);
          2) the SUGGESTION — those same debts netted so the trip closes with the
             fewest transfers, which is what people actually pay. */}
      <section>
        <h3 className="tt-label text-foreground/50 mb-2.5">{t('expenseStatement.detailedTitle')}</h3>
        <div className="tt-card p-4">
          {pairwiseDebts.length === 0 ? (
            <p className="text-sm text-ink-deep/50">{t('expenseStatement.detailedEmpty')}</p>
          ) : (
            <>
              <p className="text-[0.6875rem] text-ink-deep/50 mb-2">{t('expenseStatement.detailedHint')}</p>
              <PairwiseDebtList debts={pairwiseDebts} currency={baseCurrency} />
            </>
          )}
        </div>
      </section>

      {settle.length > 0 && (
        <section>
          <h3 className="tt-label text-foreground/50 mb-2.5">{t('expenseStatement.suggestionTitle')}</h3>
          <div className="tt-card p-4 space-y-2">
            <p className="text-[0.6875rem] text-ink-deep/50">{t('expenseStatement.suggestionHint')}</p>
            <SettleUpList
              gatheringId={id}
              settle={settle}
              currentMember={d.currentMember}
              paymentsFinalized={paymentsFinalized}
              currency={baseCurrency}
              onChanged={d.reload}
            />
          </div>
        </section>
      )}

      <section>
        <h3 className="tt-label text-foreground/50 mb-2.5">{t('expenseStatement.paidBy', { name: displayName })}</h3>
        {paid.length === 0 ? (
          <EmptyState icon={FileText} title={t('expenseStatement.nothingPaid')} body={t('expenseStatement.nothingPaidBody', { name: displayName })} />
        ) : (
          <div className="space-y-3">
            {paid.map((exp) => <Row key={exp.id} exp={exp} showShare={exp.payer_member_id !== activeId} />)}
          </div>
        )}
      </section>

      <section>
        <h3 className="tt-label text-foreground/50 mb-2.5">{t('expenseStatement.sharedWith', { name: displayName })}</h3>
        {sharedWith.length === 0 ? (
          <EmptyState icon={FileText} title={t('expenseStatement.noShared')} body={t('expenseStatement.noSharedBody', { name: displayName })} />
        ) : (
          <div className="space-y-3">
            {sharedWith.map((exp) => <Row key={exp.id} exp={exp} showShare />)}
          </div>
        )}
      </section>
    </div>
  );
}