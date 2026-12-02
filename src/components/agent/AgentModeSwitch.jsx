import React from 'react';

// Agente's two halves, as one pill in the toolbar's left selector slot:
// "Plan" (the group's idea board — import, voting, planning) and "Concierge"
// (the AI brief). Same capsule treatment as the shared SegmentedControl, but
// with visible text labels, which that control renders as icon-only.
export default function AgentModeSwitch({ value, onChange, label, options }) {
  return (
    <div
      className="inline-flex rounded-full bg-foreground/5 p-1 border border-foreground/10 shrink-0"
      role="group"
      aria-label={label}
    >
      {options.map((o) => {
        const active = value === o.key;
        return (
          <button
            key={o.key}
            type="button"
            onClick={() => onChange(o.key)}
            aria-pressed={active}
            className={`px-2.5 py-1.5 rounded-full text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-offset-1 focus-visible:ring-offset-background ${active ? 'bg-terra text-cream' : 'text-foreground/60 hover:text-foreground'}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}