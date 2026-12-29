import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  analyzeTypeEscapes,
  compareTypeEscapes,
  lowerTypeEscapesBaseline,
} from './check-type-escapes.mjs';

describe('type-escapes ratchet', () => {
  it('detects @ts-nocheck, eslint-disable, and empty catch without matching string literals', () => {
    const sample = `
      // @ts-nocheck
      const template = "// @ts-nocheck eslint-disable try {} catch {}";
      /* eslint-disable-next-line no-console */
      export function run() {
        try {
          return template;
        } catch {}
      }
      export function handled() {
        try {
          return 1;
        } catch (err) {
          return String(err);
        }
      }
    `;
    assert.deepEqual(analyzeTypeEscapes(sample, 'sample.ts'), {
      tsNocheck: 1,
      eslintDisable: 1,
      emptyCatch: 1,
    });
  });

  it('always fails on @ts-nocheck and enforces shrink-only counts for eslint-disable and empty catch', () => {
    const found = {
      tsNocheck: { 'packages/a/src/bad.ts': 1 },
      eslintDisable: { 'web/src/a.ts': 2, 'web/src/new.ts': 1 },
      emptyCatch: { 'web/src/c.ts': 0 },
    };
    const baseline = {
      eslintDisable: { 'web/src/a.ts': 1, 'web/src/b.ts': 2 },
      emptyCatch: { 'web/src/c.ts': 1 },
    };
    const problems = compareTypeEscapes(found, baseline);
    assert.equal(problems.length, 5);
    assert.ok(problems.some((p) => p.includes('@ts-nocheck')));
    assert.ok(problems.some((p) => p.includes('web/src/a.ts: 2')));
    assert.ok(problems.some((p) => p.includes('web/src/new.ts: 1')));
    assert.ok(problems.some((p) => p.includes('web/src/b.ts: 0')));
    assert.ok(problems.some((p) => p.includes('web/src/c.ts: 0')));
  });

  it('lowers baselines monotonically and drops files that reach zero', () => {
    const lowered = lowerTypeEscapesBaseline(
      {
        tsNocheck: {},
        eslintDisable: { 'web/src/a.ts': 1, 'web/src/added.ts': 3 },
        emptyCatch: { 'web/src/c.ts': 5 },
      },
      {
        eslintDisable: { 'web/src/a.ts': 3, 'web/src/gone.ts': 1 },
        emptyCatch: { 'web/src/c.ts': 2 },
      },
    );
    assert.deepEqual(lowered, {
      eslintDisable: { 'web/src/a.ts': 1 },
      emptyCatch: { 'web/src/c.ts': 2 },
    });
  });
});
