import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import FormSheet from '@/components/tt/FormSheet';
import ExpenseForm from '@/components/expenses/ExpenseForm';
import TripSelect from '@/components/home/TripSelect';
import useTripContext from '@/hooks/useTripContext';
import { useI18n } from '@/lib/i18n';

// "Add expense" from Home. One sheet: the trip dropdown on top, the standard
// expense form below it. The form is keyed by the trip so switching trips
// rebuilds the split selection for that trip's roster.
export default function QuickAddExpenseSheet({ open, onOpenChange, trips = [], defaultTripId, onSaved }) {
  const { t } = useI18n();
  const [gatheringId, setGatheringId] = useState('');
  const { context, loading, error } = useTripContext(open ? gatheringId : '');

  // Preselect the trip that matters now (ongoing, else the next one) the first
  // time the sheet opens, so the common case is one tap.
  useEffect(() => {
    if (open && !gatheringId && defaultTripId) setGatheringId(defaultTripId);
  }, [open, gatheringId, defaultTripId]);

  return (
    <FormSheet open={open} onOpenChange={onOpenChange} title={t('expenses.addExpense')}>
      <div className="space-y-4">
        <TripSelect trips={trips} value={gatheringId} onChange={setGatheringId} />

        {!gatheringId ? (
          <p className="text-sm text-ink-deep/55">{t('home.quickPickTrip')}</p>
        ) : error ? (
          <p className="text-sm text-terra-deep">{error}</p>
        ) : loading || !context ? (
          <p className="flex items-center gap-2 text-sm text-ink-deep/50 py-2">
            <Loader2 className="w-4 h-4 animate-spin" /> {t('common.loading')}
          </p>
        ) : (
          <ExpenseForm
            key={gatheringId}
            inline
            gatheringId={gatheringId}
            members={context.members || []}
            currentMember={context.currentMember}
            expense={null}
            splits={[]}
            onClose={() => onOpenChange(false)}
            onSaved={onSaved}
          />
        )}
      </div>
    </FormSheet>
  );
}