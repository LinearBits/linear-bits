import type { PlatformEventMap, PlatformEventName } from '@linearbits/sdk';

type AnyEventListener = (payload: unknown) => void;

const listeners = new Map<string, Set<AnyEventListener>>();

export function reportExtensionError(extensionId: string, error: unknown): void {
  console.error(`[module ${extensionId}]`, error);
}

/**
 * Publishes a platform event to all subscribed modules.
 * Delivery is deferred to a microtask and every listener is isolated so a
 * module can neither delay nor break the core code path that emitted the event.
 */
export function emitPlatformEvent<K extends PlatformEventName>(
  type: K,
  payload: PlatformEventMap[K],
): void {
  const subscribed = listeners.get(type);
  if (!subscribed?.size) return;
  const frozen = Object.freeze({ ...payload });
  for (const listener of [...subscribed]) {
    queueMicrotask(() => {
      try {
        listener(frozen);
      } catch (error) {
        reportExtensionError('event-listener', error);
      }
    });
  }
}

export function subscribePlatformEvent<K extends PlatformEventName>(
  type: K,
  listener: (payload: PlatformEventMap[K]) => void,
): () => void {
  let subscribed = listeners.get(type);
  if (!subscribed) {
    subscribed = new Set();
    listeners.set(type, subscribed);
  }
  const entry = listener as AnyEventListener;
  subscribed.add(entry);
  return () => {
    subscribed.delete(entry);
  };
}
