/**
 * Plan-mutation notification. The Plans surface refreshes its own list after a
 * create/delete, but outside chrome (the global sidebar) holds an independent
 * copy — without this it keeps listing deleted plans and misses new ones.
 * Notified from the repository wrappers so every mutation call site is covered.
 */

const PLANS_CHANGED_EVENT = 'linearbits:plans-changed';

export function notifyPlansChanged(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(PLANS_CHANGED_EVENT));
}

export function subscribePlansChanged(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => listener();
  window.addEventListener(PLANS_CHANGED_EVENT, handler);
  return () => {
    window.removeEventListener(PLANS_CHANGED_EVENT, handler);
  };
}
