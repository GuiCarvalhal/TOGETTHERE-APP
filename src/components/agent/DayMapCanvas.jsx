import React, { useEffect, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { loadMapsApi } from '@/lib/loadMapsApi';
import { MapPin, Loader2 } from 'lucide-react';
import { useI18n } from '@/lib/i18n';

// One day, one map: numbered pins in stop order joined by a single line in that
// day's colour. Reuses the shared maps loader and the same getMapsConfig call as
// the journey route map — no second integration, no extra key.
//
// The map object is built ONCE; switching day (or previewing an optimized
// order) only clears the overlays and redraws them, so a day chip tap never
// flashes the whole surface. Tapping a pin reports the stop id to the parent,
// which highlights the matching card in the list — the map and the list read
// the same `activeStopId`, so they cannot disagree.
export default function DayMapCanvas({
  day,
  stops,
  activeStopId = null,
  onSelectStop,
  overlay = null,
  // 'cooperative' keeps a one-finger drag scrolling the page when the map sits
  // inside the journey list; the full-screen map owns the screen, so it takes
  // every gesture ('greedy') — the sheet above it still scrolls normally.
  gestureHandling = 'cooperative',
  // Padding the camera fits the stops into — a number (uniform) or Google's
  // { top, right, bottom, left }. The full-screen layout passes the space its
  // floating day sheet covers, so no pin is ever hidden behind it.
  fitPadding = 44,
  className = 'h-[38vh] min-h-[240px] max-h-[420px]',
}) {
  const { t } = useI18n();
  const holderRef = useRef(null);
  const mapRef = useRef(null);
  const mapsRef = useRef(null);
  const overlaysRef = useRef([]);
  const markersRef = useRef([]);
  const selectRef = useRef(onSelectStop);
  selectRef.current = onSelectStop;
  const [status, setStatus] = useState('loading');

  const color = day?.color || '#D9503F';
  // Everything that changes the drawn day: which day, its colour, and the exact
  // pin set (id + rounded coords + number, in order).
  const fingerprint = `${day?.key || ''}|${color}|${typeof fitPadding === 'number' ? fitPadding : JSON.stringify(fitPadding)}|${(stops || [])
    .map((s) => `${s.id}:${Number(s.lat).toFixed(4)},${Number(s.lng).toFixed(4)}:${s.seq}`)
    .join('|')}`;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await base44.functions.invoke('getMapsConfig', {});
        const data = res.data || res;
        if (!data.mapsKey) throw new Error('no-key');
        const maps = await loadMapsApi(data.mapsKey);
        if (cancelled || !holderRef.current) return;
        mapsRef.current = maps;
        mapRef.current = new maps.Map(holderRef.current, {
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          zoomControl: true,
          clickableIcons: false,
          gestureHandling,
          center: { lat: 20, lng: 0 },
          zoom: 2,
        });
        if (!cancelled) setStatus('ready');
      } catch {
        if (!cancelled) setStatus('fallback');
      }
    })();
    return () => { cancelled = true; };
    // Built once per mount: only the overlays are redrawn afterwards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const maps = mapsRef.current;
    const map = mapRef.current;
    if (status !== 'ready' || !maps || !map) return;

    overlaysRef.current.forEach((o) => { try { o.setMap(null); } catch { /* ignore */ } });
    overlaysRef.current = [];
    markersRef.current = [];
    if (!stops || stops.length === 0) return;

    const bounds = new maps.LatLngBounds();
    const path = [];
    stops.forEach((s, i) => {
      const position = { lat: s.lat, lng: s.lng };
      path.push(position);
      bounds.extend(position);
      const base = {
        path: maps.SymbolPath.CIRCLE, scale: 13, fillColor: color, fillOpacity: 1,
        strokeColor: '#ffffff', strokeWeight: 2,
      };
      const hot = {
        path: maps.SymbolPath.CIRCLE, scale: 19, fillColor: color, fillOpacity: 1,
        strokeColor: '#ffffff', strokeWeight: 3,
      };
      const marker = new maps.Marker({
        position, map, icon: base, zIndex: 10 + i,
        label: { text: String(s.seq), color: '#ffffff', fontSize: '11px', fontWeight: '700' },
      });
      marker.addListener('click', () => { selectRef.current?.(s.id); });
      overlaysRef.current.push(marker);
      markersRef.current.push({ id: s.id, marker, base, hot, z: 10 + i });
    });

    if (path.length >= 2) {
      const line = new maps.Polyline({
        path, map, geodesic: false, strokeColor: color, strokeOpacity: 0.85, strokeWeight: 3, zIndex: 1,
      });
      overlaysRef.current.push(line);
    }

    // One stop has no bounds worth fitting (fitBounds would zoom to the max):
    // centre on it at street level instead.
    if (path.length === 1) {
      map.setCenter(path[0]);
      map.setZoom(13);
    } else if (!bounds.isEmpty()) {
      map.fitBounds(bounds, fitPadding);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, fingerprint]);

  // Selection highlight only — the camera never moves when a card is tapped.
  useEffect(() => {
    markersRef.current.forEach((e) => {
      const active = !!activeStopId && e.id === activeStopId;
      try {
        e.marker.setIcon(active ? e.hot : e.base);
        e.marker.setOpacity(activeStopId && !active ? 0.42 : 1);
        e.marker.setZIndex(active ? 900 : e.z);
      } catch { /* ignore */ }
    });
  }, [activeStopId, fingerprint]);

  useEffect(() => () => {
    overlaysRef.current.forEach((o) => { try { o.setMap(null); } catch { /* ignore */ } });
    overlaysRef.current = [];
  }, []);

  return (
    <div className={`relative w-full overflow-hidden bg-cream-pale ${className}`}>
      <div ref={holderRef} className="absolute inset-0" />
      {/* Optional overlay (the day legend) — top-left, where the map's own marks
          never are. The wrapper ignores pointers so a drag still pans the map. */}
      {overlay && (
        <div className="pointer-events-none absolute top-2 left-2 right-2 z-10 flex">{overlay}</div>
      )}
      {status === 'loading' && (
        <div className="absolute inset-0 flex items-center justify-center bg-cream-pale">
          <Loader2 className="w-5 h-5 text-terra animate-spin" />
        </div>
      )}
      {status === 'fallback' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 bg-cream-pale">
          <MapPin className="w-7 h-7 text-terra/50 mb-2" />
          <p className="text-xs text-ink-deep/70">{t('dayMap.mapFailed')}</p>
        </div>
      )}
    </div>
  );
}