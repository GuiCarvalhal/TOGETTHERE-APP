import React from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useGathering } from '@/lib/gatheringContext';
import { useExpensesData } from '@/hooks/useExpensesData';
import useFileableTrips from '@/hooks/useFileableTrips';
import { canSeeExpenses } from '@/lib/gatheringHelpers';
import ExpenseForm from '@/components/expenses/ExpenseForm';
import TripSelect from '@/components/home/TripSelect';
import DetailActionBar from '@/components/tt/DetailActionBar';
import Skeleton from '@/components/tt/Skeleton';
import { useI18n } from '@/lib/i18n';
import { Receipt } from 'lucide-react';

// The ONE expense form, as a page: /expenses/new and /expenses/:id/edit.
// Opened from inside a trip (its Add button, or the expense's Edit) and from
// Home's quick link — both land on this exact page, with the trip preselected
// and switchable through the same dropdown the journey page uses.
export default function AddExpensePage() {
  const { expenseId } = useParams();
  const navigate = useNavigate();
  const { t } = useI18n();
  const { gatheringId } = useGathering();
  const d = useExpensesData();
  const trips = useFileableTrips();
  const isEdit = !!expenseId;
  const exp = isEdit ? d.expenseById[expenseId] : null;

  const toList = () => navigate(`/gathering/${gatheringId}/expenses`);
  const back = () => {
    if (window.history.state && window.history.state.idx > 0) navigate(-1);
    else toList();
  };

  if (!canSeeExpenses(d.role)) {
    return (
      <div className="space-y-4">
        <DetailActionBar onBack={back} />
        <div className="tt-card p-10 text-center max-w-md mx-auto">
          <Receipt className="w-10 h-10 text-terra mx-auto mb-4" />
          <p className="font-display text-2xl mb-2 text-ink-deep">{t('expenses.viewersExcluded')}</p>
          <p className="text-ink-deep/60 text-sm">{t('expenses.viewersExcludedBody')}</p>
        </div>
      </div>
    );
  }

  if (d.loading) {
    return (
      <div className="space-y-4">
        <DetailActionBar onBack={back} />
        <div className="mt-5 max-w-2xl space-y-4">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    );
  }

  if (isEdit && !exp) {
    return (
      <div className="space-y-4">
        <DetailActionBar onBack={back} />
        <div className="tt-card p-10 text-center max-w-md mx-auto">
          <Receipt className="w-10 h-10 text-terra mx-auto mb-4" />
          <p className="font-display text-2xl mb-2 text-ink-deep">{t('expenseDetail.notFound')}</p>
          <p className="text-ink-deep/60 text-sm">{t('expenseDetail.notFoundBody')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <DetailActionBar onBack={back} />
      <div className="mt-5 max-w-2xl space-y-4">
        <h1 className="font-display text-2xl font-bold text-ink-deep">
          {isEdit ? t('expenseForm.editExpense') : t('expenseForm.addExpense')}
        </h1>
        {!isEdit && (
          <TripSelect
            trips={trips}
            value={gatheringId}
            onChange={(id) => { if (id && id !== gatheringId) navigate(`/gathering/${id}/expenses/new`, { replace: true }); }}
          />
        )}
        <ExpenseForm
          inline
          gatheringId={gatheringId}
          members={d.members}
          currentMember={d.currentMember}
          expense={exp}
          splits={exp ? d.splitsByExpense[exp.id] || [] : []}
          baseCurrency={d.baseCurrency}
          onClose={isEdit ? () => navigate(`/gathering/${gatheringId}/expenses/${expenseId}`, { replace: true }) : toList}
          onSaved={() => {}}
        />
      </div>
    </div>
  );
}