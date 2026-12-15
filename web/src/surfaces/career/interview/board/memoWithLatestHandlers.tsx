import { memo, useRef, type ComponentType, type ReactElement } from 'react';

type Handler = (...args: unknown[]) => unknown;

/**
 * `memo` for board chrome whose parent passes fresh inline handlers on every
 * render (the surface re-renders on every pan frame). Function props reach the
 * inner component as stable proxies that always call the newest handler, so a
 * pan frame that changed nothing it shows skips it, and a click still runs the
 * handler from the latest render, never a stale closure. A function prop the
 * inner component calls while rendering (the run bar's `titleOf`) must only
 * read what its other props already change with: a new handler alone does not
 * redraw it.
 */
export function memoWithLatestHandlers<P extends object>(
  Inner: ComponentType<P>,
): (props: P) => ReactElement {
  const Memo = memo(Inner) as unknown as ComponentType<P>;
  function WithLatestHandlers(props: P): ReactElement {
    const latest = useRef(props);
    latest.current = props;
    const proxies = useRef(new Map<string, Handler>());
    const stable: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(props)) {
      if (typeof value !== 'function') {
        stable[key] = value;
        continue;
      }
      let proxy = proxies.current.get(key);
      if (!proxy) {
        proxy = (...args) =>
          (latest.current as Record<string, Handler | undefined>)[key]?.(...args);
        proxies.current.set(key, proxy);
      }
      stable[key] = proxy;
    }
    return <Memo {...(stable as P)} />;
  }
  WithLatestHandlers.displayName = `WithLatestHandlers(${Inner.displayName ?? Inner.name})`;
  return WithLatestHandlers;
}
