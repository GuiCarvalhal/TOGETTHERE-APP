import { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';

// Members + my own membership of ONE trip, for forms opened outside a trip page
// (Home's quick links). Same backend call the trip shell makes, so a member is
// matched, healed and masked exactly as it is everywhere else.
export default function useTripContext(gatheringId) {
  const [context, setContext] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!gatheringId) {
      setContext(null);
      setLoading(false);
      setError('');
      return;
    }
    let active = true;
    setContext(null);
    setLoading(true);
    setError('');
    base44.functions.invoke('getGatheringContext', { gathering_id: gatheringId })
      .then((res) => { if (active) setContext(res.data || res); })
      .catch((err) => {
        if (active) setError(err?.response?.data?.error || err?.data?.error || err?.message || '');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [gatheringId]);

  return { context, loading, error };
}