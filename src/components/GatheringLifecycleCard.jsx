import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Archive, ArchiveRestore, Loader2, FileDown, Mail, MessageCircle, ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useGathering } from '@/lib/gatheringContext';
import { useI18n } from '@/lib/i18n';

// Closing a trip is the owner's archive ritual: the gathering moves out of the
// Upcoming / Past lists on Home into the Archived list, and everyone who was on
// it receives their own closing summary (their route and their money first, the
// group's recap below) together with the group PDF.
export default function GatheringLifecycleCard({ canManage }) {
  const { t, fmt } = useI18n();
  const { gathering, refresh } = useGathering();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  if (!gathering) return null;
  const closed = Boolean(gathering.closed_at);
  const pdfUrl = gathering.closing_summary_pdf_url || '';
  if (!closed && !canManage) return null;

  async function sendSummary() {
    const res = await base44.functions.invoke('sendTripClosingSummary', {
      gathering_id: gathering.id,
      send: true,
    });
    setResult(res.data || null);
  }

  async function toggle() {
    setBusy(true);
    setError('');
    setResult(null);
    try {
      await base44.functions.invoke('updateGathering', {
        gathering_id: gathering.id,
        fields: { closed_at: closed ? null : new Date().toISOString() },
      });
      if (!closed) await sendSummary();
      if (refresh) await refresh(true);
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setBusy(true);
    setError('');
    setResult(null);
    try {
      await sendSummary();
      if (refresh) await refresh(true);
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  const shareHref = pdfUrl
    ? `https://wa.me/?text=${encodeURIComponent(`${gathering.name}\n${pdfUrl}`)}`
    : '';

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
      <p className="text-sm text-ink-deep/60">{t('settings.summaryDesc')}</p>

      {error && <p className="text-xs text-destructive">{error}</p>}
      {result && (
        <p className="text-xs text-terra-deep font-semibold">
          {t('settings.summarySent', { sent: result.sent ?? 0, total: result.recipients ?? 0 })}
          {result.failed?.length ? ` ${t('settings.summaryFailed', { list: result.failed.map((f) => f.email).join(', ') })}` : ''}
        </p>
      )}

      {canManage && (
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={toggle} disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : closed ? <ArchiveRestore /> : <Archive />}
            {closed ? t('settings.reopenTripAction') : t('settings.closeTripAction')}
          </Button>
          {closed && (
            <Button variant="secondary" onClick={resend} disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <Mail />}
              {pdfUrl ? t('settings.summaryResend') : t('settings.summaryAction')}
            </Button>
          )}
        </div>
      )}

      {pdfUrl && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <a href={pdfUrl} target="_blank" rel="noopener noreferrer">
            <Button variant="ghost" size="sm">
              <FileDown /> {t('settings.summaryDownload')}
            </Button>
          </a>
          <a href={shareHref} target="_blank" rel="noopener noreferrer">
            <Button variant="ghost" size="sm">
              <MessageCircle /> {t('settings.summaryShare')}
            </Button>
          </a>
          {gathering.whatsapp_url && (
            <a href={gathering.whatsapp_url} target="_blank" rel="noopener noreferrer">
              <Button variant="ghost" size="sm">
                <ExternalLink /> {t('settings.summaryGroup')}
              </Button>
            </a>
          )}
        </div>
      )}
    </section>
  );
}