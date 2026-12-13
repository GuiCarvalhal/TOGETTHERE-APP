import { useState, useEffect } from 'react';
import { useShowImages } from '@/lib/showImages';

// Per-gathering view preferences: scope ("mine" | "group"), map/graph panels and
// the agent length. Persisted to localStorage so the choice survives navigation
// between the main pages. Cover images are NOT per gathering: they are an
// app-wide display preference (see useShowImages) surfaced in Account >
// Preferences, and are still exposed here so every card consumer reads them the
// same way.
export function useViewPrefs(gatheringId) {
  const key = `tt-view-${gatheringId}`;
  const [scope, setScope] = useState('group');
  const [images, setImages] = useShowImages();
  const [mapOpen, setMapOpen] = useState(false);
  const [graphOpen, setGraphOpen] = useState(false);
  // false until the saved values have been read back. Consumers that position
  // the page from layout (the Journey landing) wait for this, so the pinned
  // toolbar is already at its final height when they measure it.
  const [ready, setReady] = useState(false);
  // Agent length preference — persisted per gathering/device, independent
  // of the Mine/Group scope used by Journey/Expenses. 'short' = 5+5, 'long' = 10+10.
  const [agentLength, setAgentLength] = useState('short');

  useEffect(() => {
    setReady(false);
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const p = JSON.parse(raw);
        if (p.scope === 'mine' || p.scope === 'group') setScope(p.scope);
        if (typeof p.mapOpen === 'boolean') setMapOpen(p.mapOpen);
        if (typeof p.graphOpen === 'boolean') setGraphOpen(p.graphOpen);
        if (p.agentLength === 'short' || p.agentLength === 'long') setAgentLength(p.agentLength);
      }
    } catch { /* ignore */ }
    setReady(true);
  }, [key]);

  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify({ scope, mapOpen, graphOpen, agentLength })); } catch { /* ignore */ }
  }, [key, scope, mapOpen, graphOpen, agentLength]);

  return { scope, setScope, images, setImages, mapOpen, setMapOpen, graphOpen, setGraphOpen, agentLength, setAgentLength, ready };
}