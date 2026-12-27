import { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useI18n } from '@/lib/i18n';

// Trips a person can file something into from the add pages: current, future
// and past — never a closed (archived) trip and never one moved to Recently
// deleted. Same set Home's quick links offer.
export default function useFileableTrips() {
  const { t } = useI18n();
  const [trips, setTrips] = useState([]);

  useEffect(() => {
    let active = true;
    base44.entities.Gathering.list({ sort: '-created_date', limit: 100 })
      .then((page) => {
        if (!active) return;
        const rows = Array.isArray(page) ? page : (page?.items || []);
        setTrips(
          rows
            .filter((g) => !g.closed_at && g.is_deleted !== true)
            .map((g) => ({ id: g.id, label: g.name || t('common.untitled') }))
        );
      })
      .catch(() => { /* the dropdown simply stays empty */ });
    return () => { active = false; };
  }, [t]);

  return trips;
}