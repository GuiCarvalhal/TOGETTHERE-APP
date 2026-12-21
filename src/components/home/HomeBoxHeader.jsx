import React from 'react';

// ONE header for every Home box: same icon size, same type scale, same row
// structure (icon · title · optional trailing meta). The boxes used to carry
// four different title styles, which made the page read as separate widgets;
// this makes them read as one system.
export default function HomeBoxHeader({ icon: Icon, title, children }) {
  return (
    <div className="flex items-center gap-2 min-w-0">
      {Icon ? <Icon className="w-4 h-4 text-terra-coral shrink-0" /> : null}
      <h3 className="font-display text-lg font-bold text-ink-deep min-w-0 truncate flex-1">{title}</h3>
      {children ? (
        <div className="ml-auto shrink-0 flex items-center gap-1.5">{children}</div>
      ) : null}
    </div>
  );
}