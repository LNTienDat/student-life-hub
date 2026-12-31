export function createFinancePeriodLoader({
  fetchStats,
  fetchBudgets,
  fetchTrend,
  fetchForecast,
  getCache,
  setCache,
}) {
  const inFlight = new Map();

  function dedupedCall(flightKey, fn, signal) {
    let flight = inFlight.get(flightKey);
    if (!flight || flight.controller.signal.aborted) {
      const controller = new AbortController();
      flight = { controller, subscribers: 0 };
      flight.promise = Promise.resolve()
        .then(() => {
          controller.signal.throwIfAborted();
          return fn(controller.signal);
        })
        .finally(() => {
          if (inFlight.get(flightKey) === flight) inFlight.delete(flightKey);
        });
      inFlight.set(flightKey, flight);
    }
    // Each view can leave independently while another still needs this request.
    flight.subscribers++;
    signal.addEventListener('abort', () => {
      flight.subscribers--;
      if (flight.subscribers === 0) flight.controller.abort();
    }, { once: true });
    return flight.promise;
  }

  function initialBlock(cacheKey) {
    const cached = getCache(cacheKey);
    return {
      data: cached ?? null,
      loading: cached == null,
      error: '',
    };
  }

  function loadPeriod({
    accountId,
    period,
    thang,
    nam,
    revision = 0,
    retry = 0,
    isActive,
    onBlockUpdate,
  }) {
    const controller = new AbortController();
    const requestKey = `${accountId}:${period}:${revision}:${retry}`;
    const keys = {
      stats: `finance_stats:${accountId}:${period}`,
      budgets: `finance_budgets:${accountId}:${period}`,
      trend: `finance_trend:${accountId}:half-month:${period}`,
      forecast: `finance_forecast:${accountId}:${period}`,
    };

    const runBlock = (blockName, cacheKey, fetcher, extract, fallbackError, ignoreError = false) => {
      const flightKey = `${blockName}:${requestKey}`;
      dedupedCall(flightKey, fetcher, controller.signal)
        .then((res) => {
          if (controller.signal.aborted || !isActive(requestKey)) return;
          const data = extract(res);
          if (data !== undefined && data !== null) {
            setCache(cacheKey, data);
          }
          onBlockUpdate(blockName, { data, loading: false, error: '' }, requestKey);
        })
        .catch((err) => {
          if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED' || controller.signal.aborted) {
            return;
          }
          if (!isActive(requestKey)) return;
          const msg = ignoreError ? '' : (err?.response?.data?.message || fallbackError);
          onBlockUpdate(blockName, { loading: false, error: msg }, requestKey);
        });
    };

    runBlock(
      'stats',
      keys.stats,
      (signal) => fetchStats(thang, nam, { signal }),
      (res) => res?.data,
      'Chưa tải được thống kê thu chi.'
    );

    runBlock(
      'budgets',
      keys.budgets,
      (signal) => fetchBudgets(thang, nam, { signal }),
      (res) => res.data.ketQua,
      'Chưa tải được ngân sách.'
    );

    runBlock(
      'trend',
      keys.trend,
      (signal) => fetchTrend(3, thang, nam, { signal }),
      (res) => res?.data?.xuHuong || [],
      'Chưa tải được biểu đồ xu hướng.'
    );

    runBlock(
      'forecast',
      keys.forecast,
      (signal) => fetchForecast(thang, nam, { signal }),
      (res) => res?.data || null,
      '',
      true
    );

    return () => controller.abort();
  }

  return {
    initialBlock,
    loadPeriod,
  };
}
