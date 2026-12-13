import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Home, Sparkles, Route, Receipt, Users } from 'lucide-react';
import { canSeeExpenses, canSeeAgent } from '@/lib/gatheringHelpers';
import { useI18n } from '@/lib/i18n';

// Floating translucent dock — primary navigation for gathering pages.
// Centered above the safe-area bottom inset; rounded pill, backdrop blur,
// subtle border/shadow. Active tab gets a terracotta-tinted pill highlight.
const TAB_DEFS = [
  { key: 'home', tk: 'tabs.home', icon: Home, to: '/', show: () => true },
  { key: 'agent', tk: 'tabs.agent', icon: Sparkles, path: 'agent', show: canSeeAgent },
  { key: 'journey', tk: 'tabs.journey', icon: Route, path: 'journey', show: () => true },
  { key: 'expenses', tk: 'tabs.expenses', icon: Receipt, path: 'expenses', show: canSeeExpenses },
  { key: 'members', tk: 'tabs.members', icon: Users, path: 'members', show: () => true },
];

export default function BottomTabBar({ gatheringId, role }) {
  const { t } = useI18n();
  const location = useLocation();
  const TABS = TAB_DEFS.map((tab) => ({ ...tab, label: t(tab.tk) }));
  const tabs = TABS.filter((t) => t.show(role));
  // Active section = the 3rd path segment of /gathering/:id/:section (and
  // /gathering/:id/journey/:itemId), so the Journey tab stays highlighted on
  // a segment's detail route without false-matching ids that contain the word.
  const section = location.pathname.split('/').filter(Boolean)[2];
  // The calendar is the Journey's other view, so the Journey tab stays lit there.
  const isActive = (path) => section === path || (path === 'journey' && section === 'agenda');

  return (
    <nav
      aria-label={t('tabs.sections')}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-ink-charcoal/15 bg-background/95 backdrop-blur-xl tt-safe-bottom"
    >
      {/* Docked dock: edge to edge, one flat surface with a single hairline on
          top. No floating pill, no shadow — the bar reads as the bottom of the
          page instead of a layer over it, so nothing competes behind the labels.
          The active tab is a short terracotta rule plus the filled icon. */}
      <div className="mx-auto flex max-w-2xl items-stretch px-1">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = isActive(t.path);
          return (
            <Link
              key={t.key}
              to={t.to || `/gathering/${gatheringId}/${t.path}`}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-1 flex-col items-center justify-center gap-1 min-h-[52px] min-w-[44px] pt-1.5 pb-1 transition-colors ${active ? 'text-terra' : 'text-foreground/60 hover:text-foreground'}`}
            >
              {active && <span className="absolute top-0 h-[2.5px] w-7 rounded-full bg-terra" />}
              <Icon className="w-[22px] h-[22px]" strokeWidth={active ? 2.3 : 1.9} />
              <span className="text-[0.625rem] font-semibold tracking-tight whitespace-nowrap">{t.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}