import { describe, expect, it } from 'vitest';
import type { ScribbleSpec } from './scribbleSpec';
import { specProblems } from './scribbleSpecContract.testSupport';

/*
 * Every doodle spec — reference and alternate methods — against the contract in
 * scribbleSpecContract.testSupport.ts. Run just this file while authoring:
 *   npx vitest run src/surfaces/learning/learn/studio/notebook/scribble/spec/scribbleSpecs.test.ts
 */

const modules = import.meta.glob<{ default: ScribbleSpec }>(
  ['../specs/*/*.ts', '../specs/*/*/*.ts', '!../specs/**/*.test.ts'],
  { eager: true },
);

const entries = Object.entries(modules).sort(([a], [b]) => a.localeCompare(b));

describe('scribble specs', () => {
  it('found the spec files', () => {
    expect(entries.length).toBeGreaterThan(0);
  });

  it.each(
    entries.map(
      ([path, module]) => [path.replace(/^.*\/specs\//, ''), path, module.default] as const,
    ),
  )('%s meets the spec contract', (_name, path, spec) => {
    expect(specProblems(path, spec)).toEqual([]);
  });
});
