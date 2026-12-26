import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Globe } from 'lucide-react';
import { tzDateKey, tzAbbrAt, formatTimeTz } from '@/lib/formatPlaceTime';
import { deviceTimeZone, zoneCityName, clockLabel, startPlaceCountry } from '@/lib/agendaClock';
import { JOURNEY_TYPES, itemParticipantUserIds } from '@/lib/gatheringHelpers';
import { journeyIcon } from '@/lib/journeyIcons';
import { dayColorAt } from '@/lib/dayMap';
import { FROM_JOURNEY_STATE } from '@/lib/journeyScrollTarget';
import { Image } from '@/components/ui/image';
import DayChip from '@/components/journey/DayChip';
import { useI18n } from '@/lib/i18n';

// The journey as a CALENDAR: one column per day, a shared hour axis, and every
// segment drawn as a block spanning the time it occupies — the Outlook-style
// agenda the timeline cannot express (two things at 10:00 must read as two
// things at 10:00, not as two rows one under the other).
//
// It is a PAGE, not a card: the grid sits directly on the page canvas and the
// page itself scrolls, so the calendar never looks like a widget floating inside
// the journey. The day menu (the MAP's own DayChip menu) pins right under the
// toolbar while the reader scrolls, and the hour axis stays pinned to the left
// while the days scroll sideways.
//
//  · phone / portrait tablet — one day at a time. "All days" is deliberately
//    absent: the timeline is already the all-days list, and a single column
//    gives overlapping items the width they need.
//  · desktop / landscape tablet — "All days" is offered so the whole journey
//    reads side by side.
//
// A block carries only its type (icon + tint), its title, its two clocks and the
// participants. Items with no start time cannot sit on an axis: they are listed
// as chips above the grid instead of being dropped.
//
// THE CLOCK: the axis runs on the VIEWER'S device timezone, because the question
// a calendar answers is "when is this for me". That is stated on the surface
// (the zone chip pinned under the day menu) and every block still shows the
// item's own place time ("09:00 Roma") next to the axis hour, so a reader in
// Brazil sees a 09:00 flight in Rome sitting at 05:00 with neither clock hidden.
// Days are grouped in that same clock, so a red-eye can land on the day before.
const ALL = '__all__';
const HOUR_PX = 56;
const PX_PER_MIN = HOUR_PX / 60;
const GUTTER = 44;
const MIN_DAY_W = 150;
const HEADER_H = 36;
const TYPE_COLOR = Object.fromEntries(JOURNEY_TYPES.map((t) => [t.key, t.color]));

// Minutes from midnight of the item's own wall clock (place timezone).
function minutesInTz(iso, tz) {
  const d = new Date(iso);
  if (!tz) return d.getHours() * 60 + d.getMinutes();
  try {
    const parts = new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz }).formatToParts(d);
    const h = Number(parts.find((p) => p.type === 'hour')?.value || 0) % 24;
    const m = Number(parts.find((p) => p.type === 'minute')?.value || 0);
    return h * 60 + m;
  } catch {
    return d.getHours() * 60 + d.getMinutes();
  }
}

function hourLabel(h) {
  try { return new Date(2000, 0, 1, h).toLocaleTimeString(undefined, { hour: 'numeric' }); } catch { return `${h}:00`; }
}

// Side-by-side lanes for blocks that overlap in time, so two events at the same
// hour share the column instead of covering each other.
function assignLanes(blocks) {
  const byDay = {};
  blocks.forEach((b) => { (byDay[b.day] = byDay[b.day] || []).push(b); });
  Object.values(byDay).forEach((list) => {
    list.sort((a, b) => a.start - b.start || b.end - a.end);
    const laneEnds = [];
    list.forEach((b) => {
      let lane = laneEnds.findIndex((end) => end <= b.start);
      if (lane === -1) { lane = laneEnds.length; laneEnds.push(b.end); } else { laneEnds[lane] = b.end; }
      b.lane = lane;
    });
    list.forEach((b) => { b.laneCount = laneEnds.length; });
  });
  return byDay;
}

function buildModel(items, tzMap, axisTz) {
  const timed = [];
  const untimed = [];
  items.forEach((it) => {
    if (!it.start_datetime) { untimed.push(it); return; }
    // The DAY and the POSITION are both read on the axis clock (the viewer's),
    // so the grid answers "when is this for me". The item's own place clock
    // travels with the block as its second line.
    const day = tzDateKey(it.start_datetime, axisTz);
    const start = minutesInTz(it.start_datetime, axisTz);
    // Height is REAL elapsed time, from the stored instants — never the
    // difference of two wall clocks: a Rome→Dubai flight must not look longer
    // than it is just because the two clocks disagree.
    const startMs = new Date(it.start_datetime).getTime();
    const endMs = it.end_datetime ? new Date(it.end_datetime).getTime() : 0;
    const elapsed = endMs > startMs ? Math.round((endMs - startMs) / 60000) : 0;
    let end = elapsed ? start + elapsed : start + 60;
    // An item running past midnight (a stay, a red-eye) fills its start day.
    const continues = end > 1440;
    end = Math.min(1440, Math.max(end, start + 30));
    timed.push({ item: it, day, start, end, continues, placeTz: tzMap[it.id] || null });
  });

  const keys = [...new Set(timed.map((b) => b.day))].sort();
  const days = keys.map((key, index) => ({ key, index, color: dayColorAt(index) }));
  const byDay = assignLanes(timed);
  if (!timed.length) return { untimed, days, byDay, from: 0, to: 0 };

  const minStart = Math.min(...timed.map((b) => b.start));
  const maxEnd = Math.max(...timed.map((b) => b.end));
  const from = Math.max(0, Math.floor(minStart / 60) * 60);
  let to = Math.min(1440, Math.ceil(maxEnd / 60) * 60);
  if (to - from < 180) to = Math.min(1440, from + 180);
  return { untimed, days, byDay, from, to };
}

function MiniAvatar({ member }) {
  const name = member?.display_name || member?.full_name || '';
  const photo = member?.photo || member?.picture || '';
  const initials = (name || '?').split(' ').map((s) => s[0]).join('').slice(0, 2).toUpperCase();
  // A face that cannot be fetched degrades to the initials, exactly like the
  // shared MemberAvatar, so a stale URL never draws a broken image in the grid.
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [photo]);
  return (
    <span className="tt-avatar w-4 h-4 rounded-full overflow-hidden border border-card bg-cream-pale flex items-center justify-center text-[0.4rem] font-bold text-terra-deep">
      {photo && !failed
        ? <Image src={photo} alt={name} className="w-full h-full object-cover" fittingType="fill" onError={() => setFailed(true)} />
        : initials}
    </span>
  );
}

export default function JourneyAgenda({ items = [], memberById = {}, gatheringId, tzMap = {}, wide = false, stickyTop }) {
  const { t, fmt } = useI18n();
  // The axis runs on the viewer's own clock, and says so (see the zone chip).
  const axisTz = useMemo(() => deviceTimeZone(), []);
  const zoneAbbr = tzAbbrAt(new Date().toISOString(), axisTz);
  const zoneLabel = zoneAbbr ? `${zoneCityName(axisTz)} · ${zoneAbbr}` : zoneCityName(axisTz);
  const model = useMemo(() => buildModel(items, tzMap, axisTz), [items, tzMap, axisTz]);
  // A ticking "now" so the calendar can draw the current moment the way a diary
  // does — one minute of resolution is all a calendar needs.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(id);
  }, []);
  const todayKey = tzDateKey(now.toISOString(), axisTz);
  const nowMinutes = minutesInTz(now.toISOString(), axisTz);
  // The day the reader was on is part of the surface's position: coming back
  // from a segment must not drop them on another day.
  const dayStoreKey = `tt-agenda-day:${gatheringId}`;
  const [selectedKey, setSelectedKey] = useState(() => {
    try { return sessionStorage.getItem(dayStoreKey) || ALL; } catch { return ALL; }
  });
  const pickDay = (key) => {
    setSelectedKey(key);
    try { sessionStorage.setItem(dayStoreKey, key); } catch { /* private mode */ }
  };

  // The selection is resolved against the live day list: a day that disappeared
  // (or the first render, where ALL is only meaningful on wide screens) falls
  // back to "All days" on desktop and to the first day on phones.
  const activeKey = model.days.some((d) => d.key === selectedKey)
    ? selectedKey
    : (wide ? ALL : (model.days[0]?.key ?? ALL));
  const visibleDays = activeKey === ALL ? model.days : model.days.filter((d) => d.key === activeKey);

  const { untimed, byDay, from, to } = model;
  if (!items.length) return null;

  const gridH = Math.max(HOUR_PX, (to - from) * PX_PER_MIN);
  const hours = [];
  for (let h = Math.floor(from / 60); h <= Math.ceil(to / 60); h += 1) hours.push(h);
  const detailUrl = (id) => `/gathering/${gatheringId}/journey/${id}`;

  return (
    <div>
      {model.days.length > 0 && (
        <div className="-mx-4 sm:-mx-6 sticky z-20 border-b border-ink-charcoal/15 bg-background" style={{ top: stickyTop }}>
          <div
            className="flex items-center gap-1.5 overflow-x-auto tt-no-scrollbar px-4 sm:px-6 py-2"
            role="group"
            aria-label={t('dayMap.daysLabel')}
          >
            {wide && (
              <DayChip active={activeKey === ALL} onClick={() => pickDay(ALL)}>{t('dayMap.allDays')}</DayChip>
            )}
            {model.days.map((d) => (
              <DayChip key={d.key} active={d.key === activeKey} color={d.color} onClick={() => pickDay(d.key)}>
                {t('dayMap.day', { n: d.index + 1 })}
                <span className="font-normal opacity-90">{fmt.formatDate(d.key)}</span>
              </DayChip>
            ))}
          </div>
          {/* Which clock the axis is on — stated, never assumed. */}
          <div className="flex items-center gap-1.5 px-4 sm:px-6 pb-2 text-[10px] text-ink-deep/55">
            <Globe className="w-3 h-3 shrink-0" />
            <span className="font-semibold text-ink-deep/70 truncate">{t('dayMap.clockDevice', { zone: zoneLabel })}</span>
            <span className="hidden sm:inline truncate">· {t('dayMap.clockPlaceHint')}</span>
          </div>
        </div>
      )}

      {untimed.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-ink-charcoal/10 py-2.5">
          <span className="tt-label text-[10px] text-ink-deep/40 mr-1">{t('journey.unscheduled')}</span>
          {untimed.map((it) => {
            const color = TYPE_COLOR[it.type] || TYPE_COLOR.other;
            const Icon = journeyIcon(it.type);
            return (
              <Link
                key={it.id}
                to={detailUrl(it.id)}
                state={FROM_JOURNEY_STATE}
                className="inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-semibold text-ink-deep max-w-[12rem]"
                style={{ borderColor: `${color}59`, backgroundColor: `${color}14` }}
              >
                <Icon className="w-3 h-3 shrink-0" style={{ color }} />
                <span className="truncate">{it.title || t('common.untitled')}</span>
              </Link>
            );
          })}
        </div>
      )}

      {visibleDays.length > 0 && (
        // Sideways scroll only: the hour axis is pinned to the left while the
        // days move, and the page itself provides the vertical scroll.
        // Only a scroller when there is something to scroll sideways: a box that
        // declares overflow-x is a scroll container even with nothing to scroll,
        // and on touch devices that is what swallows the page's vertical drag.
        <div className={visibleDays.length > 1 ? 'overflow-x-auto overflow-y-hidden tt-no-scrollbar' : ''}>
          <div className="flex" style={{ minWidth: GUTTER + visibleDays.length * MIN_DAY_W }}>
            <div className="sticky left-0 z-10 shrink-0 border-r border-ink-charcoal/10 bg-background" style={{ width: GUTTER }}>
              <div className="border-b border-ink-charcoal/10" style={{ height: HEADER_H }} />
              <div className="relative" style={{ height: gridH }}>
                {hours.map((h) => (
                  <span
                    key={h}
                    className="absolute right-1.5 -translate-y-1/2 text-[10px] tabular-nums text-ink-deep/40"
                    style={{ top: (h * 60 - from) * PX_PER_MIN }}
                  >
                    {hourLabel(h)}
                  </span>
                ))}
              </div>
            </div>

            {visibleDays.map((day) => (
              <div
                key={day.key}
                className="min-w-0 flex-1 border-r border-ink-charcoal/10 last:border-r-0"
                style={{ minWidth: MIN_DAY_W }}
              >
                <div className="flex items-center border-b border-ink-charcoal/10 px-2" style={{ height: HEADER_H }}>
                  <span className="text-[11px] font-semibold text-ink-deep/70 truncate">
                    {fmt.formatDate(day.key, { weekday: 'short', month: 'short', day: 'numeric' })}
                  </span>
                </div>
                <div className="relative" style={{ height: gridH }}>
                  {hours.map((h) => (
                    <div key={h} className="absolute inset-x-0 border-t border-ink-charcoal/10" style={{ top: (h * 60 - from) * PX_PER_MIN }} />
                  ))}
                  {(byDay[day.key] || []).map((b) => {
                    const color = TYPE_COLOR[b.item.type] || TYPE_COLOR.other;
                    const Icon = journeyIcon(b.item.type);
                    const people = itemParticipantUserIds(b.item).map((uid) => memberById[uid]).filter(Boolean);
                    const laneW = 100 / b.laneCount;
                    // The axis already reads in the reader's own clock, so the
                    // block carries ONLY the item's local time — spelled out,
                    // with the same zone label the journey cards use (CEST-ITA).
                    const placeClock = b.placeTz
                      ? formatTimeTz(b.item.start_datetime, b.placeTz, startPlaceCountry(b.item))
                      : '';
                    return (
                      <Link
                        key={b.item.id}
                        to={detailUrl(b.item.id)}
                        state={FROM_JOURNEY_STATE}
                        className="absolute overflow-hidden rounded-lg border px-1.5 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        style={{
                          top: (b.start - from) * PX_PER_MIN + 1,
                          height: Math.max(28, (b.end - b.start) * PX_PER_MIN - 2),
                          left: `calc(${b.lane * laneW}% + 2px)`,
                          width: `calc(${laneW}% - 4px)`,
                          backgroundColor: `${color}14`,
                          borderColor: `${color}59`,
                        }}
                      >
                        <div className="flex items-start gap-1 min-w-0">
                          <Icon className="w-3 h-3 shrink-0 mt-0.5" style={{ color }} />
                          <p className="text-[11px] font-semibold leading-tight text-ink-deep line-clamp-2 min-w-0">
                            {b.item.title || t('common.untitled')}
                          </p>
                        </div>
                        {placeClock && (
                          <p className="mt-0.5 text-[9.5px] leading-tight tabular-nums text-ink-deep/55 truncate">
                            {t('dayMap.itemLocalTime', { time: placeClock })}
                          </p>
                        )}
                        {people.length > 0 && (
                          <div className="mt-1 flex items-center -space-x-1.5">
                            {people.slice(0, 3).map((p) => <MiniAvatar key={p.user_id} member={p} />)}
                            {people.length > 3 && (
                              <span className="pl-2 text-[9px] font-semibold text-ink-deep/50">+{people.length - 3}</span>
                            )}
                          </div>
                        )}
                        {b.continues && (
                          <span className="absolute bottom-0.5 right-1 text-[9px] text-ink-deep/45">→</span>
                        )}
                      </Link>
                    );
                  })}
                  {/* Now, like a diary: only on today's column, only inside the
                      hours this grid is actually showing. */}
                  {day.key === todayKey && nowMinutes >= from && nowMinutes <= to && (
                    <div
                      className="pointer-events-none absolute inset-x-0 z-10"
                      style={{ top: (nowMinutes - from) * PX_PER_MIN }}
                    >
                      <div className="relative border-t-2 border-terra">
                        <span className="absolute -left-0.5 -top-[5px] h-2 w-2 rounded-full bg-terra" />
                        <span className="absolute -top-[9px] right-1 rounded-full bg-terra px-1.5 text-[9px] font-bold leading-[15px] tabular-nums text-cream">
                          {t('dayMap.now')} {clockLabel(nowMinutes)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}