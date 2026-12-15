import type { PublishedProblemRoomMetadata } from './publishedProblemRoomMetadata';

/**
 * Every memory room a problem can be filed under. Shared by the student house,
 * the problem dialog, and Admin's room desk so those surfaces cannot drift on
 * the shape of a door.
 */
type ProblemMemoryRoomKind = 'problem' | 'technique' | 'structure';

export type ProblemMemoryRoom = Readonly<{
  /** Stable id, persisted as the learner's pick for this problem. */
  id: string;
  /** Publication default marker; the pager opens first unless the learner chose a room. */
  isDefault?: boolean;
  kind: ProblemMemoryRoomKind;
  /** Registry scene id, or `problem` for the problem's own painting. */
  sceneId: string;
  /** Room name — the header line. */
  name: string;
  /** Which painting of that room this is, when it is not the original. */
  variant: string | null;
  /** The solution method encoded by this room; absent means the reference method. */
  approachId?: string;
  /** This local painting supplies its own scene cues without a room payload. */
  authoredScene?: boolean;
  illustrationOverlay?: {
    cue: string;
    input?: readonly number[];
    apparatusLabel?: { text: string; x: number; y: number };
    cornerLabel?: string;
  };
  /** One line naming what the room encodes. */
  blurb: string;
  /** Stable catalog key used by authored room decoders and annotations. */
  imageLogicalPath: string;
  /** Immutable published asset revision. */
  imageAssetKey: string;
  imageWidth: number | null;
  imageHeight: number | null;
  imageUrl: string;
  gifUrl: string | null;
  videoUrl: string | null;
  /** Semantic publication metadata used by the decoder and catalog fallback. */
  metadata?: PublishedProblemRoomMetadata | null;
}>;
