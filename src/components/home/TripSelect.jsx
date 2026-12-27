import React from 'react';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useI18n } from '@/lib/i18n';

// Trip dropdown used by the forms opened from Home: current, future and past
// trips (archived ones never reach this list, nor does a trip the person only
// watches as a Viewer).
export default function TripSelect({ trips = [], value, onChange }) {
  const { t } = useI18n();

  return (
    <div className="space-y-2">
      <Label className="text-ink-deep">{t('home.trip')}</Label>
      <Select value={value || undefined} onValueChange={onChange}>
        <SelectTrigger className="bg-cream-pale border-ink-charcoal/20 text-ink-deep h-11">
          <SelectValue placeholder={t('home.selectTrip')} />
        </SelectTrigger>
        <SelectContent>
          {trips.map((trip) => (
            <SelectItem key={trip.id} value={trip.id}>{trip.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}