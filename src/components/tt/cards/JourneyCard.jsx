import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Paperclip, ChevronRight, Clock, CalendarDays, LogIn, LogOut } from 'lucide-react';
import { Image } from '@/components/ui/image';
import MemberAvatar from '@/components/tt/MemberAvatar';
import {
  formatTimeOnly, formatTimeWithCountry, formatTimeAbbrAlpha3, formatDateTz,
  formatDuration, isAllDayItem, journeyMeta, tzLabel,
} from '@/lib/formatPlaceTime';
import { useItemStartTz, useItemStartCountry, useItemEndTz, useItemEndCountry } from '@/lib/useItemPlace';
import { usePlacePhoto } from '@/lib/usePlacePhoto';
import { alpha2ToAlpha3 } from '@/lib/isoCountries';
import { useI18n } from '@/lib/i18n';
import { useFlightLive } from '@/lib/useFlightLive';
import { chipKey, fieldConfidence, freshness } from '@/lib/flightTracking';
import { flightStatusKey, FLIGHT_STATUS_TONE } from '@/lib/flightStatusLabel';

const isImg = (u) => /\.(jpe?g|png|webp|gif|avif)(\?|$)/i.test(u || '');

// Timeline journey segment row. The left rail column (icon medallion + primary
// time) is kept separate from the card and aligns to the vertical rail. Both
// the medallion and the time block carry a fully opaque page-surface background
// so the rail line never shows through them — clean segments between nodes.
//
// The card body starts with the metadata line (no item-type label — the rail
// icon conveys the type), then the title, then timing, then the actual
// participants of this item (attendee_user_ids, or the creator as a fallback,
// never all gathering members).
//
// Stays (hotel) render twice on the timeline via the `leg` prop: a check-in
// entry at the start and a check-out entry at the end — one underlying record.
//
// Card height is content-driven with a min-h floor (131.5px by default, and
// `minHeightClass` lets the desktop Journey timeline raise that floor to the
// same 10.5rem its companion row uses, so the card keeps ONE height whether the
// route map is open or closed): identical
// content box whether Images is ON or OFF (same border + padding), and a
// reserved min-height participant slot pushed to the bottom via mt-auto so
// the height never depends on whether avatars are present. On narrow screens
// where the timing row wraps, the card grows instead of clipping.
export default function JourneyCard({ item, leg, typeColor, icon: Icon, participants, showImages, to, navState, routeNumber, onSelect, embedded, minHeightClass = 'min-h-[131.5px]' }) {
  const navigate = useNavigate();
  const { t } = useI18n();
  // `embedded` drops the card's own surface (border + fill) and the rail's
  // page-canvas backgrounds so the card reads as part of a larger module that
  // already owns the white surface (Home's NEXT module).
  const railBg = embedded ? 'bg-card' : 'bg-background';
  const isFlight = item.type === 'flight';
  const startTz = useItemStartTz(item, isFlight);
  const endTz = useItemEndTz(item, isFlight);
  const startCc = useItemStartCountry(item, isFlight);
  const endCc = useItemEndCountry(item, isFlight);
  const placePhoto = usePlacePhoto(item, isFlight);
  // Only a flight inside its tracking window fetches anything (see the hook).
  const flightLive = useFlightLive(item);
  // Only a PUBLIC image can be a cover: a private attachment (an imported email)
  // has no usable URL until it is signed, so it never becomes an <img> source.
  const imageAtt = (item.attachments || []).find((u) => /^https?:\/\//i.test(u || '') && isImg(u));
  const cover = showImages ? (imageAtt || placePhoto) : null;
  const onCover = !!cover;

  const isStayLeg = leg === 'check-in' || leg === 'check-out';
  // The primary instant for this card: the check-out leg shows the end time;
  // everything else shows the start time.
  const primaryIso = leg === 'check-out' ? item.end_datetime : item.start_datetime;
  const primaryTz = leg === 'check-out' ? endTz : startTz;

  const allDay = !isStayLeg && isAllDayItem(item, startTz);
  const startTime = allDay ? '' : formatTimeOnly(item.start_datetime, startTz);
  const endTime = (allDay || !item.end_datetime) ? '' : formatTimeOnly(item.end_datetime, endTz);
  // Line 3 renders "10:00 AM EDT-USA → 4:00 PM EDT-CAN" for every type: the
  // DST-aware abbreviation plus the ISO alpha-3 country, all from stored data.
  const startCc3 = isFlight ? (item.from_place?.country_alpha3 || alpha2ToAlpha3(item.from_place?.country) || '') : startCc;
  const endCc3 = isFlight ? (item.to_place?.country_alpha3 || alpha2ToAlpha3(item.to_place?.country) || '') : endCc;
  const startFull = allDay ? '' : (isFlight ? formatTimeAbbrAlpha3(item.start_datetime, startTz, startCc3) : formatTimeWithCountry(item.start_datetime, startTz, startCc));
  const endFull = (allDay || !item.end_datetime) ? '' : (isFlight ? formatTimeAbbrAlpha3(item.end_datetime, endTz, endCc3) : formatTimeWithCountry(item.end_datetime, endTz, endCc));
  const duration = (!allDay && !isStayLeg && item.start_datetime && item.end_datetime) ? formatDuration(item.start_datetime, item.end_datetime) : '';
  const meta = journeyMeta(item);
  // Flight-only content for the four card rows (geometry unchanged):
  //  row1 meta  = number · airline · '8h 30m duration' (duration kept here, not
  //              duplicated in the timing row);
  //  row2 title = 'Origin City (IATA) → Destination City (IATA)' using the real
  //              city from the STORED place (resolved at entry time / batch
  //              backfill), never a render-time API call. Falls back to the
  //              airport name then the free-text location, then the item title.
  const flightDur = (isFlight && !allDay && !isStayLeg && item.start_datetime && item.end_datetime) ? formatDuration(item.start_datetime, item.end_datetime) : '';
  const metaLine = isFlight ? [meta, flightDur && `${flightDur} duration`].filter(Boolean).join(' · ') : meta;
  const fromCity = item.from_place?.city || item.from_place?.name || item.location_from || '';
  const toCity = item.to_place?.city || item.to_place?.name || item.location_to || '';
  const fromIata = item.from_place?.iata || '';
  const toIata = item.to_place?.iata || '';
  const fromLabel = fromCity ? (fromIata ? `${fromCity} (${fromIata})` : fromCity) : (fromIata ? `(${fromIata})` : '');
  const toLabel = toCity ? (toIata ? `${toCity} (${toIata})` : toCity) : (toIata ? `(${toIata})` : '');
  const flightRoute = (fromLabel || toLabel) ? { from: fromLabel, to: toLabel } : null;

  // Live flight line: present only while the segment is inside its tracking
  // window and the feed answered, so every other card renders as before.
  const liveFlight = flightLive.data?.found ? flightLive.data : null;
  const liveStatusKey = liveFlight ? flightStatusKey(liveFlight.status) : '';
  const liveChip = chipKey(liveStatusKey);
  const liveDep = liveFlight?.departure || {};
  const liveGate = String(liveDep.gate || '').trim();
  const liveTerminal = String(liveDep.terminal || '').trim();
  const liveUpdatedMs = liveFlight?.lastUpdatedUtc
    ? Date.parse(String(liveFlight.lastUpdatedUtc).replace(' ', 'T')) : NaN;
  const liveConf = fieldConfidence({
    hasValue: !!(liveGate || liveTerminal), live: liveFlight?.live !== false, updatedMs: liveUpdatedMs,
  });
  const liveAge = freshness({ updatedMs: liveUpdatedMs });

  // Rail time block uses the primary instant's wall clock + abbreviation.
  const railTime = leg === 'check-out' ? endTime : startTime;
  const primaryCc = leg === 'check-out' ? endCc : startCc;
  const railAbbr = primaryIso ? tzLabel(primaryIso, primaryTz, primaryCc) : '';

  // Only a card that leads somewhere is presented as clickable; an inbox card
  // with no destination must not advertise a chevron and a pointer cursor.
  // `onSelect` (desktop Journey two-column layout) takes over the click: the
  // card feeds the contextual panel instead of navigating to the detail page,
  // which the panel itself links to.
  const interactive = !!to || !!onSelect;
  const open = () => {
    if (onSelect) { onSelect(); return; }
    if (to) navigate(to, navState ? { state: navState } : undefined);
  };

  const mainText = onCover ? 'text-white' : 'text-ink-deep';
  const subText = onCover ? 'text-white/85' : 'text-ink-deep/55';
  const metaText = onCover ? 'text-white/80' : 'text-ink-deep/50';
  const legBadgeBase = onCover ? 'bg-white/20 text-white' : 'bg-terra/12 text-terra-deep';
  const arrowColor = onCover ? 'text-white/50' : 'text-ink-deep/40';

  const hasAttachments = (item.attachments || []).length > 0;

  return (
    <div
      className={`flex gap-2 items-stretch ${interactive ? 'cursor-pointer' : ''} rounded-2xl ${minHeightClass} focus:outline-none focus-visible:ring-2 focus-visible:ring-terra/40`}
      role={interactive ? 'link' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onClick={interactive ? open : undefined}
      onKeyDown={interactive ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } } : undefined}
    >
      {/* Left rail column: icon medallion + primary time. Opaque page-surface
          backgrounds so the rail line never shows through them. */}
      <div className="w-12 shrink-0 flex flex-col items-center pt-2.5">
        <div
          className={`w-10 h-10 rounded-full flex items-center justify-center relative z-10 ring-2 ${embedded ? 'ring-card' : 'ring-background'}`}
          style={{ backgroundColor: `var(--tt-item-icon, ${typeColor})` }}
        >
          <Icon className="w-5 h-5 text-white" strokeWidth={2} />
        </div>
        {allDay ? (
          <div className={`mt-1.5 text-center leading-tight ${railBg} px-1.5 rounded relative z-10`}>
            <p className="text-[0.625rem] font-bold text-foreground/70 whitespace-nowrap">{t('journeyCard.allDay')}</p>
          </div>
        ) : railTime ? (
          <div className={`mt-1.5 text-center leading-tight ${railBg} px-1.5 rounded relative z-10`}>
            <p className="text-xs font-bold text-foreground whitespace-nowrap">{railTime}</p>
            {railAbbr && <p className="text-[0.625rem] text-foreground/45 mt-0.5 whitespace-nowrap">{railAbbr}</p>}
          </div>
        ) : null}
        {routeNumber != null && (
          <span className={`mt-1.5 inline-flex items-center justify-center w-5 h-5 rounded-full border border-terra/35 ${railBg} text-terra-deep text-[0.625rem] font-bold relative z-10`}>
            {routeNumber}
          </span>
        )}
      </div>

      {/* Card — identical content box whether Images is ON or OFF (same border,
          same padding, same reserved participant slot) so toggling is a skin
          change, not a relayout. */}
      {/* Hairline surface, no drop shadow: the border + spacing separate the
          cards from the canvas (lighter, editorial timeline). Photo cards carry
          their own scrim, so they need no border either. */}
      <div className={`flex-1 min-w-0 rounded-2xl overflow-hidden relative border ${(onCover || embedded) ? 'border-transparent' : 'border-ink-charcoal/15 bg-card'}`}>
        {onCover && (
          <>
            <Image src={cover} alt="" className="absolute inset-0 w-full h-full" fittingType="fill" />
            <div className="absolute inset-0 bg-gradient-to-br from-ink-scrim/90 via-ink-scrim/60 to-ink-scrim/35" />
          </>
        )}
        <div className="relative p-3 flex flex-col h-full">
          {interactive && (
            <ChevronRight className="absolute top-3 right-3 w-4 h-4 shrink-0" style={{ color: onCover ? 'rgba(255,255,255,0.75)' : undefined }} />
          )}

          {/* Metadata line — the first line of the card (no item-type label) */}
          {metaLine && <p className={`text-[0.6875rem] truncate pr-5 ${metaText}`}>{metaLine}</p>}

          <h3 className={`font-display text-[0.95rem] font-bold leading-tight mt-0.5 pr-5 ${isFlight ? '' : 'line-clamp-2'} ${mainText}`}>{isFlight ? (flightRoute ? <span className="block">{flightRoute.from}<span className={`px-3 ${arrowColor}`}>→</span>{flightRoute.to}</span> : <span className="block">{item.title}</span>) : item.title}</h3>

          {/* Timing: stay legs show a Check-in/Check-out pill + the single
              primary time; other items show start → end · duration. */}
          <div className={`flex items-center gap-1.5 mt-1 text-xs flex-wrap ${subText}`}>
            {isStayLeg ? (
              <>
                <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[0.625rem] font-semibold ${legBadgeBase}`}>
                  {leg === 'check-in' ? <LogIn className="w-3 h-3" /> : <LogOut className="w-3 h-3" />}
                  {leg === 'check-in' ? t('journeyCard.checkIn') : t('journeyCard.checkOut')}
                </span>
                {(leg === 'check-out' ? endFull : startFull) && <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" />{leg === 'check-out' ? endFull : startFull}</span>}
              </>
            ) : allDay ? (
              <span className="inline-flex items-center gap-1">
                <CalendarDays className="w-3 h-3" />
                {formatDateTz(item.start_datetime, startTz) ? `${formatDateTz(item.start_datetime, startTz)} · ${t('journeyCard.allDay')}` : t('journeyCard.allDay')}
              </span>
            ) : (
              <>
                {startFull && <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" />{startFull}</span>}
                {endFull && <><span className="opacity-50">→</span><span>{endFull}</span></>}
                {duration && !isFlight && (
                  <span className={`inline-flex items-center px-1.5 py-0.5 rounded-full text-[0.625rem] font-semibold border ${onCover ? 'border-transparent bg-white/20 text-white' : 'border-ink-charcoal/10 bg-cream-pale text-ink-deep/60'}`}>
                    {duration}
                  </span>
                )}
              </>
            )}
          </div>

          {/* Live tracking line for an in-window flight: status chip, terminal and
              gate with their own trust wording, and how old the feed answer is. */}
          {liveChip && (
            <div className={`flex items-center gap-1.5 mt-1 flex-wrap text-[0.625rem] ${metaText}`}>
              <span className={`inline-flex items-center px-1.5 py-0.5 rounded-full border font-semibold ${onCover ? 'bg-white/20 text-white border-transparent' : (FLIGHT_STATUS_TONE[liveStatusKey] || FLIGHT_STATUS_TONE.scheduled)}`}>
                {t(`flightStatus.chip.${liveChip}`)}
              </span>
              {(liveTerminal || liveGate) && (
                <span className="truncate">
                  {[
                    liveTerminal && t('flightStatus.terminal', { terminal: liveTerminal }),
                    liveGate && t('flightStatus.gate', { gate: liveGate }),
                  ].filter(Boolean).join(' · ')}
                  {liveConf !== 'none' && <span className="opacity-70"> · {t(`flightStatus.confidence.${liveConf}`)}</span>}
                </span>
              )}
              {liveAge.minutes !== null && (
                <span className="opacity-70">
                  {t('flightStatus.updated', { time: t('flightStatus.mAgo', { count: liveAge.minutes }) })}
                </span>
              )}
            </div>
          )}

          {/* Reserved participant slot (fixed min-height) so card height never
              depends on whether avatars are present. Shows only the actual
              participants of this item; "No one joined yet" honest fallback. */}
          <div className="flex items-center gap-2 mt-auto min-h-[2.5rem]">
            {participants?.length > 0 ? (
              <div className="flex items-center min-w-0">
                {participants.slice(0, 4).map((m, i) => (
                  <div key={m.id} className={`rounded-full ring-2 ${onCover ? 'ring-white/90' : 'ring-card'}`} style={{ marginLeft: i === 0 ? 0 : '-0.5rem' }}>
                    <MemberAvatar member={m} size="xs" />
                  </div>
                ))}
                {participants.length > 4 && <span className={`text-[0.625rem] ml-1.5 ${subText}`}>+{participants.length - 4}</span>}
              </div>
            ) : (
              <span className={`text-xs italic ${subText}`}>{t('journeyCard.noOneJoined')}</span>
            )}
            {hasAttachments && (
              <span className={`inline-flex items-center gap-1 text-[0.625rem] px-1.5 py-0.5 rounded-full ml-auto border ${onCover ? 'border-transparent bg-white/15 text-white' : 'border-ink-charcoal/10 bg-cream-pale text-ink-deep/50'}`}>
                <Paperclip className="w-3 h-3" />{item.attachments.length}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}