import React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Loader2 } from 'lucide-react';
import { useI18n } from '@/lib/i18n';

// Confirm before an idea leaves the group inbox. Removing an idea only touches
// the inbox (an idea that already reached the itinerary keeps its segment), so
// the copy says exactly that instead of sounding like a destructive warning.
export default function RemoveIdeaDialog({ idea, open, busy, onOpenChange, onConfirm }) {
  const { t } = useI18n();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="tt-card bg-card text-card-foreground max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-display text-lg font-bold text-ink-deep">
            {t('inspiration.removeTitle')}
          </DialogTitle>
        </DialogHeader>
        <p className="text-sm text-ink-deep/65 mt-1">
          {t('inspiration.removeBody', { title: idea?.title || '' })}
        </p>
        <div className="flex items-center gap-2 mt-4">
          <Button variant="outline" className="flex-1" onClick={() => onOpenChange(false)} disabled={busy}>
            {t('common.cancel')}
          </Button>
          <Button variant="destructive" className="flex-1" onClick={onConfirm} disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : t('common.remove')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}