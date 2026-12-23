import { useEffect, useState, type RefObject } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';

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

interface NearViewportRegistry {
  observer: IntersectionObserver | null;
  onNear: Map<Element, () => void>;
}

const NEAR_VIEWPORT_TOKEN = createRuntimeToken<NearViewportRegistry>('learning/near-viewport');

function registryOf(runtime: AppRuntime): NearViewportRegistry {
  return runtime.get(NEAR_VIEWPORT_TOKEN, () => ({
    observer: null,
    onNear: new Map<Element, () => void>(),
  }));
}

function sharedObserver(registry: NearViewportRegistry): IntersectionObserver {
  registry.observer ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const reveal = registry.onNear.get(entry.target);
        forget(registry, entry.target);
        reveal?.();
      }
    },
    { rootMargin: NEAR_VIEWPORT_MARGIN },
  );
  return registry.observer;
}

/** Stops watching `node`; the observer itself goes once nothing is left to watch. */
function forget(registry: NearViewportRegistry, node: Element): void {
  registry.onNear.delete(node);
  registry.observer?.unobserve(node);
  if (registry.onNear.size > 0) return;
  registry.observer?.disconnect();
  registry.observer = null;
}

export function useNearViewport(ref: RefObject<Element | null>, eager = false): boolean {
  const runtime = useAppRuntime();
  const [near, setNear] = useState(() => typeof IntersectionObserver === 'undefined');
  const seen = eager || near;
  useEffect(() => {
    const node = ref.current;
    if (seen || !node) return;
    const registry = registryOf(runtime);
    registry.onNear.set(node, () => setNear(true));
    sharedObserver(registry).observe(node);
    return () => forget(registry, node);
  }, [ref, runtime, seen]);
  return seen;
}
