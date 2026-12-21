import React from 'react';
import { Image } from '@/components/ui/image';
import { useGathering } from '@/lib/gatheringContext';
import { useExpensesData } from '@/hooks/useExpensesData';
import { useI18n } from '@/lib/i18n';
import { deriveGatheringMeta, gatheringDateStatus } from '@/lib/gatheringDates';
import GatheringMetaLine from '@/components/tt/GatheringMetaLine';
import UnitFace, { unitLabel } from '@/components/expenses/UnitFace';
import Skeleton from '@/components/tt/Skeleton';
import { CalendarDays, MapPin, MessageCircle, Music, Receipt, Users } from 'lucide-react';

// The trip's info page: the same picture for everybody in the gathering, no
// matter the role — what the trip is, who is on it, how much of it is planned
// and paid for, and where the person reading it stands in the expenses. Only
// the Edit action (in the page header) depends on the role.
function Stat({ icon: Icon, value, label }) {
  return (
    <div className="tt-card p-4">
      <Icon className="w-4 h-4 text-terra-deep mb-2" />
      <p className="font-display text-2xl font-bold text-ink-deep leading-none">{value}</p>
      <p className="tt-label text-ink-deep/45 mt-1.5">{label}</p>
    </div>
  );
}

export default function GatheringInfoSummary() {
  const { t, fmt } = useI18n();
  const { gathering, members, journeyItems, currentMember, role } = useGathering();
  const d = useExpensesData();
  if (!gathering) return null;

  const uid = currentMember?.user_id;
  const status = gatheringDateStatus(gathering, journeyItems, uid, role);
  const meta = deriveGatheringMeta(gathering, journeyItems, uid, role, {
    t,
    formatDateTime: fmt.formatDateTime,
    formatDate: fmt.formatDate,
  });

  // Travelers are the people actually going (a viewer is a read-only observer).
  const travelers = (members || []).filter((m) => m.role !== 'viewer').length;

  // Places: the distinct destinations the itinerary actually touches.
  const places = new Set();
  (journeyItems || []).forEach((item) => {
    const name = item.place?.name || item.location_name;
    if (name) places.add(String(name).trim().toLowerCase());
  });
  const destinations = [
    ...(gathering.destination_places || []).map((place) => place?.name).filter(Boolean),
    ...(gathering.destinations || []),
  ];

  const myBalance = currentMember ? d.balanceFor(currentMember.id) : 0;
  const owes = myBalance < -0.01;
  const isOwed = myBalance > 0.01;

  return (
    <div className="space-y-5">
      {/* What the trip is: the cover and the details the owner filled in. */}
      <section className="tt-card overflow-hidden">
        {gathering.cover_image && (
          <div className="aspect-[16/9] w-full">
            <Image src={gathering.cover_image} alt={gathering.name} className="w-full h-full object-cover" fittingType="fill" />
          </div>
        )}
        <div className="p-5 space-y-2">
          <span className="tt-label text-ink-deep/45 block">{status.label}</span>
          <h2 className="font-display text-2xl font-bold text-ink-deep">{gathering.name}</h2>
          <div className="text-sm text-ink-deep/60 min-w-0">
            <GatheringMetaLine meta={meta} />
          </div>
          {destinations.length > 0 && (
            <p className="text-sm text-ink-deep/60 flex items-start gap-1.5">
              <MapPin className="w-4 h-4 mt-0.5 shrink-0 text-terra-deep" />
              <span className="min-w-0">{destinations.join(' · ')}</span>
            </p>
          )}
          {(gathering.whatsapp_url || gathering.music_url) && (
            <div className="flex flex-wrap gap-2 pt-2">
              {gathering.whatsapp_url && (
                <a href={gathering.whatsapp_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-ink-charcoal/20 px-3 py-1.5 text-xs font-semibold text-ink-deep hover:bg-cream-pale transition-colors">
                  <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                </a>
              )}
              {gathering.music_url && (
                <a href={gathering.music_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-ink-charcoal/20 px-3 py-1.5 text-xs font-semibold text-ink-deep hover:bg-cream-pale transition-colors">
                  <Music className="w-3.5 h-3.5" /> {t('newGathering.music')}
                </a>
              )}
            </div>
          )}
        </div>
      </section>

      {/* The numbers behind the trip. A member only ever loads the expenses they
          are involved in, so the count is labeled for what it is. */}
      <section>
        <h3 className="tt-label text-ink-deep/45 mb-2.5">{t('settings.infoAtAGlance')}</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Stat icon={Users} value={travelers} label={t('settings.infoTravelers')} />
          <Stat icon={MapPin} value={places.size} label={t('settings.infoPlaces')} />
          <Stat
            icon={Receipt}
            value={d.loading ? '—' : d.expenses.length}
            label={d.isManager ? t('settings.infoExpenses') : t('settings.infoYourExpenses')}
          />
          <Stat icon={CalendarDays} value={meta.days || '—'} label={t('settings.infoDays')} />
        </div>
      </section>

      {/* Where the person reading this stands: their own balance and with whom. */}
      <section>
        <h3 className="tt-label text-ink-deep/45 mb-2.5">{t('settings.infoYourBalance')}</h3>
        <div className="tt-card p-4 space-y-3">
          {d.loading ? (
            <Skeleton className="h-5 w-44" />
          ) : (
            <>
              <p className="text-sm font-semibold text-ink-deep">
                {owes
                  ? t('settings.infoYouOwe', { amount: fmt.formatCurrency(Math.abs(myBalance), d.baseCurrency) })
                  : isOwed
                    ? t('settings.infoYouAreOwed', { amount: fmt.formatCurrency(myBalance, d.baseCurrency) })
                    : t('settings.infoYouAreEven')}
              </p>
              {d.myDebts.length > 0 && (
                <div className="space-y-2.5 pt-1">
                  {d.myDebts.map((debt) => (
                    <div key={debt.unit.key} className="flex items-center gap-2 sm:gap-3 min-w-0">
                      <UnitFace unit={debt.unit} />
                      <div className="min-w-0">
                        <p className="text-sm text-ink-deep font-medium truncate">{unitLabel(debt.unit)}</p>
                        <p className="text-[0.6875rem] text-ink-deep/50 truncate">
                          {debt.amount > 0 ? t('expenseBalance.debtOwedToMe') : t('expenseBalance.debtIOwe')}
                        </p>
                      </div>
                      <span className="ml-auto font-display text-base font-bold text-terra-deep shrink-0">
                        {fmt.formatCurrency(Math.abs(debt.amount), d.baseCurrency)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {d.myDebts.length === 0 && (
                <p className="text-[0.6875rem] text-ink-deep/45">{t('settings.infoNoDebts')}</p>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}