import { useCallback, useEffect, useRef, useState } from 'react';

export function usePolling(fetcher, intervalMs = 5000, deps = []) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const run = useCallback(async (signal) => {
    try {
      const result = await fetcherRef.current(signal);
      if (!signal?.aborted) {
        setData(result);
        setError(null);
      }
    } catch (err) {
      if (err.name === 'AbortError') return;
      if (!signal?.aborted) {
        setError(err.message || 'Failed to load data');
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    run(controller.signal);

    const id = setInterval(() => {
      run(controller.signal);
    }, intervalMs);

    return () => {
      controller.abort();
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intervalMs, run, ...deps]);

  const refresh = useCallback(() => {
    const controller = new AbortController();
    return run(controller.signal);
  }, [run]);

  return { data, loading, error, refresh };
}
