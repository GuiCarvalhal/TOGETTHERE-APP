import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Paperclip } from 'lucide-react';
import AttachmentViewer from '@/components/tt/AttachmentViewer';
import { useI18n } from '@/lib/i18n';

// Attachment action for the desktop extra card, kept in the card's action row
// instead of a footer. One file opens in the in-app viewer; several files open
// the segment's detail page, which lists them all.
export default function JourneyAttachmentButton({ urls = [], detailPath, navState }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const count = urls.length;
  if (!count) return null;

  function openAttachment(e) {
    e.preventDefault();
    if (count > 1) {
      navigate(detailPath, navState ? { state: navState } : undefined);
      return;
    }
    setOpen(true);
  }

  return (
    <>
      <button
        type="button"
        onClick={openAttachment}
        title={t('journeyDetail.attachments')}
        aria-label={t('journeyDetail.attachments')}
        className="inline-flex items-center gap-0.5 h-7 px-2 rounded-full border border-ink-charcoal/15 bg-foreground/5 text-[11px] font-semibold text-ink-deep hover:bg-foreground/10"
      >
        <Paperclip className="w-3 h-3" />
        {count}
      </button>
      <AttachmentViewer fileRef={urls[0]} open={open} onOpenChange={setOpen} />
    </>
  );
}