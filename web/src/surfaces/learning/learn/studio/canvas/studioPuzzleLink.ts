import { STUDIO_SIDE_SLOT, showSideSlot, type StudioSideSlot } from './studioSideSlot';

export interface SpinePuzzleLinkInput {
  activeStage: string;
  hiddenIds: ReadonlySet<string>;
  collapsedId: string | null;
  maximizedId: string | null;
  sideSlot?: StudioSideSlot;
}

export type SpinePuzzleLink =
  | { linked: true; sideId: string; sideKind: string }
  | { linked: false; sideId: string | null; sideKind: string | null };

/**
 * Whether the Brief ↔ hero jigsaw seam should be active for this stage.
 * Full-page spine stages (Understand / Run / Quiz) skip the seam. Off-spine
 * stages that still host a side column link when side + hero are expanded.
 */
export function spinePuzzleLink(input: SpinePuzzleLinkInput): SpinePuzzleLink {
  if (!showSideSlot(input.activeStage)) {
    return { linked: false, sideId: null, sideKind: null };
  }
  const { id: sideId, kind: sideKind } = input.sideSlot ?? STUDIO_SIDE_SLOT;
  if (sideKind !== 'problem') {
    return { linked: false, sideId, sideKind };
  }
  if (input.hiddenIds.has(sideId)) {
    return { linked: false, sideId, sideKind };
  }
  if (input.collapsedId === sideId || input.collapsedId === 'workspace') {
    return { linked: false, sideId, sideKind };
  }
  if (input.maximizedId) {
    return { linked: false, sideId, sideKind };
  }
  return { linked: true, sideId, sideKind };
}
