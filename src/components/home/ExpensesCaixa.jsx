import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Wallet } from 'lucide-react';
import MemberAvatar from '@/components/tt/MemberAvatar';
import { Skeleton } from '@/components/tt/Skeleton';
import HomeBoxHeader from '@/components/home/HomeBoxHeader';
import { useI18n } from '@/lib/i18n';

const MAX_PEOPLE = 3;

// Home box: what you still owe and are still owed, across every trip, grouped
// by PERSON instead of by gathering — one line per person with the net of every
// shared cost between you. Trips whose payments were finalized no longer count,
// so the summary only carries money that is actually still open. Loads on its
// own; a failed load shows the empty state rather than an error.
export default function ExpensesCaixa() {
  const { t, fmt } = useI18n();
  const [data, setData] = useState(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await base44.functions.invoke('getConsolidatedBalances', {});
        if (active) setData(res.data || res);
      } catch {
        if (active) setData({ people: [], currency: 'USD' });
      }
    })();
    return () => { active = false; };
  }, []);

  const people = data?.people || [];
  const currency = data?.currency || 'USD';

  return (
    <div className="tt-card p-4 sm:p-5 space-y-3.5">
      <HomeBoxHeader icon={Wallet} title={t('home.boxExpenses')} />

      {data === null ? (
        <div className="space-y-2">
          <Skeleton className="h-10 w-2/3" tone="cream" />
          <Skeleton className="h-9 w-full" tone="cream" />
          <Skeleton className="h-9 w-full" tone="cream" />
        </div>
      ) : people.length === 0 ? (
        <p className="text-sm text-ink-deep/65">{t('home.expensesBoxEmpty')}</p>
      ) : (
        <>
          <div className="flex items-start gap-6">
            <div className="min-w-0">
              <p className="tt-label text-ink-deep/40">{t('home.expensesBoxOwedToMe')}</p>
              <p className="font-display text-xl font-bold text-terra-deep truncate">
                {fmt.formatCurrency(data.total_owed_to_me || 0, currency)}
              </p>
            </div>
            <div className="min-w-0">
              <p className="tt-label text-ink-deep/40">{t('home.expensesBoxIOwe')}</p>
              <p className="font-display text-xl font-bold text-ink-deep truncate">
                {fmt.formatCurrency(data.total_i_owe || 0, currency)}
              </p>
            </div>
          </div>

          <ul className="space-y-2">
            {people.slice(0, MAX_PEOPLE).map((person) => (
              <li key={person.key || person.user_id || person.name} className="flex items-center gap-2.5 min-w-0">
                <MemberAvatar member={{ full_name: person.name, photo: person.photo }} size="xs" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink-deep truncate">
                    {person.name || t('memberRow.unnamedMember')}
                  </p>
                  <p className="text-[0.6875rem] text-ink-deep/45 truncate">
                    {person.net > 0 ? t('home.expensesBoxOwesYou') : t('home.expensesBoxYouOwe')}
                    {person.gatherings?.length ? ` · ${person.gatherings.join(', ')}` : ''}
                  </p>
                </div>
                <span className={`text-sm font-bold shrink-0 ${person.net > 0 ? 'text-terra-deep' : 'text-ink-deep/70'}`}>
                  {fmt.formatCurrency(Math.abs(person.net), currency)}
                </span>
              </li>
            ))}
          </ul>

          {people.length > MAX_PEOPLE && (
            <p className="text-[0.6875rem] text-ink-deep/45">
              {t('home.expensesBoxMore', { count: people.length - MAX_PEOPLE })}
            </p>
          )}
        </>
      )}

      {data?.settled_count > 0 && (
        <p className="text-[0.6875rem] text-ink-deep/40">
          {t('home.expensesBoxSettled', { count: data.settled_count })}
        </p>
      )}
      {data?.approximate && (
        <p className="text-[0.6875rem] text-ink-deep/40">{t('home.expensesBoxApprox')}</p>
      )}
    </div>
  );
}