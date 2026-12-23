/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { createAppRuntime } from '@/lib/runtime/createAppRuntime';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { announceAccountStateCleared } from '@/lib/session/accountStateCleared';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  loadPhase,
  loadReassembleProgress,
  phaseSequence,
  savePhase,
  saveReassembleProgress,
} from './codeStudioPhase';

let runtime: AppRuntime;

describe('Code Studio phase migration', () => {
  beforeEach(() => {
    runtime = createAppRuntime();
    localStorage.clear();
  });

  it('contains only Structure and Recall', () => {
    expect(phaseSequence({ hasPieces: true })).toEqual(['reassemble', 'recall']);
    expect(phaseSequence({ hasPieces: false })).toEqual(['recall']);
  });

  it('normalizes a saved legacy Quiz phase to the first live phase', () => {
    localStorage.setItem(STORAGE_KEYS.CODE_PHASE('two-sum', 0), JSON.stringify('quiz'));

    expect(loadPhase('two-sum', 0, { hasPieces: true }, true, runtime)).toBe('reassemble');
    expect(loadPhase('two-sum', 0, { hasPieces: false }, true, runtime)).toBe('recall');
  });

  it('persists only live Code Studio phases', () => {
    savePhase('two-sum', 0, 'recall', true, runtime);
    expect(loadPhase('two-sum', 0, { hasPieces: true }, true, runtime)).toBe('recall');
  });

  it('keeps free practice progress temporary and separate from saved Pro progress', () => {
    savePhase('free-practice', 0, 'recall', false, runtime);
    saveReassembleProgress(
      'free-practice',
      0,
      {
        placedIds: ['a'],
        trayIds: ['b'],
        mistakes: 1,
      },
      false,
      runtime,
    );

    expect(loadPhase('free-practice', 0, { hasPieces: true }, false, runtime)).toBe('recall');
    expect(loadReassembleProgress('free-practice', 0, false, runtime)).toEqual({
      placedIds: ['a'],
      trayIds: ['b'],
      mistakes: 1,
    });
    expect(localStorage.getItem(STORAGE_KEYS.CODE_PHASE('free-practice', 0))).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.REASSEMBLE_PROGRESS('free-practice', 0))).toBeNull();
    expect(loadPhase('free-practice', 0, { hasPieces: true }, true, runtime)).toBe('reassemble');
  });
});

describe('phase and puzzle progress per variant identity', () => {
  beforeEach(() => {
    runtime = createAppRuntime();
  });

  it("keeps one language's state off another language even if list positions shift", () => {
    localStorage.clear();
    savePhase('two-sum', 'python:two-pass', 'recall', true, runtime);
    saveReassembleProgress(
      'two-sum',
      'python:two-pass',
      {
        placedIds: ['a'],
        trayIds: ['b'],
        mistakes: 1,
      },
      true,
      runtime,
    );
    expect(loadPhase('two-sum', 'python:two-pass', { hasPieces: true }, true, runtime)).toBe(
      'recall',
    );
    expect(loadPhase('two-sum', 'go:two-pass', { hasPieces: true }, true, runtime)).toBe(
      'reassemble',
    );
    expect(loadReassembleProgress('two-sum', 'go:two-pass', true, runtime)).toBeNull();
    expect(loadReassembleProgress('two-sum', 'python:two-pass', true, runtime)?.placedIds).toEqual([
      'a',
    ]);
  });

  it('drops in-memory (non-persisted) progress when the account state is cleared', () => {
    const progress = { placedIds: ['a'], trayIds: ['b'], mistakes: 1 };
    savePhase('two-sum', 0, 'recall', false, runtime);
    saveReassembleProgress('two-sum', 0, progress, false, runtime);
    expect(loadReassembleProgress('two-sum', 0, false, runtime)).toEqual(progress);

    announceAccountStateCleared();

    expect(loadReassembleProgress('two-sum', 0, false, runtime)).toBeNull();
    expect(loadPhase('two-sum', 0, { hasPieces: true }, false, runtime)).toBe('reassemble');
  });
});
