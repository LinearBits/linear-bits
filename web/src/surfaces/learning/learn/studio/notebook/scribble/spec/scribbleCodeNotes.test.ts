import { describe, expect, it } from 'vitest';
import type { ScribbleSpec } from './scribbleSpec';
import { codeNoteGaps } from './scribbleSpecContract.testSupport';

/*
 * Every doodle spec (reference and alternate) annotates its code fully: each note has a role
 * glyph and a `why` for the line explainer, and the working lines are covered
 * (see codeNoteGaps). Filter one course while authoring:
 *   npx vitest run src/surfaces/learning/learn/studio/notebook/scribble/spec/scribbleCodeNotes.test.ts -t 'trees/'
 * or one problem's alternates with -t 'trees/<itemId>/'.
 */

const modules = import.meta.glob<{ default: ScribbleSpec }>(
  ['../specs/*/*.ts', '../specs/*/*/*.ts', '!../specs/**/*.test.ts'],
  { eager: true },
);

const entries = Object.entries(modules)
  .map(([path, module]) => [path.replace(/^.*\/specs\//, ''), module.default] as const)
  .sort(([a], [b]) => a.localeCompare(b));

describe('scribble code notes', () => {
  it.each(entries)('%s annotates its code', (_name, spec) => {
    expect(codeNoteGaps(spec)).toEqual([]);
  });
});
