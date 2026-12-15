type IdleWindow = {
  requestIdleCallback?: (cb: () => void, options?: { timeout: number }) => number;
  cancelIdleCallback?: (handle: number) => void;
};

/**
 * Runs `task` once the page has painted and gone quiet (or after `timeout` ms
 * at the latest). Returns a cancel. Used to warm the board's deferred chunks
 * so the first click on Settings or Tools does not wait on the network.
 */
export function whenIdle(task: () => void, timeout = 2500): () => void {
  if (typeof window === 'undefined') return () => {};
  const idle = window as unknown as IdleWindow;
  if (typeof idle.requestIdleCallback === 'function') {
    const handle = idle.requestIdleCallback(task, { timeout });
    return () => idle.cancelIdleCallback?.(handle);
  }
  const handle = window.setTimeout(task, Math.min(timeout, 1200));
  return () => window.clearTimeout(handle);
}
