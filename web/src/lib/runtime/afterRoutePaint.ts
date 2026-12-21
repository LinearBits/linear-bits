const POLL_MS = 150;
const LIMIT_MS = 6_000;
const IDLE_TIMEOUT_MS = 2_000;

type IdleScope = { requestIdleCallback?: (cb: () => void, opts: { timeout: number }) => number };

function routePainted(): boolean {
  return (
    document.querySelector('[data-route]') !== null &&
    document.querySelector('[data-route-skeleton]') === null
  );
}

/**
 * Run `task` once the route has replaced its skeleton and the page is idle, or
 * after LIMIT_MS on a route that never settles. For work a visitor cannot see
 * (monitoring, closed drawers): started at boot, those chunks share the
 * connection with the route's own and push its first content back.
 */
export function afterRoutePaint(task: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const deadline = Date.now() + LIMIT_MS;
  let cancelled = false;
  let timer = 0;
  const run = () => {
    if (!cancelled) task();
  };
  const check = () => {
    if (!routePainted() && Date.now() < deadline) {
      timer = window.setTimeout(check, POLL_MS);
      return;
    }
    const idle = (window as unknown as IdleScope).requestIdleCallback;
    if (typeof idle === 'function') idle.call(window, run, { timeout: IDLE_TIMEOUT_MS });
    else timer = window.setTimeout(run, 1);
  };
  timer = window.setTimeout(check, 0);
  return () => {
    cancelled = true;
    window.clearTimeout(timer);
  };
}
