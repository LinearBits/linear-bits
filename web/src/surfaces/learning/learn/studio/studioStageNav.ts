/**
 * Tiny bridge so mosaic panel bodies can request a spine stage change without
 * importing the canvas shell.
 */

type StageNav = (stage: string) => void;

let nav: StageNav | null = null;

export function registerStudioStageNav(fn: StageNav | null): void {
  nav = fn;
}

/** Drop `fn` only while it is still the navigator. A replacement must survive. */
export function unregisterStudioStageNav(fn: StageNav): void {
  if (nav === fn) nav = null;
}

export function requestStudioStage(stage: string): boolean {
  if (!nav) return false;
  nav(stage);
  return true;
}
