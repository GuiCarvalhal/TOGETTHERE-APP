import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Archive, ArchiveRestore, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useGathering } from '@/lib/gatheringContext';
import { useI18n } from '@/lib/i18n';

// Closing a trip is the owner's archive ritual: the gathering moves out of the
// Upcoming / Past lists on Home into the Archived list, keeping every itinerary
// item, expense and member. Reversible at any time.
export default function GatheringLifecycleCard({ canManage }) {
  const { t, fmt } = useI18n();
  const { gathering, refresh } = useGathering();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!gathering) return null;
  const closed = Boolean(gathering.closed_at);
  if (!closed && !canManage) return null;

  async function toggle() {
    setBusy(true);
    setError('');
    try {
      await base44.functions.invoke('updateGathering', {
        gathering_id: gathering.id,
        fields: { closed_at: closed ? null : new Date().toISOString() },
      });
      if (refresh) await refresh(true);
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="tt-card p-6 space-y-3">
      <div className="flex items-center gap-2">
        <Archive className="w-5 h-5 text-terra-deep" />
        <h3 className="font-display text-xl font-bold text-ink-deep">{t('settings.lifecycle')}</h3>
      </div>
      <p className="text-sm text-ink-deep/60">
        {closed
          ? t('settings.lifecycleClosed', { date: fmt.formatDate(gathering.closed_at, { dateStyle: 'medium' }) })
          : t('settings.lifecycleDesc')}
      </p>
      {error && <p className="text-xs text-destructive">{error}</p>}
      {canManage && (
        <Button variant="outline" onClick={toggle} disabled={busy}>
          {busy ? <Loader2 className="animate-spin" /> : closed ? <ArchiveRestore /> : <Archive />}
          {closed ? t('settings.reopenTripAction') : t('settings.closeTripAction')}
        </Button>
      )}
    </section>
  );
}