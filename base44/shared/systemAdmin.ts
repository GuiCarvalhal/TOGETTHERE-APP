// System Administrator — access rule, usage loading and aggregation.
//
// ONE owner account controls this area, so the rule lives in one place: every
// backend function that serves usage data goes through isSystemAdmin. The client
// mirror (src/lib/systemAdmin.js) only hides the menu entry; it never grants
// anything, because each read is served by a function that re-checks the caller.

export const SYSTEM_ADMIN_EMAIL = 'gcarva@outlook.com';

export function isSystemAdmin(user: any): boolean {
  const email = String(user?.email || '').trim().toLowerCase();
  return !!email && email === SYSTEM_ADMIN_EMAIL;
}

const DEFAULT_TZ = 'America/Sao_Paulo';
export const USAGE_WINDOWS = [7, 14, 30, 90];
export const MAX_DWELL_SECONDS = 1800;

export function safeTimeZone(tz: any): string {
  const value = typeof tz === 'string' && tz.trim() ? tz.trim() : DEFAULT_TZ;
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: value });
    return value;
  } catch {
    return DEFAULT_TZ;
  }
}

export function windowDays(value: any): number {
  const n = Number(value);
  return USAGE_WINDOWS.includes(n) ? n : 30;
}

// Reads the window newest-first, in pages, with a hard row ceiling so one busy
// month can never make the dashboard slow. Truncation is reported, never hidden.
export async function loadUsageRows(entities: any, days: number, maxRows = 8000) {
  const cutoff = new Date(Date.now() - days * 86400000).toISOString();
  const rows: any[] = [];
  let cursor: string | undefined;
  let truncated = false;

  for (let i = 0; i < 8; i++) {
    const page = await entities.UsagePageView.filter(
      { entered_at: { $gte: cutoff } },
      { sort: '-entered_at', limit: 2000, ...(cursor ? { cursor } : {}) },
    );
    const items = page?.items || [];
    rows.push(...items);
    if (rows.length >= maxRows) {
      truncated = true;
      break;
    }
    cursor = page?.next_cursor || undefined;
    if (!cursor || !page?.has_more) break;
  }

  return { rows: rows.slice(0, maxRows), truncated, cutoff };
}

export function aggregateUsage(rows: any[], opts: { days: number; tz: string }) {
  const days = opts.days;
  const tz = opts.tz;
  const dayFmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
  });
  const hourFmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz, hour: '2-digit', hourCycle: 'h23',
  });

  const at = (r: any) => {
    const raw = r?.entered_at || r?.created_date;
    const d = raw ? new Date(raw) : null;
    return d && !isNaN(d.getTime()) ? d : null;
  };
  const dwellOf = (r: any) => {
    const n = Number(r?.dwell_seconds);
    return Number.isFinite(n) && n > 0 ? Math.min(n, MAX_DWELL_SECONDS) : 0;
  };

  // Continuous day axis so the chart never has holes on quiet days.
  const daily: any[] = [];
  const dayByKey = new Map<string, any>();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000);
    const bucket = { date: dayFmt.format(d), views: 0, users: new Set<string>() };
    daily.push(bucket);
    dayByKey.set(bucket.date, bucket);
  }

  const hours = new Array(24).fill(0);
  const userMap = new Map<string, any>();
  const pageMap = new Map<string, any>();
  const sessionMap = new Map<string, any>();
  const flowMap = new Map<string, number>();
  const devices: Record<string, number> = {};
  const modes: Record<string, number> = {};
  const locales: Record<string, number> = {};
  let dwellSum = 0;
  let dwellCount = 0;

  for (const r of rows) {
    const d = at(r);
    const path = String(r?.path || '/');
    const userKey = String(r?.user_id || r?.user_email || 'unknown');
    const dwell = dwellOf(r);

    let u = userMap.get(userKey);
    if (!u) {
      u = {
        id: r?.user_id || '', email: r?.user_email || '', name: r?.user_name || '',
        views: 0, dwellSum: 0, dwellCount: 0, firstSeen: null as Date | null,
        lastSeen: null as Date | null, pages: new Map<string, number>(), device: '',
      };
      userMap.set(userKey, u);
    }
    u.views += 1;
    if (dwell) { u.dwellSum += dwell; u.dwellCount += 1; }
    if (d) {
      if (!u.firstSeen || d < u.firstSeen) u.firstSeen = d;
      if (!u.lastSeen || d > u.lastSeen) u.lastSeen = d;
      const bucket = dayByKey.get(dayFmt.format(d));
      if (bucket) { bucket.views += 1; bucket.users.add(userKey); }
      hours[Number(hourFmt.format(d))] += 1;
    }
    u.pages.set(path, (u.pages.get(path) || 0) + 1);
    if (r?.device) {
      u.device = String(r.device);
      devices[String(r.device)] = (devices[String(r.device)] || 0) + 1;
    }
    if (r?.app_mode) modes[String(r.app_mode)] = (modes[String(r.app_mode)] || 0) + 1;
    if (r?.locale) locales[String(r.locale)] = (locales[String(r.locale)] || 0) + 1;

    let p = pageMap.get(path);
    if (!p) {
      p = { path, views: 0, users: new Set<string>(), dwellSum: 0, dwellCount: 0 };
      pageMap.set(path, p);
    }
    p.views += 1;
    p.users.add(userKey);
    if (dwell) { p.dwellSum += dwell; p.dwellCount += 1; }

    if (dwell) { dwellSum += dwell; dwellCount += 1; }

    const sid = r?.session_id ? `${userKey}|${r.session_id}` : '';
    if (sid) {
      let s = sessionMap.get(sid);
      if (!s) { s = { userKey, start: d, end: d, views: 0 }; sessionMap.set(sid, s); }
      s.views += 1;
      if (d) {
        if (!s.start || d < s.start) s.start = d;
        const end = new Date(d.getTime() + dwell * 1000);
        if (!s.end || end > s.end) s.end = end;
      }
    }

    const from = String(r?.from_path || '');
    if (from && from !== path) {
      const k = `${from} -> ${path}`;
      flowMap.set(k, (flowMap.get(k) || 0) + 1);
    }
  }

  const timed = Array.from(sessionMap.values()).filter((s) => s.start && s.end);
  const sessionMinutes = timed.map((s) => Math.max(0, (s.end.getTime() - s.start.getTime()) / 60000));
  const avgSessionMinutes = sessionMinutes.length
    ? sessionMinutes.reduce((a, b) => a + b, 0) / sessionMinutes.length
    : 0;

  const sessionsByUser = new Map<string, number>();
  for (const s of sessionMap.values()) {
    sessionsByUser.set(s.userKey, (sessionsByUser.get(s.userKey) || 0) + 1);
  }

  const today = dayFmt.format(new Date());
  const users = Array.from(userMap.entries())
    .map(([key, u]) => ({
      id: u.id,
      email: u.email,
      name: u.name,
      views: u.views,
      sessions: sessionsByUser.get(key) || 0,
      avgDwellSeconds: u.dwellCount ? Math.round(u.dwellSum / u.dwellCount) : 0,
      firstSeen: u.firstSeen ? u.firstSeen.toISOString() : '',
      lastSeen: u.lastSeen ? u.lastSeen.toISOString() : '',
      device: u.device || '',
      topPages: Array.from(u.pages.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([path, views]) => ({ path, views })),
    }))
    .sort((a, b) => b.views - a.views);

  const pages = Array.from(pageMap.values())
    .map((p) => ({
      path: p.path,
      views: p.views,
      users: p.users.size,
      avgDwellSeconds: p.dwellCount ? Math.round(p.dwellSum / p.dwellCount) : 0,
    }))
    .sort((a, b) => b.views - a.views);

  const pairs = (counts: Record<string, number>) =>
    Object.entries(counts)
      .map(([key, count]) => ({ key, count }))
      .sort((a, b) => b.count - a.count);

  return {
    window_days: days,
    timezone: tz,
    totals: {
      pageViews: rows.length,
      users: userMap.size,
      sessions: sessionMap.size,
      avgSessionMinutes: Math.round(avgSessionMinutes * 10) / 10,
      avgDwellSeconds: dwellCount ? Math.round(dwellSum / dwellCount) : 0,
      activeToday: users.filter((u) => u.lastSeen && dayFmt.format(new Date(u.lastSeen)) === today).length,
    },
    daily: daily.map((b) => ({ date: b.date, views: b.views, users: b.users.size })),
    hours,
    pages,
    users,
    flows: Array.from(flowMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([pair, count]) => {
        const [from, to] = pair.split(' -> ');
        return { from, to, count };
      }),
    devices: pairs(devices),
    modes: pairs(modes),
    locales: pairs(locales),
    truncated: false,
  };
}

// The architect's brief: the numbers, the question, and the shape of the answer.
// Written in English on purpose (it is instructions to the model); the answer
// itself is required in Brazilian Portuguese, the owner's language.
export function buildInsightPrompt(stats: any, days: number) {
  const digest = {
    window_days: days,
    timezone: stats.timezone,
    totals: stats.totals,
    daily: stats.daily,
    hour_histogram: stats.hours,
    most_visited_pages: stats.pages.slice(0, 15),
    least_visited_pages: stats.pages.slice(-8).reverse(),
    people: stats.users.slice(0, 20).map((u: any) => ({
      views: u.views,
      sessions: u.sessions,
      avg_seconds_per_page: u.avgDwellSeconds,
      device: u.device,
      last_seen: u.lastSeen,
      top_pages: u.topPages,
    })),
    navigation_flows: stats.flows,
    devices: stats.devices,
    app_vs_browser: stats.modes,
    locales: stats.locales,
  };

  return `You are the app architect for TOGETTHERE, a private group-travel app: shared itineraries, a trip agenda, group expenses, an inspiration board for trip ideas, an AI concierge and a travel passport. The owner is non-technical and wants to know how the app is actually used and what to change next.

Below is the real usage data for the last ${days} days (page views per screen, dwell time, sessions, navigation flows, devices, languages).

${JSON.stringify(digest)}

Read it like a product architect, not a report generator:
- Say what the numbers mean in plain language: which screens carry the product, which are ignored, where people land, where they stop, whether sessions are long enough to show real engagement.
- Ground every claim in this data. Never invent metrics, and never mention a screen that is not in the data.
- Recommendations must be concrete and small enough for the owner to act on this week (copy, ordering, a default, a shortcut, removing a step, promoting a screen). No generic advice like "improve onboarding".
- Be honest about weak signals: with few users or few days, say the signal is thin instead of over-interpreting.
- If something looks like it should be removed, say so.

Return JSON:
- summary: 2 to 4 sentences, the honest reading of the period.
- health: "healthy", "watch" or "at_risk" for engagement.
- recommendations: 3 to 6 items, most valuable first. Each has title (short imperative), area (navigation, onboarding, engagement, retention, performance, features, copy or data), why (the data that justifies it, with numbers), action (exactly what to change), impact (high, medium or low).
- remove: 0 to 3 short lines naming something the data suggests dropping.
- experiments: 2 to 4 short tests worth running next.

Write every user-facing string in Brazilian Portuguese.`;
}