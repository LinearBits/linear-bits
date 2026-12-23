import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { isEditableTarget } from '@/lib/utils/keyboard';
import { applyStepGalleryCommand, clampStepIndex, stepGalleryCommandForKey } from './stepGallery';

/**
 * Every mounted gallery used to add its own capture-phase window listener, so a
 * problem page with a dozen galleries ran a dozen handlers per keystroke to let
 * eleven of them decide the key was not theirs. One listener serves all of them:
 * galleries register their root, and the key goes to whichever root contains the
 * event target. The listener exists only while at least one gallery is scrubable.
 */
type GalleryScrubber = {
  readonly root: RefObject<HTMLElement | null>;
  readonly scrub: (key: string) => boolean;
};

interface StepGalleryRegistry {
  scrubbers: Set<GalleryScrubber>;
  onGalleryKey: (event: KeyboardEvent) => void;
}

const STEP_GALLERY_TOKEN = createRuntimeToken<StepGalleryRegistry>('learning/step-gallery');

function rootDepth(node: Node): number {
  let depth = 0;
  for (let current: Node | null = node; current; current = current.parentNode) depth += 1;
  return depth;
}

function registryOf(runtime: AppRuntime): StepGalleryRegistry {
  return runtime.get(STEP_GALLERY_TOKEN, () => {
    const scrubbers = new Set<GalleryScrubber>();
    const onGalleryKey = (event: KeyboardEvent): void => {
      if (event.defaultPrevented) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isEditableTarget(event.target)) return;
      const target = event.target;
      if (!(target instanceof Node)) return;
      // Nested galleries both contain the target — prefer the deepest root so the
      // inner photo gallery keeps arrow keys when mounted inside a scene stepper.
      let best: GalleryScrubber | null = null;
      let bestDepth = -1;
      for (const scrubber of scrubbers) {
        const root = scrubber.root.current;
        if (!root || !root.contains(target)) continue;
        const depth = rootDepth(root);
        if (depth < bestDepth) continue;
        best = scrubber;
        bestDepth = depth;
      }
      if (!best) return;
      if (!best.scrub(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
    };
    return { scrubbers, onGalleryKey };
  });
}

function registerScrubber(runtime: AppRuntime, scrubber: GalleryScrubber): () => void {
  const { scrubbers, onGalleryKey } = registryOf(runtime);
  // The listener is attached exactly while some gallery is registered. Capture
  // phase so React Flow / canvas node-nudge never see arrow keys that belong to
  // a gallery — their own handlers also run at window level.
  if (scrubbers.size === 0) window.addEventListener('keydown', onGalleryKey, true);
  scrubbers.add(scrubber);
  return () => {
    if (!scrubbers.delete(scrubber)) return;
    if (scrubbers.size === 0) window.removeEventListener('keydown', onGalleryKey, true);
  };
}

/** Single-photo step gallery with keyboard scrubbing. */
export function useStepGallery(
  total: number,
  onUserIndex?: (next: number) => void,
): {
  readonly rootRef: RefObject<HTMLElement | null>;
  readonly index: number;
  readonly setIndex: (next: number) => void;
  readonly rangeLabel: string;
} {
  const runtime = useAppRuntime();
  const rootRef = useRef<HTMLElement>(null);
  const onUserIndexRef = useRef(onUserIndex);
  onUserIndexRef.current = onUserIndex;
  const [index, setIndex] = useState(0);
  // Read by the key handler so the user-index side effect runs outside a state
  // updater (updaters run twice under StrictMode).
  const indexRef = useRef(index);
  indexRef.current = index;
  const setClampedIndex = useCallback(
    (next: number) => setIndex(clampStepIndex(next, total)),
    [total],
  );

  useEffect(() => {
    setIndex((current) => clampStepIndex(current, total));
  }, [total]);

  // Only the gallery holding focus scrubs. A gallery-agnostic listener made every
  // mounted gallery step on one keypress, and swallowed arrow keys app-wide (canvas
  // transport, tree navigation, editor caret) for as long as any gallery existed.
  useEffect(() => {
    if (total <= 1) return;
    return registerScrubber(runtime, {
      root: rootRef,
      scrub: (key) => {
        const command = stepGalleryCommandForKey(key);
        if (!command) return false;
        const current = indexRef.current;
        const next = applyStepGalleryCommand(current, total, command);
        if (next !== current) {
          indexRef.current = next;
          setIndex(next);
          onUserIndexRef.current?.(next);
        }
        return true;
      },
    });
  }, [runtime, total]);

  return {
    rootRef,
    index,
    setIndex: setClampedIndex,
    rangeLabel: total === 0 ? '0 / 0' : `${index + 1} / ${total}`,
  };
}
