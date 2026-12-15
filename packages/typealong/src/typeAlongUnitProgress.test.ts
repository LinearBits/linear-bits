import { beforeEach, describe, expect, it, vi } from 'vitest';

const engine = vi.hoisted(() => ({ calls: 0 }));

vi.mock('./typeAlongEngine', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./typeAlongEngine')>();
  return {
    ...actual,
    meaningfulLength: (...args: Parameters<typeof actual.meaningfulLength>) => {
      engine.calls += 1;
      return actual.meaningfulLength(...args);
    },
  };
});

const { meaningfulLength } = await import('./typeAlongEngine');
const { runMeaningfulTotals } = await import('./typeAlongUnitProgress');

const UNITS = ['func a() {\n  return 1\n}\n', '// note\nfunc b() {}\n', 'x := 2\n'];

beforeEach(() => {
  engine.calls = 0;
});

describe('runMeaningfulTotals', () => {
  it('matches summing meaningfulLength over the units', () => {
    const lengths = UNITS.map((u) => meaningfulLength(u, 'go'));
    const sum = (xs: number[]) => xs.reduce((n, x) => n + x, 0);

    for (let unitIndex = 0; unitIndex <= UNITS.length; unitIndex++) {
      expect(runMeaningfulTotals(UNITS, unitIndex, 'go')).toEqual({
        done: sum(lengths.slice(0, unitIndex)),
        total: sum(lengths),
      });
    }
  });

  it('measures a units array once, however many keystrokes read it', () => {
    const units = [...UNITS];
    runMeaningfulTotals(units, 0, 'go');
    expect(engine.calls).toBe(units.length);

    for (let key = 0; key < 50; key++) runMeaningfulTotals(units, key % 3, 'go');
    expect(engine.calls).toBe(units.length);
  });

  it('re-measures a new units array and a different language', () => {
    const units = [...UNITS];
    runMeaningfulTotals(units, 0, 'go');
    runMeaningfulTotals([...units], 0, 'go');
    expect(engine.calls).toBe(units.length * 2);

    runMeaningfulTotals(units, 0, 'python');
    expect(engine.calls).toBe(units.length * 3);
  });

  it('clamps the unit index like Array#slice does for in-range callers', () => {
    const total = runMeaningfulTotals(UNITS, UNITS.length, 'go').total;
    expect(runMeaningfulTotals(UNITS, UNITS.length + 5, 'go')).toEqual({ done: total, total });
    expect(runMeaningfulTotals([], 0, 'go')).toEqual({ done: 0, total: 0 });
  });
});
