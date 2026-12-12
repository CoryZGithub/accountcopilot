// Free hosts can briefly return an HTML startup page, a gateway error or no
// response at all. Only retry read-only startup requests, never chat or actions.
export function loadOnStartup<T>(
  read: (signal: AbortSignal) => Promise<T>,
  onReady: (data: T) => void,
  onUnavailable: () => void,
) {
  const deadline = Date.now() + 90_000;
  let delay = 1_000;
  let request: AbortController | undefined;
  let timer: ReturnType<typeof setTimeout>;
  let stopped = false;

  function stop() {
    stopped = true;
    clearTimeout(timer);
    request?.abort();
  }

  async function attempt() {
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      onUnavailable();
      return;
    }
    const current = new AbortController();
    request = current;
    timer = setTimeout(() => current.abort(), Math.min(15_000, remaining));
    let result: T;
    try {
      result = await read(current.signal);
    } catch {
      clearTimeout(timer);
      if (stopped) return;
      timer = setTimeout(attempt, Math.min(delay, Math.max(0, deadline - Date.now())));
      delay = Math.min(delay * 2, 8_000);
      return;
    }
    clearTimeout(timer);
    if (!stopped) onReady(result);
  }

  void attempt();
  return stop;
}
