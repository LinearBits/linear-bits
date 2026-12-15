import { SPINE_ORDER } from '@/lib/canvas/studioTabs';

/** Spine stages that own the full band — no Brief sibling column. */
const FULL_PAGE_STAGES = new Set(['overview', 'run']);

export interface StudioSideSlot {
  id: string;
  kind: string;
}

/** The problem column beside the stage hero: always the Brief. */
export const STUDIO_SIDE_SLOT: StudioSideSlot = { id: 'problem', kind: 'problem' };

/**
 * Whether a Brief column sits beside the stage hero.
 * Understand / Run are full-page — no side column on the spine.
 */
export function showSideSlot(activeStage: string): boolean {
  if (FULL_PAGE_STAGES.has(activeStage)) return false;
  return (SPINE_ORDER as readonly string[]).includes(activeStage);
}

/**
 * Mosaic panel to collapse when entering a stage, or null to expand everything.
 * Full-page stages have no side column to rail.
 */
export function collapsedIdForStage(_activeStage: string): string | null {
  return null;
}

/**
 * True when the problem Brief node is on-canvas and expanded — it then hosts
 * Fit / Reset / Unlock. Stage spine lives in the book masthead (Understand) or
 * float rail (later stages); catalog pager sits on the studio top bar.
 */
export function problemBriefHostsChrome(opts: {
  activeStage: string;
  hiddenIds: ReadonlySet<string>;
  collapsedId: string | null;
  maximizedId: string | null;
}): boolean {
  return (
    showSideSlot(opts.activeStage) &&
    !opts.hiddenIds.has('problem') &&
    opts.collapsedId !== 'problem' &&
    (!opts.maximizedId || opts.maximizedId === 'problem')
  );
}
