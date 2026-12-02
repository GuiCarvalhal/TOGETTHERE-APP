import React, { useEffect, useState } from 'react';
import { AlertTriangle, Download, ExternalLink, FileText, Loader2, RefreshCw } from 'lucide-react';
import FormSheet from '@/components/tt/FormSheet';
import { Button } from '@/components/ui/button';
import { Image } from '@/components/ui/image';
import { useI18n } from '@/lib/i18n';
import { attachmentKind, fileNameOf, isPublicUrl, resolveAttachmentUrl } from '@/lib/attachmentUrl';

// Opens an attachment INSIDE the app.
//
// Tapping an attachment used to call window.open() after an await, which mobile
// browsers and the preview frame block without any error — the tap simply did
// nothing. Nothing here relies on a popup: the file is previewed in a sheet and
// the "Open" / "Download" actions are real anchors, which a tap always follows.
export default function AttachmentViewer({ fileRef, open, onOpenChange }) {
  const { t } = useI18n();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ loading: false, url: '', error: '' });
  const [body, setBody] = useState('');
  const name = fileNameOf(fileRef);
  const kind = attachmentKind(fileRef);
  // A plain-text attachment (an imported email archive is .eml) can be read right
  // in the sheet instead of being downloaded to a device that may not open it.
  const readable = /\.(eml|txt|ics)$/i.test(name);

  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    setBody('');
    setState({ loading: true, url: '', error: '' });
    resolveAttachmentUrl(fileRef)
      .then((url) => {
        if (!alive) return;
        setState({ loading: false, url, error: '' });
        if (readable) {
          fetch(url)
            .then((r) => (r.ok ? r.text() : ''))
            .then((text) => { if (alive) setBody(String(text || '').slice(0, 20000)); })
            .catch(() => {});
        }
      })
      .catch((error) => { if (alive) setState({ loading: false, url: '', error: error?.code || 'failed' }); });
    return () => { alive = false; };
  }, [open, fileRef, attempt, readable]);

  const errorMessage = t(`common.attachments.${state.error || 'failed'}`);

  return (
    <FormSheet open={open} onOpenChange={onOpenChange} title={t('common.attachments.title')}>
      <div className="space-y-3 pb-2 min-w-0">
        <p className="text-sm font-semibold text-ink-deep break-all">{name || t('common.attachments.title')}</p>

        {state.loading && (
          <div className="flex items-center gap-2 text-sm text-ink-deep/60">
            <Loader2 className="w-4 h-4 animate-spin" />
            {t('common.attachments.loading')}
          </div>
        )}

        {!!state.error && (
          <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 space-y-2">
            <p className="text-sm text-destructive flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{errorMessage}</span>
            </p>
            <Button variant="outline" size="sm" onClick={() => setAttempt((n) => n + 1)}>
              <RefreshCw /> {t('common.tryAgain')}
            </Button>
          </div>
        )}

        {!!state.url && kind === 'image' && (
          <img
            src={state.url}
            alt={name}
            onError={() => setState({ loading: false, url: '', error: 'missing' })}
            className="w-full max-h-[55vh] object-contain rounded-xl border border-ink-charcoal/15 bg-cream-pale"
          />
        )}

        {!!state.url && kind === 'pdf' && (
          <iframe
            src={state.url}
            title={name}
            className="w-full h-[55vh] rounded-xl border border-ink-charcoal/15 bg-cream-pale"
          />
        )}

        {!!state.url && kind === 'other' && (
          <div className="flex items-start gap-2.5 rounded-xl border border-ink-charcoal/15 bg-cream-pale p-3">
            <FileText className="w-5 h-5 text-ink-deep/50 shrink-0 mt-0.5" />
            <p className="text-sm text-ink-deep/70">{t('common.attachments.noPreview')}</p>
          </div>
        )}

        {!!state.url && readable && !!body && (
          <pre className="max-h-[45vh] overflow-y-auto overflow-x-hidden whitespace-pre-wrap break-words rounded-xl border border-ink-charcoal/15 bg-cream-pale p-3 text-xs leading-relaxed text-ink-deep/80">
            {body}
          </pre>
        )}

        {!!state.url && (
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm">
              <a href={state.url} target="_blank" rel="noreferrer">
                <ExternalLink /> {t('common.attachments.openFile')}
              </a>
            </Button>
            <Button asChild variant="outline" size="sm">
              <a href={state.url} download={name}>
                <Download /> {t('common.attachments.download')}
              </a>
            </Button>
          </div>
        )}
      </div>
    </FormSheet>
  );
}

// An image attachment tile: public images render straight away, private ones are
// previewed through the viewer (their URL needs signing, so it cannot sit in an
// <img> or an href).
export function AttachmentImage({ fileRef, alt, className = '' }) {
  const [open, setOpen] = useState(false);
  const direct = isPublicUrl(fileRef) ? fileRef : '';
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className} aria-label={alt}>
        {direct ? (
          <Image src={direct} alt={alt} className="w-full h-full object-cover" fittingType="fill" />
        ) : (
          <span className="w-full h-full flex items-center justify-center bg-cream-pale text-ink-deep/40">
            <FileText className="w-5 h-5" />
          </span>
        )}
      </button>
      <AttachmentViewer fileRef={fileRef} open={open} onOpenChange={setOpen} />
    </>
  );
}