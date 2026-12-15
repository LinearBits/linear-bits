import { useEffect, useState, type RefObject } from 'react';

/**
 * Latches true once `ref`'s element comes within a screen of the viewport.
 *
 * One observer serves every plate on the page. Closed `<details>`, `hidden`
 * tab panels and rows far below the fold never intersect, so their pictures
 * wait until they can actually be seen. Where IntersectionObserver is missing
 * the answer is `true`: a picture is never withheld from a browser that cannot
 * be observed.
 */
const NEAR_VIEWPORT_MARGIN = '400px';

let observer: IntersectionObserver | null = null;
const onNear = new Map<Element, () => void>();

function sharedObserver(): IntersectionObserver {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const reveal = onNear.get(entry.target);
        forget(entry.target);
        reveal?.();
      }
    },
    { rootMargin: NEAR_VIEWPORT_MARGIN },
  );
  return observer;
}

/** Stops watching `node`; the observer itself goes once nothing is left to watch. */
function forget(node: Element): void {
  onNear.delete(node);
  observer?.unobserve(node);
  if (onNear.size > 0) return;
  observer?.disconnect();
  observer = null;
}

export function useNearViewport(ref: RefObject<Element | null>, eager = false): boolean {
  const [near, setNear] = useState(() => typeof IntersectionObserver === 'undefined');
  const seen = eager || near;
  useEffect(() => {
    const node = ref.current;
    if (seen || !node) return;
    onNear.set(node, () => setNear(true));
    sharedObserver().observe(node);
    return () => forget(node);
  }, [ref, seen]);
  return seen;
}
