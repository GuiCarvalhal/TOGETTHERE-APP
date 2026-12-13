import React from 'react';

// The day selector chip, shared by the journey map and the calendar view so the
// two surfaces present the SAME day menu (same colours, same labels, same
// active treatment): a chip IS its day's colour — the dot when idle, the whole
// chip when selected — so chip, trajectory and pins always read as one day.
// `color` is omitted for the "All days" chip, which uses the brand accent.
export default function DayChip({ active, color, onClick, children }) {
  const style = color
    ? (active ? { backgroundColor: color, borderColor: color } : { borderColor: `${color}59`, color })
    : undefined;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      style={style}
      className={`shrink-0 inline-flex items-center gap-1.5 pl-2 pr-2.5 py-1.5 rounded-full text-xs font-semibold min-h-[36px] border transition-colors ${active ? (color ? 'text-cream' : 'bg-terra text-cream border-terra') : (color ? 'bg-card' : 'bg-foreground/5 text-foreground/65 border-transparent hover:text-foreground')}`}
    >
      {color && !active && <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} aria-hidden />}
      {children}
    </button>
  );
}