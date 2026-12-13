import { useCallback, useEffect, useState } from 'react';

// Viewer member filter: WHICH members a viewer is following must hold across the
// app, not only while one page is mounted. It used to live in each page's own
// useState, so moving Journey -> Agenda (or opening an item) silently reset the
// reader back to "everyone".
//
// Stored per reader and per gathering as the set of HIDDEN member ids (not the
// selected ones), so a member who joins later starts visible and a removed
// member simply stops matching the roster. A module-level listener set keeps
// every mounted consumer in sync, so a change made on one surface is already
// applied on the other.
const listeners = new Set();
const KEY_PREFIX = 'tt-viewer-filter-';

const keyFor = (gatheringId, userKey) => `${KEY_PREFIX}${userKey || 'anon'}-${gatheringId || ''}`;

function read(gatheringId, userKey) {
  try {
    const raw = localStorage.getItem(keyFor(gatheringId, userKey));
    const list = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(list) ? list : []);
  } catch {
    return new Set();
  }
}

function write(gatheringId, userKey, set) {
  try {
    localStorage.setItem(keyFor(gatheringId, userKey), JSON.stringify([...set]));
  } catch { /* storage unavailable — the in-memory sync below still works */ }
  listeners.forEach((fn) => fn({ gatheringId, userKey, set }));
}

export function useViewerMemberFilter(gatheringId, userKey) {
  const [offIds, setOffIds] = useState(() => read(gatheringId, userKey));

  useEffect(() => { setOffIds(read(gatheringId, userKey)); }, [gatheringId, userKey]);

  useEffect(() => {
    const fn = (e) => {
      if (e.gatheringId === gatheringId && e.userKey === userKey) setOffIds(e.set);
    };
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  }, [gatheringId, userKey]);

  // Storage is the source of truth, so two surfaces toggling at once can never
  // drift apart; the write notifies every consumer (this one included).
  const toggle = useCallback((uid) => {
    const next = read(gatheringId, userKey);
    if (next.has(uid)) next.delete(uid); else next.add(uid);
    write(gatheringId, userKey, next);
  }, [gatheringId, userKey]);

  return { offIds, toggle };
}

export default useViewerMemberFilter;