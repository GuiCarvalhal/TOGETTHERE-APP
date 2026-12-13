import { useEffect, useState } from 'react';

// Cover images in card lists: ONE app-wide display preference.
// It used to live inside the per-gathering view prefs and be toggled from the
// page toolbar; it now belongs with the other appearance choices in Account >
// Preferences, so the choice holds on every trip instead of per gathering.
// A tiny listener set keeps every mounted page in sync when it changes.
const KEY = 'tt-show-images';
const listeners = new Set();

export function getShowImages() {
  try { return localStorage.getItem(KEY) !== 'false'; } catch { return true; }
}

export function setShowImages(value) {
  try { localStorage.setItem(KEY, value ? 'true' : 'false'); } catch { /* ignore */ }
  listeners.forEach((fn) => fn(value));
}

export function useShowImages() {
  const [value, setValue] = useState(getShowImages);
  useEffect(() => {
    listeners.add(setValue);
    return () => { listeners.delete(setValue); };
  }, []);
  return [value, setShowImages];
}

export default useShowImages;