import React from 'react';

// One number in the admin overview: quiet label, big value, one line of context.
export default function AdminStatCard({ Icon, label, value, hint }) {
  return (
    <div className="tt-card p-4 min-w-0">
      <div className="flex items-center gap-1.5 text-ink-deep/45 min-w-0">
        {Icon ? <Icon className="w-3.5 h-3.5 shrink-0" /> : null}
        <span className="tt-label truncate">{label}</span>
      </div>
      <p className="font-display text-2xl font-bold text-ink-deep mt-2 leading-none">{value}</p>
      {hint ? <p className="text-[0.7rem] text-ink-deep/50 mt-1.5 truncate">{hint}</p> : null}
    </div>
  );
}