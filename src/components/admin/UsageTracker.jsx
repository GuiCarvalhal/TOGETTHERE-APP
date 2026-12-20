import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { normalizePath, deviceKind, appMode } from '@/lib/usagePath';

// Records one row per screen opened, then fills in how long it stayed open.
// Mounted once inside the router, so it sees every navigation without any page
// having to know about it. Auth screens are skipped: they are not the product.
const SESSION_KEY = 'tt-usage-session';
const SKIP = ['/login', '/register', '/forgot-password', '/reset-password', '/mfa', '/oauth/consent'];
const MAX_SECONDS = 1800;

function sessionId() {
  try {
    let id = sessionStorage.getItem(SESSION_KEY);
    if (!id) {
      id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    return 'session';
  }
}

export default function UsageTracker() {
  const { user } = useAuth();
  const { pathname } = useLocation();

  useEffect(() => {
    if (!user?.id) return;
    if (SKIP.some((p) => pathname.startsWith(p))) return;

    const path = normalizePath(pathname);
    const startedAt = Date.now();
    let rowId = null;
    let previous = '';
    try { previous = sessionStorage.getItem('tt-usage-last-path') || ''; } catch { /* ignore */ }
    try { sessionStorage.setItem('tt-usage-last-path', path); } catch { /* ignore */ }

    const flush = () => {
      if (!rowId) return;
      const seconds = Math.min(MAX_SECONDS, Math.max(0, Math.round((Date.now() - startedAt) / 1000)));
      base44.entities.UsagePageView.update(rowId, { dwell_seconds: seconds }).catch(() => {});
      rowId = null;
    };

    base44.entities.UsagePageView.create({
      path,
      from_path: previous,
      session_id: sessionId(),
      user_id: user.id,
      user_email: user.email || '',
      user_name: user.full_name || '',
      entered_at: new Date(startedAt).toISOString(),
      dwell_seconds: 0,
      device: deviceKind(),
      app_mode: appMode(),
      locale: document.documentElement.lang || navigator.language || '',
    })
      .then((row) => { if (row?.id) rowId = row.id; })
      .catch(() => {});

    const onHidden = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', flush);

    return () => {
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [pathname, user?.id]);

  return null;
}