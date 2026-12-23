import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';

/**
 * Tiny bridge so mosaic panel bodies can request a spine stage change without
 * importing the canvas shell.
 */

type StageNav = (stage: string) => void;

interface StudioStageNavState {
  stage: { go: StageNav; warmRun?: (() => void) | undefined } | null;
}

const STUDIO_STAGE_NAV_TOKEN = createRuntimeToken<StudioStageNavState>('learning/studioStageNav');

function navState(runtime: AppRuntime): StudioStageNavState {
  return runtime.get(STUDIO_STAGE_NAV_TOKEN, () => ({ stage: null }));
}

/** `warmRun` starts the Run stage's chunks; a control that opens Run calls it on hover. */
export function registerStudioStageNav(
  runtime: AppRuntime,
  fn: StageNav | null,
  warmRun?: () => void,
): void {
  navState(runtime).stage = fn && { go: fn, warmRun };
}

export function warmRunStage(runtime: AppRuntime): void {
  navState(runtime).stage?.warmRun?.();
}

/** Drop `fn` only while it is still the navigator. A replacement must survive. */
export function unregisterStudioStageNav(runtime: AppRuntime, fn: StageNav): void {
  const state = navState(runtime);
  if (state.stage?.go === fn) state.stage = null;
}

export function requestStudioStage(runtime: AppRuntime, name: string): boolean {
  const { stage } = navState(runtime);
  if (!stage) return false;
  stage.go(name);
  return true;
}
