/**
 * Plan-mutation notification. The Plans surface refreshes its own list after a
 * create/delete, but outside chrome (the global sidebar) holds an independent
 * copy — without this it keeps listing deleted plans and misses new ones.
 * Notified from the repository wrappers so every mutation call site is covered.
 */

const listeners = new Set<() => void>();

export function notifyPlansChanged(): void {
  for (const listener of [...listeners]) listener();
}

export function subscribePlansChanged(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
