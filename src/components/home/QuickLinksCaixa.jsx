import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Receipt, Route, Sparkles } from 'lucide-react';
import { useI18n } from '@/lib/i18n';

// Quick links box: the three things people reach for most, one tap from Home.
// No title by design — three buttons and nothing else. Add expense and Add
// journey open the SAME full pages a trip uses (no second form, no overlay),
// with the trip preselected and its dropdown right there on the page. The Agent
// button follows the calendar: "Today's Agent" while a trip is happening,
// "Next Agent" (the whole next trip) when nothing is on right now.
export default function QuickLinksCaixa({ agentTripId, agentOngoing, defaultTripId }) {
  const { t } = useI18n();
  const navigate = useNavigate();

  const buttons = [
    {
      key: 'expense',
      icon: Receipt,
      label: t('home.quickAddExpense'),
      to: defaultTripId ? `/gathering/${defaultTripId}/expenses/new` : '',
    },
    {
      key: 'journey',
      icon: Route,
      label: t('home.quickAddJourney'),
      to: defaultTripId ? `/gathering/${defaultTripId}/journey/new` : '',
    },
    {
      key: 'agent',
      icon: Sparkles,
      label: agentOngoing ? t('home.quickAgentToday') : t('home.quickAgentNext'),
      to: agentTripId ? `/gathering/${agentTripId}/agent` : '',
    },
  ];

  return (
    <div className="tt-card p-3 sm:p-4">
      <div className="grid grid-cols-3 gap-2">
        {buttons.map((b) => (
          <button
            key={b.key}
            type="button"
            onClick={() => b.to && navigate(b.to)}
            disabled={!b.to}
            className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-ink-charcoal/15 bg-cream-pale/60 px-2 py-3 text-center transition hover:bg-cream-pale active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-terra/40 disabled:opacity-50"
          >
            <b.icon className="w-5 h-5 text-terra-coral shrink-0" />
            <span className="text-[0.6875rem] font-semibold text-ink-deep leading-tight">{b.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}