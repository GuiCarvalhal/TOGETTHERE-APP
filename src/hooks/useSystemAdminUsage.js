import { useCallback, useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';

// Loads the aggregated usage report for a window, and asks the architect for a
// new analysis on demand. Everything comes from the backend function, which
// re-checks that the caller is the owner account.
export default function useSystemAdminUsage(days) {
  const [stats, setStats] = useState(null);
  const [insight, setInsight] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState('');

  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo';

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await base44.functions.invoke('getSystemAdminUsage', { days, tz });
      setStats(res.data?.stats || null);
      setInsight(res.data?.insight || null);
    } catch (e) {
      setError(e?.message || 'error');
    } finally {
      setLoading(false);
    }
  }, [days, tz]);

  useEffect(() => { load(); }, [load]);

  const generate = useCallback(async () => {
    setGenerating(true);
    setGenerateError('');
    try {
      const res = await base44.functions.invoke('generateSystemAdminInsights', { days, tz });
      if (res.data?.insight) setInsight(res.data.insight);
      else setGenerateError(res.data?.reason || 'no_data');
    } catch (e) {
      setGenerateError(e?.message || 'error');
    } finally {
      setGenerating(false);
    }
  }, [days, tz]);

  return { stats, insight, loading, error, reload: load, generating, generateError, generate };
}