import {
  getArrayMemoryProblem,
  type ArrayMemoryProblem,
  type ArrayMemoryProblemId,
} from '@/content/memorizeArrayData';
import type { SceneReactionId } from '@/store/persistence/scenePreferences';
import type { SceneArtSpec } from './sceneArt';
import type { SceneMotifId } from './sceneMotifs';
import type { SceneTopicId } from './sceneTopicIds';

export type { SceneTopicId } from './sceneTopicIds';

/**
 * Scene artwork is either a painted raster plate or a code-drawn archetype.
 * Painted plates resolve from the catalog CDN (`learn-scenes/…` via
 * `learnSceneUrl`); drawn scenes are specs rendered by `SceneArt`, so a new
 * scene never blocks on new artwork.
 */
export type SceneArt =
  | {
      kind: 'image';
      src: string;
      overlay?: {
        cue: string;
        input?: readonly number[];
        inputLabel?: string;
        apparatusLabel?: { text: string; x: number; y: number };
        cornerLabel?: string;
      };
    }
  | { kind: 'drawn'; spec: SceneArtSpec };

export type SceneSample = {
  id: string;
  title: string;
  trigger: string;
  story: string;
  art: SceneArt;
  motifIds: readonly SceneMotifId[];
  /** Net community reaction score weighted across learner reactions. */
  reactionScore?: number;
  /** Per-reaction community counts for this sample. */
  reactionCounts?: Partial<Record<SceneReactionId, number>>;
  /**
   * The server withheld this plate: only `id` and `title` are real, and
   * `trigger`, `story`, `art` and `motifIds` are empty placeholders the reader
   * must never be shown as content.
   *
   * A member reads the first plate of each problem and sees the rest as locked;
   * a visitor sees every plate locked. The title is deliberately kept — "Scene
   * 02: the collapsing rail" is the hook, and a nameless grey box sells
   * nothing. Renderers must branch on this rather than on empty prose, which
   * a genuinely terse authored scene could also produce.
   */
  locked?: true;
};

/**
 * Authored entries may have no samples after illustration removal. The server
 * omits entries with no active samples from learner responses.
 */
export type SceneSamples = readonly SceneSample[];

/**
 * What a leaf needs from a problem, whichever memory palace it comes from.
 * `ArrayMemoryProblem` satisfies this structurally; DP and graph records are
 * adapted onto it, so one book renders every topic.
 */
export type SceneProblem = {
  id: string;
  /** Groups facing pages — a spread never straddles two families. */
  family: string;
  title: string;
  invariant: string;
  steps: readonly string[];
  mnemonic: string;
  pitfall: string;
  edgeCases: readonly string[];
  timeComplexity: string;
  spaceComplexity: string;
  /** Catalog item to open, when it differs from the memory-palace id. */
  studioItemId?: string;
  /**
   * The server withheld the recall method: `invariant`, `steps`, `mnemonic`,
   * `pitfall`, `edgeCases` and both complexities are empty placeholders.
   *
   * Set only for a reader with no readable plate at all. The notes are
   * per-problem rather than per-plate, so they travel with the allowance —
   * serving the worked method next to a locked picture of it would make the
   * lock decorative. `family` and `title` survive, as does the entry's
   * `method` chip: naming the technique is the hook.
   */
  locked?: true;
  /**
   * Set when the catalog ships no item for this problem at all. A memory palace
   * may teach a problem the courses never picked up, and an unresolvable
   * `?item=` does not fail loudly — the workspace quietly opens something else —
   * so the leaf drops its "Open problem" link rather than mislanding the reader.
   */
  uncataloged?: true;
};

export type SceneBookEntry = {
  problem: SceneProblem;
  /** Operator-selected opening illustration; a Pro member's personal pin takes precedence. */
  platformDefaultSceneId?: string;
  eyebrow: string;
  method: string;
  accent: 'amber' | 'ice';
  requiredMotifIds: readonly SceneMotifId[];
  samples: SceneSamples;
};

export type SceneBookTopic = {
  id: SceneTopicId;
  title: string;
  /** One line under the masthead while this topic is open. */
  blurb: string;
  entries: readonly SceneBookEntry[];
};

export function requireMemoryProblem(id: ArrayMemoryProblemId): ArrayMemoryProblem {
  const problem = getArrayMemoryProblem(id);
  if (!problem) throw new Error(`Scene Book problem is missing: ${id}`);
  return problem;
}

/** Shorthand for a code-drawn scene plate. */
export function drawn(spec: SceneArtSpec): SceneArt {
  return { kind: 'drawn', spec };
}
