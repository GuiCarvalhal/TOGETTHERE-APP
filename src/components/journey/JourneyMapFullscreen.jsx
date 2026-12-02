import React, { useEffect } from 'react';
import JourneyDayMap from '@/components/journey/JourneyDayMap';

// The journey map, full screen (phone and portrait tablet). The map IS the
// surface: day menu, legend and the selected day's sheet float over it, and the
// app chrome behind is covered — no page scroll, no map-inside-a-window feel.
// It is still the Journey page's own map (same component, same state model), so
// nothing here navigates anywhere: closing simply reveals the itinerary again.
export default function JourneyMapFullscreen({ open, onClose, ...mapProps }) {
  // Lock the page behind the layer so only the map and its overlays move.
  useEffect(() => {
    if (!open) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-background">
      <JourneyDayMap {...mapProps} floating onClose={onClose} className="h-full w-full" />
    </div>
  );
}