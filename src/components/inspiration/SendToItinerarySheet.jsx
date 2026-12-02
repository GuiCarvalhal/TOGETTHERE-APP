import React, { useEffect, useMemo, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useToast } from '@/components/ui/use-toast';
import { useI18n } from '@/lib/i18n';
import FormSheet from '@/components/tt/FormSheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { dayKey, itemsOnDay, suggestSlot } from '@/lib/inspirationOrder';
import { CalendarClock, Loader2, MapPin } from 'lucide-react';

const JOURNEY_TYPES = ['activity', 'hotel', 'other'];

// Sends an idea into the itinerary. Day and time are pre-filled from the
// closest existing stop on that day when coordinates exist (the ordering
// suggestion), and every field stays editable — the suggestion never locks the
// user in.
export default function SendToItinerarySheet({ open, onOpenChange, idea, days = [], journeyItems = [], onFiled }) {
  const { t, fmt } = useI18n();
  const { toast } = useToast();
  const [day, setDay] = useState('');
  const [time, setTime] = useState('12:00');
  const [type, setType] = useState('activity');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !idea) return;
    const defaultType = idea.type === 'stay' ? 'hotel' : idea.type === 'other' ? 'other' : 'activity';
    setType(defaultType);
    setTime('12:00');
    setError('');
    setSaving(false);
    // A date the source itself carried wins ("booked 2026-05-03"), so the idea
    // lands on the day the group already talked about.
    const hinted = idea.extracted_date && days.includes(idea.extracted_date) ? idea.extracted_date : '';
    const today = dayKey(new Date().toISOString());
    const next = days.find((d) => d >= today) || days[days.length - 1] || '';
    setDay(hinted || next);
  }, [open, idea?.id]);

  const dayItems = useMemo(() => itemsOnDay(journeyItems, day), [journeyItems, day]);
  const suggestion = useMemo(() => suggestSlot(dayItems, idea?.location), [dayItems, idea]);

  async function submit() {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      const start = day ? new Date(`${day}T${time || '12:00'}:00`).toISOString() : null;
      const res = await base44.functions.invoke('sendInspirationToItinerary', {
        item_id: idea.id,
        day: day || null,
        start_datetime: start,
        type,
      });
      const data = res.data || res;
      if (!data?.item) throw new Error(data?.error || 'failed');
      onFiled?.(data.item, data.inspiration || { ...idea, status: 'filed', filed_day: day });
      onOpenChange(false);
    } catch (e) {
      const body = e?.response?.data || e?.data || {};
      if (body.error === 'already_filed') {
        toast({ title: t('inspiration.alreadyFiled') });
        onOpenChange(false);
      } else if (body.missing?.length) {
        setError(t('inspiration.missingDetails'));
      } else {
        setError(t('inspiration.sendFailed'));
      }
    } finally {
      setSaving(false);
    }
  }

  if (!idea) return null;

  return (
    <FormSheet open={open} onOpenChange={onOpenChange} title={t('inspiration.sendTitle')}>
      <div className="pb-4 space-y-4">
        <div className="tt-card-flat p-3">
          <p className="font-display text-sm font-bold text-ink-deep leading-snug line-clamp-2">{idea.title}</p>
          {(idea.location?.city || idea.location?.address) && (
            <p className="flex items-center gap-1 text-xs text-ink-deep/55 mt-1">
              <MapPin className="w-3 h-3 shrink-0" />
              <span className="truncate">{idea.location.city || idea.location.address}</span>
            </p>
          )}
          {idea.extracted_cost && (
            <p className="text-[0.68rem] font-semibold text-ink-deep/55 mt-1">{idea.extracted_cost}</p>
          )}
        </div>

        <div>
          <Label>{t('inspiration.day')}</Label>
          <div className="flex gap-1.5 overflow-x-auto tt-no-scrollbar touch-pan-x pb-1 mt-1.5">
            <button
              type="button"
              onClick={() => setDay('')}
              aria-pressed={!day}
              className={`shrink-0 px-3 py-2 rounded-full text-xs font-semibold border ${!day ? 'bg-terra text-cream border-terra' : 'bg-foreground/5 text-ink-deep/70 border-foreground/10'}`}
            >
              {t('inspiration.noDate')}
            </button>
            {days.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDay(d)}
                aria-pressed={day === d}
                className={`shrink-0 px-3 py-2 rounded-full text-xs font-semibold border ${day === d ? 'bg-terra text-cream border-terra' : 'bg-foreground/5 text-ink-deep/70 border-foreground/10'}`}
              >
                {fmt.formatDate(d, { weekday: 'short', month: 'short', day: 'numeric' })}
              </button>
            ))}
          </div>
        </div>

        {day && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{t('inspiration.time')}</Label>
              <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="mt-1.5" />
            </div>
            <div>
              <Label>{t('inspiration.kind')}</Label>
              <div className="flex gap-1.5 flex-wrap mt-1.5">
                {JOURNEY_TYPES.map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setType(k)}
                    aria-pressed={type === k}
                    className={`px-2.5 py-2 rounded-full text-[0.7rem] font-semibold border ${type === k ? 'bg-terra text-cream border-terra' : 'bg-foreground/5 text-ink-deep/70 border-foreground/10'}`}
                  >
                    {t(`journeyTypes.${k}`)}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {day && suggestion.nearest && (
          <div className="tt-card-flat p-3 flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-terra-deep shrink-0" />
            <p className="text-xs text-ink-deep/70 min-w-0 flex-1">
              {t('inspiration.suggested', { title: suggestion.nearest.title, distance: `${suggestion.nearest.km} km` })}
            </p>
            {suggestion.suggestedTime && (
              <Button variant="outline" size="sm" className="shrink-0" onClick={() => setTime(suggestion.suggestedTime)}>
                {suggestion.suggestedTime}
              </Button>
            )}
          </div>
        )}

        {error && <p className="text-sm text-destructive">{error}</p>}

        <Button className="w-full" onClick={submit} disabled={saving}>
          {saving ? <><Loader2 className="animate-spin" /> {t('inspiration.sending')}</> : t('inspiration.sendAction')}
        </Button>
      </div>
    </FormSheet>
  );
}