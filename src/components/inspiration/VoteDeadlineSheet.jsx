import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/components/ui/use-toast';
import FormSheet from '@/components/tt/FormSheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { CalendarClock, Check, Trash2 } from 'lucide-react';

// Date -> the "YYYY-MM-DDTHH:mm" shape a datetime-local input expects, in the
// reader's own clock (the same clock the deadline chip is displayed in).
function toInputValue(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// Owner-only control for the group's voting deadline. A vote without a date
// never decides anything, so the deadline is what turns the idea board into a
// decision the group has to come back for.
export default function VoteDeadlineSheet({ open, onOpenChange, gatheringId, deadline, onSaved }) {
  const { t } = useI18n();
  const { toast } = useToast();
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (open) setValue(toInputValue(deadline)); }, [open, deadline]);

  async function save(next) {
    setBusy(true);
    try {
      await base44.functions.invoke('updateGathering', {
        gathering_id: gatheringId,
        fields: { vote_deadline: next },
      });
      toast({ title: next ? t('voteDeadline.saved') : t('voteDeadline.removed') });
      onSaved?.();
      onOpenChange(false);
    } catch (e) {
      toast({ variant: 'destructive', title: t('common.error'), description: e?.message });
    } finally {
      setBusy(false);
    }
  }

  const submit = () => {
    const d = value ? new Date(value) : null;
    if (d && !isNaN(d.getTime())) save(d.toISOString());
  };

  return (
    <FormSheet open={open} onOpenChange={onOpenChange} title={t('voteDeadline.sheetTitle')} maxWidth="max-w-md">
      <div className="space-y-4">
        <div className="space-y-2">
          <Label className="text-ink-deep flex items-center gap-1.5">
            <CalendarClock className="w-3.5 h-3.5" /> {t('voteDeadline.field')}
          </Label>
          <Input
            type="datetime-local"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="bg-cream-pale border-ink-charcoal/20 text-ink-deep"
          />
          <p className="text-xs text-ink-deep/50">{t('voteDeadline.hint')}</p>
        </div>
        <div className="flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => save(null)}
            disabled={busy || !deadline}
          >
            <Trash2 /> {t('voteDeadline.clear')}
          </Button>
          <Button type="button" onClick={submit} disabled={busy || !value}>
            <Check /> {t('voteDeadline.save')}
          </Button>
        </div>
      </div>
    </FormSheet>
  );
}