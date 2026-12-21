/**
 * Tiny bridge so mosaic panel bodies can request a spine stage change without
 * importing the canvas shell.
 */

type StageNav = (stage: string) => void;

let stage: { go: StageNav; warmRun?: (() => void) | undefined } | null = null;

/** `warmRun` starts the Run stage's chunks; a control that opens Run calls it on hover. */
export function registerStudioStageNav(fn: StageNav | null, warmRun?: () => void): void {
  stage = fn && { go: fn, warmRun };
}

export function warmRunStage(): void {
  stage?.warmRun?.();
}

/** Drop `fn` only while it is still the navigator. A replacement must survive. */
export function unregisterStudioStageNav(fn: StageNav): void {
  if (stage?.go === fn) stage = null;
}

export function requestStudioStage(name: string): boolean {
  if (!stage) return false;
  stage.go(name);
  return true;
}
