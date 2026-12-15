/**
 * Code Echoes — cross-problem code-block recognition.
 *
 * A single solution is decomposed by {@link sectionize} into structural blocks
 * (the same bands TypeAlong paints). We fingerprint every block across the whole
 * problem corpus at build time, name the marquee ones via a curated concept
 * library, and cluster the ones that echo each other into groups. The learner
 * then sees "this swap appears in 12 problems" while typing.
 *
 * This module is the shared vocabulary for the build-time extractor
 * ({@link ../../../scripts/build-code-echoes}) and the runtime lookup
 * ({@link ../../content/echoes}). It is pure and framework-free.
 */
import type { SectionKind } from '@linearbits/typealong/typeAlongSections';

/** Granularity of an extracted block. */
type EchoLevel = 'section' | 'statement';

/** A structural block extracted from one problem's solution. */
export interface EchoBlock {
  problemId: string;
  title: string;
  difficulty: string;
  lang: string;
  /** `sectionize` kind for a section block; `'statement'` for a single line. */
  kind: SectionKind | 'statement';
  level: EchoLevel;
  /** Index of the owning `sectionize` section (used to jump/scroll there). */
  sectionIndex: number;
  /** The block's source text (trimmed). */
  snippet: string;
  /** Rename-invariant structural fingerprint hash. */
  shapeHash: string;
  /** Curated concept ids this block matches (e.g. `['swap']`). */
  concepts: string[];
  /** True for the problem's primary solution; false for a language port / variant. */
  primary: boolean;
}

/** One member of an echo group — a place a block shows up. */
export interface EchoMember {
  problemId: string;
  title: string;
  difficulty: string;
  lang: string;
  sectionIndex: number;
  snippet: string;
  level: EchoLevel;
}

/** A set of blocks that echo each other, keyed by concept or by shape. */
export interface EchoGroup {
  /** Stable key: `concept:<id>` or `shape:<hash>`. */
  key: string;
  /** Present when the group is a named concept. */
  concept?: string;
  kind: SectionKind | 'statement';
  /** Human label shown in the panel header. */
  label: string;
  members: EchoMember[];
  /** Distinct-problem count (== members after cross-problem dedupe). */
  size: number;
}

/** A named, recognisable code pattern with an optional simulation. */
export interface ConceptDef {
  id: string;
  label: string;
  /** One-line plain-English intuition, shown above the matches. */
  blurb: string;
  /** Which block-sim animation to play (see TypeAlongBlockSim). */
  simKey?: string;
}

/** Friendly label per block kind, for shape-group titles. */
export type SectionKindLabelMap = Record<SectionKind | 'statement', string>;

/** The generated artifact shape consumed at runtime. */
export interface EchoIndex {
  groups: EchoGroup[];
  /** key → index into `groups`. */
  byKey: Record<string, number>;
  concepts: ConceptDef[];
  /** Corpus stats for the panel footer / integrity checks. */
  stats: { problems: number; blocks: number; groups: number; concepts: number };
}
