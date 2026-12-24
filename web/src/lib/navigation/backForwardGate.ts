const TRAVERSE_EVENT = 'linearbits:back-forward';

/**
 * Lets a view with unsaved edits hold the browser's Back and Forward.
 *
 * Chrome runs `popstate` listeners on `window` in the order they were added and
 * ignores `capture` there, so a guard added by a view would run after the router
 * has already left that view. `main.tsx` installs this listener before any other.
 */
export function installBackForwardGate(): () => void {
  const onPopState = (event: PopStateEvent) => {
    const ask = new Event(TRAVERSE_EVENT, { cancelable: true });
    window.dispatchEvent(ask);
    if (ask.defaultPrevented) event.stopImmediatePropagation();
  };
  window.addEventListener('popstate', onPopState);
  return () => window.removeEventListener('popstate', onPopState);
}

/** Runs `hold` on every Back/Forward. Returning true hides that step from the app. */
export function onBackForward(hold: () => boolean): () => void {
  const onTraverse = (event: Event) => {
    if (hold()) event.preventDefault();
  };
  window.addEventListener(TRAVERSE_EVENT, onTraverse);
  return () => window.removeEventListener(TRAVERSE_EVENT, onTraverse);
}
