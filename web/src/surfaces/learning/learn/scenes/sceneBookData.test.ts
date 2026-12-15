import { describe, expect, it } from 'vitest';
import { staticCatalog } from '@/content';
import { ARRAY_MEMORY_PROBLEM_IDS } from '@/content/memorizeArrayData';
import { SCENE_ARCHETYPES, SCENE_ARCHETYPE_FIELDS, type SceneArtSpec } from './sceneArt';
import {
  ALL_SCENE_BOOK_ENTRIES,
  SCENE_BOOK_ENTRIES,
  SCENE_BOOK_PROBLEM_IDS,
  SCENE_BOOK_TOPICS,
} from './sceneBookData';
import {
  hasSceneBookEntry,
  resolveSceneBookProblemId,
  SCENE_BOOK_PROBLEM_ALIASES,
  SCENE_BOOK_PROBLEM_INDEX,
} from './sceneBookIndex';
import { SCENE_MOTIFS } from './sceneMotifs';
import removedIllustrations from '@/content/removedIllustrations.json';
import reviewedProblemIllustrations from '@/content/reviewedProblemIllustrations.json';
import { hasFrontIllustration } from '@/content/removedIllustrations';

const DRAWN_SPECS: readonly { sampleId: string; spec: SceneArtSpec }[] =
  ALL_SCENE_BOOK_ENTRIES.flatMap((entry) =>
    entry.samples.flatMap((sample) =>
      sample.art.kind === 'drawn' ? [{ sampleId: sample.id, spec: sample.art.spec }] : [],
    ),
  );

describe('sceneBookData', () => {
  it('covers every array memory problem in canonical order', () => {
    expect(SCENE_BOOK_PROBLEM_IDS).toEqual([...ARRAY_MEMORY_PROBLEM_IDS]);
    expect(SCENE_BOOK_ENTRIES.map((entry) => entry.problem.id)).toEqual([
      ...ARRAY_MEMORY_PROBLEM_IDS,
    ]);
  });

  it('removes exactly the selected Scene Book illustrations', () => {
    const removedByProblem = new Map<string, Set<string>>();
    for (const { problemId, sceneId } of removedIllustrations.samples) {
      const ids = removedByProblem.get(problemId) ?? new Set<string>();
      ids.add(sceneId);
      removedByProblem.set(problemId, ids);
    }
    expect(removedIllustrations.samples).toHaveLength(14);
    for (const entry of ALL_SCENE_BOOK_ENTRIES) {
      const removedIds = removedByProblem.get(entry.problem.id) ?? new Set<string>();
      expect(entry.samples).toHaveLength(3 - removedIds.size);
      for (const sample of entry.samples) expect(removedIds.has(sample.id)).toBe(false);
    }
    expect(removedByProblem.size).toBe(6);
  });

  it('applies a selected front illustration to its catalog alias only', () => {
    expect(hasFrontIllustration('coin-change')).toBe(false);
    expect(hasFrontIllustration('imp-59-coin-change')).toBe(false);
    expect(hasFrontIllustration('two-sum-sorted')).toBe(true);
  });

  it('hides the mismatched front plates while retaining problem-specific fronts', () => {
    expect(reviewedProblemIllustrations.frontProblemIds).toHaveLength(38);
    expect(new Set(reviewedProblemIllustrations.frontProblemIds).size).toBe(38);
    for (const id of reviewedProblemIllustrations.frontProblemIds) {
      expect(removedIllustrations.frontProblemIds).not.toContain(id);
      expect(hasFrontIllustration(id)).toBe(false);
    }
    expect(hasFrontIllustration('imp-0-01-bfs-shortest-reach')).toBe(false);
    expect(hasFrontIllustration('word-break')).toBe(true);
    expect(hasFrontIllustration('heap-operations')).toBe(true);
    expect(hasFrontIllustration('department-salaries-core')).toBe(true);
  });

  it('encodes every required pattern object in every selectable scene', () => {
    for (const entry of ALL_SCENE_BOOK_ENTRIES) {
      expect(entry.requiredMotifIds.length).toBeGreaterThanOrEqual(3);
      for (const sample of entry.samples) {
        const encoded = new Set(sample.motifIds);
        expect(entry.requiredMotifIds.every((motifId) => encoded.has(motifId))).toBe(true);
        expect(sample.motifIds.every((motifId) => motifId in SCENE_MOTIFS)).toBe(true);
      }
    }
  });

  it('keeps every volume non-empty and free of repeated problems', () => {
    expect(SCENE_BOOK_TOPICS.length).toBeGreaterThan(0);
    const seen = new Set<string>();
    for (const topic of SCENE_BOOK_TOPICS) {
      expect(topic.entries.length, `${topic.id} volume is empty`).toBeGreaterThan(0);
      expect(topic.blurb.length, `${topic.id} blurb`).toBeGreaterThan(0);
      for (const entry of topic.entries) {
        expect(seen.has(entry.problem.id), `${entry.problem.id} appears in two volumes`).toBe(
          false,
        );
        seen.add(entry.problem.id);
        expect(entry.problem.steps.length, `${entry.problem.id} steps`).toBeGreaterThan(0);
        expect(entry.problem.pitfall.length, `${entry.problem.id} pitfall`).toBeGreaterThan(0);
        expect(entry.problem.invariant.length, `${entry.problem.id} invariant`).toBeGreaterThan(0);
      }
    }
  });

  it('keeps the lightweight link index in step with every volume', () => {
    expect([...SCENE_BOOK_PROBLEM_INDEX]).toEqual(
      ALL_SCENE_BOOK_ENTRIES.map((entry) => entry.problem.id),
    );
    expect(hasSceneBookEntry('heap-sort')).toBe(true);
    expect(hasSceneBookEntry('dijkstra')).toBe(true);
    expect(hasSceneBookEntry('climbing-stairs')).toBe(true);
    expect(hasSceneBookEntry('not-a-problem')).toBe(false);
    expect(hasSceneBookEntry(undefined)).toBe(false);
  });

  it('points every alias at a real spread it does not already own', () => {
    const entries = new Set(ALL_SCENE_BOOK_ENTRIES.map((entry) => entry.problem.id));
    for (const [catalogId, entryId] of Object.entries(SCENE_BOOK_PROBLEM_ALIASES)) {
      expect(entries.has(entryId), `${catalogId} aliases the missing ${entryId}`).toBe(true);
      expect(entries.has(catalogId), `${catalogId} is a spread, so it needs no alias`).toBe(false);
      expect(resolveSceneBookProblemId(catalogId)).toBe(entryId);
    }
    // An alias is only a redirect: the linked id resolves, the entry id is unchanged.
    expect(hasSceneBookEntry('imp-59-coin-change')).toBe(true);
    expect(resolveSceneBookProblemId('coin-change')).toBe('coin-change');
    expect(resolveSceneBookProblemId('not-a-problem')).toBeUndefined();
  });

  it('resolves every catalog item whose pluginId names a spread, and vice versa', () => {
    // `SCENE_BOOK_PROBLEM_INDEX` is deliberately a plain string list so problem
    // surfaces can link into the book without importing the catalog. That means
    // nothing keeps the two in step at runtime — an item promoted to a `*-core`
    // pluginId silently loses its Scene Book link until an alias is added here.
    const unresolved: string[] = [];
    for (const item of staticCatalog.items) {
      const pluginId = item.pluginId;
      if (!pluginId || pluginId === item.id) continue;
      const idResolves = hasSceneBookEntry(item.id);
      const pluginResolves = hasSceneBookEntry(pluginId);
      if (idResolves !== pluginResolves) {
        unresolved.push(
          idResolves
            ? `  '${pluginId}': '${item.id}', // pluginId of ${item.id}`
            : `  '${item.id}': '${pluginId}', // catalog id of ${pluginId}`,
        );
      }
    }
    expect(
      [...new Set(unresolved)].sort(),
      'add these to SCENE_BOOK_PROBLEM_ALIASES so both ids open the spread',
    ).toEqual([]);
  });

  it('uses unique scene identifiers', () => {
    const ids = ALL_SCENE_BOOK_ENTRIES.flatMap((entry) => entry.samples.map((sample) => sample.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('gives each problem three distinct pictures', () => {
    for (const entry of ALL_SCENE_BOOK_ENTRIES) {
      const fingerprints = entry.samples.map((sample) =>
        sample.art.kind === 'drawn'
          ? `${sample.art.spec.archetype}:${sample.art.spec.values.join(',')}:${sample.art.spec.caption}`
          : sample.art.src,
      );
      expect(new Set(fingerprints).size, `${entry.problem.id} repeats a picture`).toBe(
        fingerprints.length,
      );
    }
  });

  it('draws leftover tokens as labels on a rail, not bar heights', () => {
    const plates: ReadonlyArray<{ id: string; labels: readonly string[] }> = [
      { id: 'validate-parentheses-left-standing', labels: ['(', '(', '('] },
      { id: 'min-add-parentheses-openers-standing', labels: ['(', '('] },
      { id: 'infix-to-postfix-minus-empties-both', labels: ['+', '*', '-'] },
      { id: 'decode-string-repeat-then-attach', labels: ['3', '2'] },
      { id: 'calc2-plus-waits-times-folds', labels: ['3', '4'] },
      { id: 'stack-with-min-each-plate-remembers', labels: ['5·5', '3·3', '7·3', '2·2'] },
      { id: 'stack-with-min-pop-restores-it', labels: ['5·5', '3·3', '7·3'] },
      {
        id: 'prep-linked-lists-flatten-doubly-linked-list-two-descents-open',
        labels: ['3', '9'],
      },
      {
        id: 'prep-linked-lists-print-from-end-speak-coming-back',
        labels: ['1', '2', '3', '4'],
      },
    ];
    for (const plate of plates) {
      const spec = DRAWN_SPECS.find((sample) => sample.sampleId === plate.id)?.spec;
      expect(spec?.archetype, plate.id).toBe('rail');
      expect(spec?.labels, plate.id).toEqual(plate.labels);
    }
  });

  it('keeps every drawn scene inside its own lanes', () => {
    for (const { sampleId, spec } of DRAWN_SPECS) {
      const primary = spec.values.length;
      const secondary = spec.secondary?.length ?? 0;
      const inRange = (index: number, length: number) =>
        Number.isInteger(index) && index >= 0 && index < length;

      expect(SCENE_ARCHETYPES).toContain(spec.archetype);
      expect(primary, `${sampleId} needs values`).toBeGreaterThan(0);
      expect(spec.caption.length, `${sampleId} caption`).toBeGreaterThan(0);

      for (const cursor of spec.cursors ?? []) {
        const lane = cursor.lane === 'bottom' ? secondary : primary;
        expect(inRange(cursor.at, lane), `${sampleId} cursor ${cursor.label} at ${cursor.at}`).toBe(
          true,
        );
      }
      for (const mark of spec.marks ?? []) {
        expect(inRange(mark, primary), `${sampleId} mark ${mark}`).toBe(true);
      }
      // secondaryMarks address a different lane per archetype: the primary grid for the
      // row-major archetypes, EDGE pairs for `graph`, and the second lane everywhere else.
      const secondaryLane = ['grid', 'loom', 'islands', 'ladder'].includes(spec.archetype)
        ? primary
        : spec.archetype === 'graph'
          ? Math.floor(secondary / 2) // edge pairs
          : spec.archetype === 'chain'
            ? Math.max(0, primary - 1) // links between consecutive nodes
            : secondary;
      for (const mark of spec.secondaryMarks ?? []) {
        expect(inRange(mark, secondaryLane), `${sampleId} secondary mark ${mark}`).toBe(true);
      }
      for (const mark of spec.hollowMarks ?? []) {
        expect(inRange(mark, primary), `${sampleId} hollow mark ${mark}`).toBe(true);
      }
      if (spec.band?.from !== undefined || spec.band?.to !== undefined) {
        const from = spec.band?.from ?? -1;
        const to = spec.band?.to ?? -1;
        expect(inRange(from, primary), `${sampleId} band.from`).toBe(true);
        expect(inRange(to, primary), `${sampleId} band.to`).toBe(true);
        // A ring band may wrap past the seam; every other archetype reads left to right.
        if (spec.archetype !== 'ring') {
          expect(from, `${sampleId} band order`).toBeLessThanOrEqual(to);
        }
      }
      if (spec.water) {
        expect(inRange(spec.water.from, primary), `${sampleId} water.from`).toBe(true);
        expect(inRange(spec.water.to, primary), `${sampleId} water.to`).toBe(true);
        expect(spec.water.from, `${sampleId} water order`).toBeLessThanOrEqual(spec.water.to);
      }
      if (spec.labels) {
        expect(spec.labels.length, `${sampleId} labels`).toBe(primary);
      }
    }
  });

  it('never sets a spec field its archetype does not draw', () => {
    const OPTIONAL = [
      'labels',
      'secondary',
      'secondaryLabels',
      'cursors',
      'marks',
      'secondaryMarks',
      'hollowMarks',
      'water',
      'motion',
      'bandFit',
      'returnSweep',
      'twoWay',
      'focus',
    ] as const;

    for (const { sampleId, spec } of DRAWN_SPECS) {
      const drawn: readonly string[] = SCENE_ARCHETYPE_FIELDS[spec.archetype];
      for (const field of OPTIONAL) {
        if (spec[field] === undefined) continue;
        expect(drawn, `${sampleId} sets ${field}, which ${spec.archetype} never draws`).toContain(
          field,
        );
      }
      if (!spec.band) continue;
      const hasRange = spec.band.from !== undefined || spec.band.to !== undefined;
      if (hasRange) {
        expect(drawn, `${sampleId} gives ${spec.archetype} a band range it ignores`).toContain(
          'bandRange',
        );
        expect(spec.band.from, `${sampleId} band.from`).toBeTypeOf('number');
        expect(spec.band.to, `${sampleId} band.to`).toBeTypeOf('number');
      }
      if (spec.band.label !== undefined) {
        expect(drawn, `${sampleId} gives ${spec.archetype} a band label it ignores`).toContain(
          'bandLabel',
        );
      }
      expect(hasRange || spec.band.label !== undefined, `${sampleId} has an empty band`).toBe(true);
    }
  });

  it('keeps bar archetypes on non-negative magnitudes', () => {
    for (const { sampleId, spec } of DRAWN_SPECS) {
      if (!['skyline', 'stack', 'tally', 'heap'].includes(spec.archetype)) continue;
      for (const value of spec.values) {
        expect(value, `${sampleId} draws ${value} as a bar height`).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('keeps the scene vocabulary free of unused tokens', () => {
    const used = new Set<string>(
      ALL_SCENE_BOOK_ENTRIES.flatMap((entry) => [
        ...entry.requiredMotifIds,
        ...entry.samples.flatMap((sample) => sample.motifIds),
      ]),
    );
    const orphans = Object.keys(SCENE_MOTIFS).filter((motifId) => !used.has(motifId));
    expect(orphans).toEqual([]);
  });
});
