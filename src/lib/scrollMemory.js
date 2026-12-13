import { useEffect } from 'react';

// Position memory for the two surfaces of a journey (timeline ↔ calendar).
// They are separate routes, so the router would send the reader back to the top
// on every switch; this keeps each surface's own position for the session, so
// moving between them feels like changing a view, not leaving the page.
const memory = new Map();

export const journeyScrollKey = (gatheringId) => `journey:${gatheringId}`;
export const agendaScrollKey = (gatheringId) => `agenda:${gatheringId}`;

export function rememberScroll(key, y) {
  if (!key) return;
  memory.set(key, typeof y === 'number' ? y : window.scrollY);
}

export function savedScroll(key) {
  return key && memory.has(key) ? memory.get(key) : null;
}

// Keeps `key` up to date while the caller's page is mounted. Read the incoming
// value with savedScroll() during the FIRST render (before this effect runs), so
// the leftover scroll of the page being left can never be mistaken for it.
export function useRememberScroll(key) {
  useEffect(() => {
    if (!key) return undefined;
    const onScroll = () => rememberScroll(key);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [key]);
}