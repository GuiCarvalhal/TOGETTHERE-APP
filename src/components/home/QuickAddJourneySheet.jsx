import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import FormSheet from '@/components/tt/FormSheet';
import JourneyItemForm from '@/components/journey/JourneyItemForm';
import TripSelect from '@/components/home/TripSelect';
import useTripContext from '@/hooks/useTripContext';
import { JOURNEY_TYPES } from '@/lib/gatheringHelpers';
import { useI18n } from '@/lib/i18n';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

// "Add journey" from Home. One sheet: the trip dropdown, the kind of segment,
// then the standard segment form (inline, so the whole flow lives in one sheet).
export default function QuickAddJourneySheet({ open, onOpenChange, trips = [], defaultTripId, onSaved }) {
  const { t } = useI18n();
  const [gatheringId, setGatheringId] = useState('');
  const [type, setType] = useState('activity');
  const { context, loading, error } = useTripContext(open ? gatheringId : '');

  useEffect(() => {
    if (open && !gatheringId && defaultTripId) setGatheringId(defaultTripId);
  }, [open, gatheringId, defaultTripId]);

  return (
    <FormSheet open={open} onOpenChange={onOpenChange} title={t('journeyForm.addSegment')}>
      <div className="space-y-4">
        <TripSelect trips={trips} value={gatheringId} onChange={setGatheringId} />

        <div className="space-y-2">
          <Label className="text-ink-deep">{t('journeyForm.type')}</Label>
          <Select value={type} onValueChange={setType}>
            <SelectTrigger className="bg-cream-pale border-ink-charcoal/20 text-ink-deep h-11">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {JOURNEY_TYPES.map((jt) => (
                <SelectItem key={jt.key} value={jt.key}>{t('journeyTypes.' + jt.key)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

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
            key={`${gatheringId}:${type}`}
            inline
            gatheringId={gatheringId}
            currentMember={context.currentMember}
            members={context.members || []}
            initial={{ type }}
            onClose={() => onOpenChange(false)}
            onSaved={onSaved}
          />
        )}
      </div>
    </FormSheet>
  );
}