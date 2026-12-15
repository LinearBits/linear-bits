import { describe, expect, it } from 'vitest';
import {
  validateRunnerCasePropagation,
  validateRunnerCases,
} from '../../scripts/runner-case-validation.mts';

describe('runner case build validation', () => {
  it('accepts every supported comparator with aligned JSON fixtures', () => {
    expect(
      validateRunnerCases(
        ['a', 'b', 'c', 'd'],
        [
          { id: 'exact', inputId: 'a', comparator: { kind: 'exact', expected: false } },
          { id: 'unordered', inputId: 'b', comparator: { kind: 'unordered', expected: [2, 1] } },
          { id: 'multi', inputId: 'c', comparator: { kind: 'one-of', options: ['x', 'y'] } },
          {
            id: 'predicate',
            inputId: 'd',
            comparator: { kind: 'predicate', predicate: 'non-empty' },
          },
        ],
      ),
    ).toEqual([]);
  });

  it('rejects duplicate ids, ambiguous input mappings, and missing inputs', () => {
    const errors = validateRunnerCases(
      ['a'],
      [
        { id: 'same', inputId: 'a', comparator: { kind: 'exact', expected: 1 } },
        { id: 'same', inputId: 'a', comparator: { kind: 'exact', expected: 2 } },
        { id: 'missing', inputId: 'z', comparator: { kind: 'exact', expected: 3 } },
      ],
    ).join('\n');

    expect(errors).toMatch(/id duplicates/);
    expect(errors).toMatch(/duplicates the runner mapping/);
    expect(errors).toMatch(/found 0/);
  });

  it('rejects unsafe JSON and malformed comparator policies', () => {
    const errors = validateRunnerCases(
      ['a', 'b', 'c'],
      [
        { id: 'nan', inputId: 'a', comparator: { kind: 'exact', expected: Number.NaN } },
        { id: 'empty', inputId: 'b', comparator: { kind: 'one-of', options: [] } },
        { id: 'predicate', inputId: 'c', comparator: { kind: 'predicate', predicate: 'custom' } },
      ],
    ).join('\n');

    expect(errors).toMatch(/must be finite/);
    expect(errors).toMatch(/non-empty array/);
    expect(errors).toMatch(/unsupported predicate/);
  });

  it('rejects generated cases that are missing or stale in app-read problem briefs', () => {
    const generated = {
      current: [{ id: 'a', inputId: 'a', comparator: { kind: 'exact' as const, expected: 1 } }],
      missing: [{ id: 'b', inputId: 'b', comparator: { kind: 'exact' as const, expected: 2 } }],
    };
    const appBriefs = {
      current: {
        runnerCases: [
          { id: 'a', inputId: 'a', comparator: { kind: 'exact' as const, expected: 0 } },
        ],
      },
    };

    expect(validateRunnerCasePropagation(generated, appBriefs)).toEqual([
      'current: app-read problem briefs contain stale runner cases',
      'missing: generated runner cases are missing from app-read problem briefs',
    ]);
  });

  it('accepts a byte-equivalent app-read copy of generated cases', () => {
    const cases = [
      { id: 'a', inputId: 'a', comparator: { kind: 'exact' as const, expected: [1, 2] } },
    ];
    expect(validateRunnerCasePropagation({ p: cases }, { p: { runnerCases: [...cases] } })).toEqual(
      [],
    );
  });
});
