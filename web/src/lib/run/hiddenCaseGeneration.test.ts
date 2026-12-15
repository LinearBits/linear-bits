import { describe, expect, it } from 'vitest';
import {
  constrainProblemInput,
  generateInput,
  problemScalarLimit,
  inputMagnitude,
  mineOutputShape,
  mineSchema,
  outputFitsShape,
  satisfiesSchema,
  seededRng,
  withTreeSlotSelectors,
  type GenerationMode,
} from '../../../scripts/hidden-case-generation';

const MODES: GenerationMode[] = ['random', 'edge-small', 'edge-duplicates', 'edge-extremes'];

describe('hidden judge case generation', () => {
  it('joins records by the full student key without changing grades or student order', () => {
    const students = [
      { ID: 7, Name: 'One' },
      { ID: 7, Name: 'Two' },
    ];
    const grades = [{ Student: { ID: 4, Name: 'Other' }, Grade: 0 }];
    const result = constrainProblemInput(
      'prep-hash-maps-object-as-key',
      { students, grades },
      seededRng('test', 'join'),
    ) as { students: typeof students; grades: typeof grades };
    expect(result.students).toEqual(students);
    expect(students).toContainEqual(result.grades[0]!.Student);
    expect(result.grades[0]!.Grade).toBe(0);
    expect(grades[0]!.Student.ID).toBe(4);
  });

  it('generates a single path, a singleton among pairs and legal cinema coordinates', () => {
    const rng = seededRng('test', 'domain');
    for (let run = 0; run < 20; run++) {
      const path = constrainProblemInput(
        'prep-hash-maps-sort-pairs',
        {
          pairs: [
            ['a', 'b'],
            ['c', 'a'],
            ['b', 'a'],
            ['b', 'd'],
          ],
        },
        rng,
      ) as { pairs: [string, string][] };
      const edges = new Map(path.pairs);
      expect(edges.size).toBe(3);
      const targets = new Set(edges.values());
      let node = [...edges.keys()].find((key) => !targets.has(key));
      const visited = new Set<string>();
      while (node && !visited.has(node)) {
        visited.add(node);
        node = edges.get(node);
      }
      expect(visited.size).toBe(4);
      expect(node).toBeUndefined();
      const { nums } = constrainProblemInput(
        'prep-math-find-single-number',
        {
          nums: [1, 2, 3, 1, 1],
        },
        rng,
      ) as { nums: number[] };
      expect([...new Set(nums)].map((n) => nums.filter((v) => n === v).length).sort()).toEqual([
        1, 2, 2,
      ]);
      const { reservedSeats } = constrainProblemInput(
        'prep-math-cinema-seat-allocation',
        {
          n: 4,
          reservedSeats: [
            [7, 22],
            [25, 81],
          ],
        },
        rng,
      ) as { reservedSeats: [number, number][] };
      for (const [row, seat] of reservedSeats) {
        expect(row >= 1 && row <= 4 && seat >= 1 && seat <= 10).toBe(true);
      }
    }
  });

  it('bounds widened integer fields to their problem domains', () => {
    expect(problemScalarLimit('prep-math-integer-to-english-words', 'num')).toBe(2 ** 31 - 1);
    expect(problemScalarLimit('prep-math-next-greater-element-iii', 'n')).toBe(2 ** 31 - 1);
    expect(problemScalarLimit('prep-math-minimum-cost-to-set-cooking-time', 'startAt')).toBe(9);
    expect(problemScalarLimit('prep-math-minimum-cost-to-set-cooking-time', 'targetSeconds')).toBe(
      6039,
    );
    expect(problemScalarLimit('unrelated', 'n')).toBe(Infinity);
  });

  it('is deterministic per seed and label, and differs across them', () => {
    const draw = (seed: string, label: string) => {
      const rng = seededRng(seed, label);
      return Array.from({ length: 8 }, () => rng.int(0, 1_000_000));
    };
    expect(draw('secret', 'p')).toEqual(draw('secret', 'p'));
    expect(draw('secret', 'p')).not.toEqual(draw('secret', 'q'));
    expect(draw('other', 'p')).not.toEqual(draw('secret', 'p'));
  });

  it('keeps every invariant the samples share, in every family', () => {
    const samples = [
      { values: [1, 3, 5, 9, 12], target: 5 },
      { values: [2, 4, 8, 16], target: 7 },
      { values: [-3, 0, 4, 10, 11, 20], target: 0 },
    ];
    const schema = mineSchema(samples);
    expect(schema.kind).toBe('object');
    if (schema.kind !== 'object') return;
    const values = schema.fields.values!;
    expect(values.kind === 'array' && values.order).toBe('strict-asc');
    const rng = seededRng('seed', 'binary-search');
    for (const mode of MODES) {
      for (let index = 0; index < 20; index += 1) {
        const input = generateInput(schema, rng, { mode, largeLength: 0 });
        expect(satisfiesSchema(schema, input)).toBe(true);
      }
    }
    const large = generateInput(schema, rng, { mode: 'large', largeLength: 1_000 });
    expect(satisfiesSchema(schema, large, true)).toBe(true);
    expect(inputMagnitude(large)).toBeGreaterThanOrEqual(1_000);
  });

  it('keeps level-order trees valid and selectors on non-null slots', () => {
    const samples = [
      { tree: [3, 5, 1, 6, 2, 0, 8, null, null, 7, 4], p: 1, q: 2 },
      { tree: [1, 2, null, 3], p: 0, q: 3 },
    ];
    const schema = withTreeSlotSelectors(mineSchema(samples));
    const rng = seededRng('seed', 'lca');
    for (let index = 0; index < 30; index += 1) {
      const input = generateInput(schema, rng, { mode: 'random', largeLength: 0 }) as {
        tree: Array<number | null>;
        p: number;
        q: number;
      };
      expect(input.tree[0]).not.toBeNull();
      expect(input.tree[input.p]).not.toBeNull();
      expect(input.tree[input.q]).not.toBeNull();
      expect(satisfiesSchema(schema, input)).toBe(true);
    }
  });

  it('rejects an answer outside the shape every sample answer has', () => {
    const shape = mineOutputShape([3, 0, 12]);
    expect(outputFitsShape(shape, 7)).toBe(true);
    expect(outputFitsShape(shape, -1)).toBe(false);
    expect(outputFitsShape(shape, 'x')).toBe(false);
  });
});
