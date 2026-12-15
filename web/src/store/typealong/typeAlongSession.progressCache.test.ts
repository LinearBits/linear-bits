import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as engine from '@linearbits/typealong/typeAlongEngine';
import { curriculumItemIdForTypeAlong } from '@/domain/learn/typeAlongIdentity';
import {
  clearTypeAlongProgress,
  flushTypeAlongProgress,
  typeAlongProgressSnapshot,
} from '@/store/persistence/typeAlongProgress';
import {
  dispatchKey,
  disposeSession,
  ensureSession,
  getSession,
  patchPrefs,
  type TaSessionInputs,
} from './typeAlongSession';

vi.mock('@linearbits/typealong/typeAlongEngine', async (importOriginal) => {
  const real = await importOriginal<typeof import('@linearbits/typealong/typeAlongEngine')>();
  return { ...real, meaningfulLength: vi.fn(real.meaningfulLength) };
});

const ID = 'progress-cache';

function inputs(reference: string): TaSessionInputs {
  return {
    reference,
    lang: 'go',
    itemId: 'prob-progress-cache',
    langIdx: 0,
    tags: undefined,
    timeLabel: undefined,
    spaceLabel: undefined,
    difficulty: undefined,
  };
}

/** The line-number comparison `lineChanged` must stay equivalent to. */
function lineAt(source: string, cursor: number): number {
  let line = 0;
  for (let i = 0; i < Math.min(cursor, source.length); i++) if (source[i] === '\n') line++;
  return line;
}

describe('typeAlongSession per-key progress', () => {
  beforeEach(() => {
    disposeSession(ID);
    clearTypeAlongProgress();
    patchPrefs({ flow: 'continuous' });
  });

  afterEach(() => {
    disposeSession(ID);
    clearTypeAlongProgress();
  });

  it('measures the reference once, not on every keystroke', () => {
    ensureSession(ID, inputs('abcdef'));
    vi.mocked(engine.meaningfulLength).mockClear();

    for (const ch of 'abc') dispatchKey(ID, ch);

    // Re-summing every unit per key masked the whole reference three times.
    expect(vi.mocked(engine.meaningfulLength).mock.calls.length).toBeLessThanOrEqual(1);
    flushTypeAlongProgress();
    const id = curriculumItemIdForTypeAlong('prob-progress-cache');
    expect(typeAlongProgressSnapshot().byItem[id]?.bestProgress).toBe(0.5);
  });

  it('reports lineChanged exactly when the caret crosses a newline', () => {
    ensureSession(ID, inputs('ab\ncd\nef'));
    let checked = 0;
    for (const ch of 'abzcdzef') {
      const prev = getSession(ID)!.state;
      const out = dispatchKey(ID, ch);
      const next = getSession(ID)!.state;
      if (!out || !out.changed) continue;
      const expected =
        !next.done && lineAt(prev.source, next.cursor) !== lineAt(prev.source, prev.cursor);
      expect(out.lineChanged).toBe(expected);
      checked += 1;
    }
    expect(checked).toBeGreaterThan(0);
  });
});
