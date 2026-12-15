/**
 * Workspace surface stylesheets.
 *
 * `learn-studio.css` must load through a dynamic `import()` so Vite's preload
 * helper injects a real `<link rel="stylesheet">`. A static side-effect import
 * on Workspace is elided when the same file is also attributed to the
 * LearnDashboard chunk — cold `/learn/studio` then boots with no gallery layout
 * CSS (rail + cards collapse on top of each other).
 */

import { memoizeCssImport } from './memoizeCssImport';
export { memoizeCssImport };

export async function retryCssImport(
  load: () => Promise<unknown>,
  { attempts = 3, retryDelayMs = 250 }: { attempts?: number; retryDelayMs?: number } = {},
): Promise<unknown> {
  const boundedAttempts = Number.isFinite(attempts)
    ? Math.max(1, Math.min(3, Math.floor(attempts)))
    : 3;
  let lastError: unknown;
  for (let attempt = 1; attempt <= boundedAttempts; attempt += 1) {
    try {
      return await load();
    } catch (error) {
      lastError = error;
      if (attempt < boundedAttempts && retryDelayMs > 0) {
        await new Promise((resolve) => window.setTimeout(resolve, retryDelayMs));
      }
    }
  }
  throw lastError;
}

/** Hub chrome + gallery / browse layout — needed on every Workspace mount. */
export const ensureLearnStudioCssLoaded = memoizeCssImport(() => import('./learn-studio.css'));

/**
 * Guided-typing tutor surface — split out of learn-studio.css (it was ~46% of that
 * file, unused on every route that doesn't render a TypeAlong session, including the
 * plain dashboard). Loaded once RunStudioWorkspace actually renders guided typing.
 */
export const ensureTypeAlongCssLoaded = memoizeCssImport(() => import('./typealong.css'));

/**
 * React Flow's own stylesheet, alone.
 *
 * Surfaces that host a bare flow (the memory-alphabet peg boards) need this and
 * nothing else; a static side-effect import would be elided by Vite whenever the
 * same file is attributed to another chunk, which is exactly how a canvas boots
 * with no pane/viewport styles at all.
 */
export const ensureReactFlowCssLoaded = memoizeCssImport(
  () => import('@xyflow/react/dist/style.css'),
);

export function ensureReactFlowCssLoadedWithRetry(): Promise<unknown> {
  return retryCssImport(ensureReactFlowCssLoaded);
}

/** React Flow + course-map canvas styles — needed once a problem/canvas mounts. */
export const ensureCanvasFlowCssLoaded = memoizeCssImport(() =>
  Promise.all([ensureReactFlowCssLoaded(), import('./course-canvas.css')]),
);

/** Reassemble / assemble-game drills — loaded with Build/Assemble surfaces. */
export const ensureAssembleCssLoaded = memoizeCssImport(() =>
  Promise.all([
    import('@linearbits/code-puzzle/reassemble-puzzle.css'),
    import('./assemble-games.css'),
  ]),
);

/** Idempotent: warm every deferred workspace surface stylesheet. */
export function ensureWorkspaceSurfaceCssLoaded(): Promise<unknown[]> {
  return Promise.all([
    ensureLearnStudioCssLoaded(),
    ensureCanvasFlowCssLoaded(),
    ensureAssembleCssLoaded(),
    ensureTypeAlongCssLoaded(),
  ]);
}
