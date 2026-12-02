import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Map as MapIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';

// Per-day handoff from the Journey timeline to Agente's day map. Carries the
// day so the map opens already scoped to it — the same ?day= contract the
// per-day Agent button already uses.
export default function DayMapButton({ gatheringId, day }) {
  const navigate = useNavigate();
  const { t } = useI18n();
  if (!day || day === 'unscheduled') return null;
  return (
    <Button
      size="icon"
      variant="outline"
      className="shrink-0"
      aria-label={`${t('dayMap.openDayAria')} — ${day}`}
      title={t('dayMap.openDayAria')}
      onClick={(e) => {
        e.stopPropagation();
        navigate(`/gathering/${gatheringId}/agent?tab=map&day=${day}`);
      }}
    >
      <MapIcon />
    </Button>
  );
}