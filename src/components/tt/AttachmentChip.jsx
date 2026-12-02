import React, { useState } from 'react';
import { FileText, X } from 'lucide-react';
import AttachmentViewer from '@/components/tt/AttachmentViewer';
import { Image } from '@/components/ui/image';
import { attachmentKind, fileNameOf, isPublicUrl } from '@/lib/attachmentUrl';

// One attachment, rendered as a chip. Tapping it opens the in-app viewer, which
// previews the file and offers real Open / Download links — never a popup, so a
// tap can't be silently swallowed on mobile.
export default function AttachmentChip({ url, onRemove }) {
  const [open, setOpen] = useState(false);
  const name = fileNameOf(url).slice(0, 22);
  const isImage = attachmentKind(url) === 'image';
  const direct = isPublicUrl(url) ? url : '';

  return (
    <div className="inline-flex items-center gap-1.5 pl-1.5 pr-1 py-1.5 rounded-lg bg-cream-pale border border-ink-charcoal/15 text-xs text-ink-deep min-w-0">
      <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-1.5 min-w-0 text-left">
        {isImage ? (
          direct ? (
            <Image src={direct} alt={name} className="w-8 h-8 rounded-md object-cover border border-ink-charcoal/10 shrink-0" />
          ) : (
            <span className="w-8 h-8 rounded-md bg-cream-warm border border-ink-charcoal/10 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4 text-ink-deep/50" />
            </span>
          )
        ) : (
          <span className="w-8 h-8 rounded-md bg-cream-warm border border-ink-charcoal/10 flex items-center justify-center shrink-0">
            <FileText className="w-4 h-4 text-ink-deep/50" />
          </span>
        )}
        <span className="max-w-[110px] truncate">{name}</span>
      </button>
      {onRemove && (
        <button type="button" onClick={onRemove} className="w-7 h-7 rounded-full flex items-center justify-center text-ink-deep/40 hover:text-terra-deep hover:bg-cream shrink-0" aria-label="Remove attachment">
          <X className="w-3.5 h-3.5" />
        </button>
      )}
      <AttachmentViewer fileRef={url} open={open} onOpenChange={setOpen} />
    </div>
  );
}