import type { PlatformEventMap, PlatformEventName } from '@linearbits/sdk';

const PLATFORM_EVENT_PREFIX = 'linearbits:platform-event:';

export function reportExtensionError(extensionId: string, error: unknown): void {
  console.error(`[module ${extensionId}]`, error);
}

/**
 * Publishes a platform event to all subscribed modules via `window` `CustomEvent`.
 * Delivery is deferred to a microtask and every listener is isolated so a
 * module can neither delay nor break the core code path that emitted the event.
 */
export function emitPlatformEvent<K extends PlatformEventName>(
  type: K,
  payload: PlatformEventMap[K],
): void {
  if (typeof window === 'undefined') return;
  const frozen = Object.freeze({ ...payload });
  queueMicrotask(() => {
    window.dispatchEvent(new CustomEvent(`${PLATFORM_EVENT_PREFIX}${type}`, { detail: frozen }));
  });
}

export function subscribePlatformEvent<K extends PlatformEventName>(
  type: K,
  listener: (payload: PlatformEventMap[K]) => void,
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (event: Event) => {
    try {
      listener((event as CustomEvent<PlatformEventMap[K]>).detail);
    } catch (error) {
      reportExtensionError('event-listener', error);
    }
  };
  const eventName = `${PLATFORM_EVENT_PREFIX}${type}`;
  window.addEventListener(eventName, handler);
  return () => {
    window.removeEventListener(eventName, handler);
  };
}
