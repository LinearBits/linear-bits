export function combinedAbortScope(signals: readonly (AbortSignal | null | undefined)[]) {
  const sources = signals.filter((signal): signal is AbortSignal => Boolean(signal));
  if (typeof AbortSignal.any === 'function') {
    const signal = AbortSignal.any(sources);
    return {
      signal,
      assertActive() {
        if (signal.aborted) {
          throw signal.reason ?? new DOMException('The request was aborted.', 'AbortError');
        }
      },
      cleanup() {},
    };
  }
  const controller = new AbortController();
  const listeners: Array<{ signal: AbortSignal; listener: () => void }> = [];
  const cleanup = () => {
    for (const { signal, listener } of listeners) signal.removeEventListener('abort', listener);
    listeners.length = 0;
  };
  const abort = (signal: AbortSignal) => {
    cleanup();
    controller.abort(signal.reason);
  };
  for (const signal of sources) {
    if (signal.aborted) {
      abort(signal);
      break;
    }
    const listener = () => abort(signal);
    listeners.push({ signal, listener });
    signal.addEventListener('abort', listener, { once: true });
  }
  const assertActive = () => {
    const aborted = sources.find((signal) => signal.aborted);
    if (aborted) abort(aborted);
    if (controller.signal.aborted) {
      throw controller.signal.reason ?? new DOMException('The request was aborted.', 'AbortError');
    }
  };
  return { signal: controller.signal, assertActive, cleanup };
}
