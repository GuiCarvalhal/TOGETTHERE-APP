import React from 'react';
import { useIsMobile } from '@/hooks/useIsMobile';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  Drawer, DrawerContent, DrawerHeader, DrawerTitle,
} from '@/components/ui/drawer';

// `inline` renders only the form body, with no sheet of its own — for a form
// that lives INSIDE another sheet (Home's quick links put their trip picker and
// the form in the same sheet instead of stacking two).
export default function FormSheet({ open, onOpenChange, title, children, maxWidth = 'max-w-lg', inline = false }) {
  const isMobile = useIsMobile();

  if (inline) return <div className="space-y-4">{children}</div>;

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent className="tt-card bg-card text-card-foreground rounded-t-[1.5rem] max-h-[92vh] flex flex-col">
          <DrawerHeader className="px-5 sm:px-6 pt-4 pb-2 text-left">
            <DrawerTitle className="font-display text-2xl font-bold text-ink-deep">{title}</DrawerTitle>
          </DrawerHeader>
          {/* flex-1 + min-h-0 makes THIS the sheet's only scroll area, so a long
              body scrolls inside the drawer instead of pushing it off screen. */}
          <div className="flex-1 px-5 sm:px-6 tt-drawer-pb overflow-y-auto overflow-x-hidden min-w-0 min-h-0">{children}</div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={`tt-card bg-card text-card-foreground rounded-[1.5rem] p-0 ${maxWidth} max-h-[90vh] overflow-y-auto`}>
        <DialogHeader className="p-6 pb-2">
          <DialogTitle className="font-display text-2xl font-bold text-ink-deep">{title}</DialogTitle>
        </DialogHeader>
        <div className="px-6 pb-6">{children}</div>
      </DialogContent>
    </Dialog>
  );
}