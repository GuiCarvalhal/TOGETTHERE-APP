// What a usage row records about a screen.
//
// Route ids are collapsed to placeholders so every gathering's journey is one
// row of the report instead of one row per trip: /gathering/<id>/journey becomes
// /gathering/:id/journey.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function normalizePath(pathname) {
  const parts = String(pathname || '/')
    .split('/')
    .filter(Boolean)
    .map((seg) => {
      if (UUID.test(seg) || seg.length >= 20) return ':id';
      if (/^\d+$/.test(seg)) return ':n';
      return seg;
    });
  return `/${parts.join('/')}`;
}

export function deviceKind() {
  const width = typeof window === 'undefined' ? 1280 : window.innerWidth;
  if (width < 640) return 'mobile';
  if (width < 1024) return 'tablet';
  return 'desktop';
}

export function appMode() {
  try {
    const standalone = window.matchMedia?.('(display-mode: standalone)')?.matches;
    return standalone || window.navigator.standalone ? 'app' : 'browser';
  } catch {
    return 'browser';
  }
}