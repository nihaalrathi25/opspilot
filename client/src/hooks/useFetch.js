import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from '../services/api';

// Runs an API call and tracks { data, loading, error }. Call reload() to refetch.
// Pass pollMs to refresh automatically (used by the dashboard). Re-runs when `deps` change.
export default function useFetch(fn, deps = [], { pollMs } = {}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const alive = useRef(true);

  const run = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fnRef.current();
      if (alive.current) {
        setData(res);
        setError(null);
      }
    } catch (err) {
      if (alive.current) setError(errorMessage(err));
    } finally {
      if (alive.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    run();
    let timer;
    if (pollMs) timer = setInterval(() => run(true), pollMs);
    return () => {
      alive.current = false;
      if (timer) clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, loading, error, reload: () => run(), setData };
}
