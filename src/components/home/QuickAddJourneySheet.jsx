import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import FormSheet from '@/components/tt/FormSheet';
import JourneyItemForm from '@/components/journey/JourneyItemForm';
import TripSelect from '@/components/home/TripSelect';
import useTripContext from '@/hooks/useTripContext';
import { useI18n } from '@/lib/i18n';

// "Add journey" from Home. One sheet: the trip dropdown on top, the standard
// segment form below it (inline, so the whole flow lives in a single sheet).
export default function QuickAddJourneySheet({ open, onOpenChange, trips = [], defaultTripId, onSaved }) {
  const { t } = useI18n();
  const [gatheringId, setGatheringId] = useState('');
  const { context, loading, error } = useTripContext(open ? gatheringId : '');

  useEffect(() => {
    if (open && !gatheringId && defaultTripId) setGatheringId(defaultTripId);
  }, [open, gatheringId, defaultTripId]);

  return (
    <FormSheet open={open} onOpenChange={onOpenChange} title={t('journeyForm.addSegment')}>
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
          <JourneyItemForm
            key={gatheringId}
            inline
            gatheringId={gatheringId}
            currentMember={context.currentMember}
            members={context.members || []}
            onClose={() => onOpenChange(false)}
            onSaved={onSaved}
          />
        )}
      </div>
    </FormSheet>
  );
}