import React from 'react';
import { ArrowLeft, Pencil, Route, Trash2, Loader2 } from 'lucide-react';
import StickyBar from '@/components/tt/StickyBar';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';

// Journey item detail action strip — reuses StickyBar so it shares the exact
// sticky offset, background and border of the Journey page's filter bar.
// All actions are always visible (no overflow menu, no wrap, no scroll) using
// the canonical button system:
//  - Back: icon-only arrow, primary (terra) filled chip, 40x40, aria-labeled.
//  - Edit: Pencil + "Edit" label, secondary (neutral filled).
//  - Delete: icon-only trash, destructive (solid red) — compact sticky bar
//    exception. Keeps its confirmation dialog (caller's onDelete).
export default function DetailActionBar({ onBack, title, onOpenGathering, openGatheringLabel, canEdit, canDelete, onEdit, onDelete, deleting, actions, backDisabled }) {
  const { t } = useI18n();
  const showActions = actions || canEdit || canDelete;
  return (
    <StickyBar>
      <Button variant="default" size="icon" onClick={onBack} disabled={backDisabled} aria-label={t('detailActionBar.backToPrevious')} className="shrink-0">
        <ArrowLeft />
      </Button>

      {/* Page title, right next to Back: on a full-page form the bar is the
          first element under the app header, so naming the page costs no row. */}
      {title && (
        <h1 className="font-display text-lg sm:text-2xl font-bold text-ink-deep truncate min-w-0">{title}</h1>
      )}

      {/* Straight to the gathering this item belongs to — Back only retraces the
          history, which is not always the gathering's journey. */}
      {onOpenGathering && (
        <Button variant="secondary" size="sm" onClick={onOpenGathering} aria-label={openGatheringLabel || t('detailActionBar.openGathering')} className="shrink-0">
          <Route />
          <span className="hidden sm:inline">{openGatheringLabel || t('detailActionBar.openGathering')}</span>
        </Button>
      )}

      {showActions && (
        <div className="ml-auto flex items-center gap-2 shrink-0">
          {actions || (
            <>
              {canEdit && (
                <Button variant="secondary" size="sm" onClick={onEdit} className="shrink-0">
                  <Pencil /> {t('detailActionBar.edit')}
                </Button>
              )}
              {canDelete && (
                <Button variant="destructive" size="icon" onClick={onDelete} disabled={deleting} aria-label={t('detailActionBar.delete')} className="shrink-0">
                  {deleting ? <Loader2 className="animate-spin" /> : <Trash2 />}
                </Button>
              )}
            </>
          )}
        </div>
      )}
    </StickyBar>
  );
}