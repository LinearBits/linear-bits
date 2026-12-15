/**
 * Cluster extracted blocks into echo groups.
 *
 * Two clustering axes, matching the hybrid design:
 *  - **concept** — every block that matched a named concept (swap, mid, …) joins
 *    that concept's group. Precise and human-labelled.
 *  - **shape** — section-level blocks with an identical structural fingerprint
 *    join a shape group, catching repeated idioms the concept library hasn't
 *    named yet.
 *
 * A group is only kept when it spans **≥2 distinct problems** — a pattern that
 * appears once isn't an echo. Members are deduped to one row per problem. Pure.
 */
import { CONCEPTS } from './concepts';
import { tokenCount } from './fingerprint';
import type { EchoBlock, EchoGroup, EchoIndex, EchoMember, SectionKindLabelMap } from './types';

/**
 * A shape group only forms from substantial section blocks — a single trivial
 * idiom like `n := len(nums)` isn't a meaningful "echo" and just adds noise.
 */
const MIN_SHAPE_TOKENS = 12;

/** Prefer the precise statement match, then the primary solution, as the row. */
function betterMember(a: EchoBlock, b: EchoBlock): EchoBlock {
  if (a.level !== b.level) return a.level === 'statement' ? a : b;
  if (a.primary !== b.primary) return a.primary ? a : b;
  return a;
}

function toMember(b: EchoBlock): EchoMember {
  return {
    problemId: b.problemId,
    title: b.title,
    difficulty: b.difficulty,
    lang: b.lang,
    sectionIndex: b.sectionIndex,
    snippet: b.snippet,
    level: b.level,
  };
}

const DIFFICULTY_RANK: Record<string, number> = { Easy: 0, Medium: 1, Hard: 2 };

function sortMembers(members: EchoMember[]): EchoMember[] {
  return members.sort(
    (a, b) =>
      (DIFFICULTY_RANK[a.difficulty] ?? 1) - (DIFFICULTY_RANK[b.difficulty] ?? 1) ||
      a.title.localeCompare(b.title),
  );
}

/** One row per problem — keeps the most precise block for that problem. */
function dedupeByProblem(blocks: EchoBlock[]): EchoMember[] {
  const best = new Map<string, EchoBlock>();
  for (const b of blocks) {
    const cur = best.get(b.problemId);
    best.set(b.problemId, cur ? betterMember(cur, b) : b);
  }
  return sortMembers([...best.values()].map(toMember));
}

const KIND_LABEL: SectionKindLabelMap = {
  signature: 'signature',
  guard: 'guard',
  setup: 'setup',
  build: 'build',
  loop: 'loop',
  traverse: 'traversal',
  branch: 'branch',
  return: 'return',
  update: 'update',
  block: 'block',
  statement: 'statement',
};

export function buildEchoIndex(blocks: EchoBlock[], problemCount: number): EchoIndex {
  const byConcept = new Map<string, EchoBlock[]>();
  const byShape = new Map<string, EchoBlock[]>();

  for (const b of blocks) {
    for (const c of b.concepts) {
      const arr = byConcept.get(c) ?? [];
      arr.push(b);
      byConcept.set(c, arr);
    }
    // Only substantial section-level blocks feed shape clustering (statement
    // shapes are noisy, and trivial one-liners aren't meaningful echoes — their
    // precise idioms are already covered by the concept axis).
    if (b.level === 'section' && tokenCount(b.snippet, b.lang) >= MIN_SHAPE_TOKENS) {
      const arr = byShape.get(b.shapeHash) ?? [];
      arr.push(b);
      byShape.set(b.shapeHash, arr);
    }
  }

  const groups: EchoGroup[] = [];

  // Concept groups, in the concept library's declared order.
  for (const def of CONCEPTS) {
    const bs = byConcept.get(def.id);
    if (!bs) continue;
    const members = dedupeByProblem(bs);
    if (members.length < 2) continue;
    groups.push({
      key: `concept:${def.id}`,
      concept: def.id,
      kind: bs[0]!.kind,
      label: def.label,
      members,
      size: members.length,
    });
  }

  // Shape groups — repeated structure not already named by a concept.
  for (const [hash, bs] of byShape) {
    const members = dedupeByProblem(bs);
    if (members.length < 2) continue;
    // Skip a shape group only when all its blocks SHARE a concept — then a named
    // concept group already unites the same problems (and survives, since it has
    // ≥2 problems too). Blocks with *disjoint* concepts keep their structural
    // echo, which no single concept group would otherwise capture.
    let shared = bs[0]?.concepts ?? [];
    for (let i = 1; i < bs.length && shared.length > 0; i++) {
      const bSet = new Set(bs[i]!.concepts);
      shared = shared.filter((c) => bSet.has(c));
    }
    if (shared.length > 0) continue;
    const kind = bs[0]!.kind;
    groups.push({
      key: `shape:${hash}`,
      kind,
      label: `Repeated ${KIND_LABEL[kind] ?? 'block'}`,
      members,
      size: members.length,
    });
  }

  // Concept groups first (both sorted by reach), shape groups after.
  groups.sort((a, b) => {
    const ca = a.concept ? 0 : 1;
    const cb = b.concept ? 0 : 1;
    return ca - cb || b.size - a.size;
  });

  const byKey: Record<string, number> = {};
  groups.forEach((g, i) => {
    byKey[g.key] = i;
  });

  const usedConcepts = new Set(groups.filter((g) => g.concept).map((g) => g.concept!));

  return {
    groups,
    byKey,
    concepts: CONCEPTS.filter((c) => usedConcepts.has(c.id)),
    stats: {
      problems: problemCount,
      blocks: blocks.length,
      groups: groups.length,
      concepts: usedConcepts.size,
    },
  };
}
