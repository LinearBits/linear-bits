import type { SetStateAction } from 'react';
import type { SubDocSnapshot } from '../protocol/subdocProtocol';

type SubDocMap = Record<string, SubDocSnapshot>;

/**
 * The shared panel interiors, held outside React state. They change on every
 * keystroke and every inbound patch; as provider state each change re-rendered
 * the provider and, through its context, every collab consumer. Readers
 * subscribe to the slice they render instead (useSubDocsSelector).
 */
interface SubDocStore {
  get: () => SubDocMap;
  /** Same contract as a state setter; an updater that returns its input is a no-op. */
  set: (action: SetStateAction<SubDocMap>) => void;
  subscribe: (listener: () => void) => () => void;
  /** One object for the store's lifetime whose entries always match {@link get}. */
  live: Readonly<SubDocMap>;
}

export function createSubDocStore(): SubDocStore {
  let current: SubDocMap = {};
  const live: SubDocMap = {};
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    set: (action) => {
      const next = typeof action === 'function' ? action(current) : action;
      if (next === current) return;
      current = next;
      for (const id of Object.keys(live)) {
        if (!(id in next)) Reflect.deleteProperty(live, id);
      }
      Object.assign(live, next);
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    live,
  };
}
