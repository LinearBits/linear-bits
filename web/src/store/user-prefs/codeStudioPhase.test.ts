/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { announceAccountStateCleared } from '@/lib/session/accountStateCleared';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  loadPhase,
  loadReassembleProgress,
  phaseSequence,
  savePhase,
  saveReassembleProgress,
} from './codeStudioPhase';

describe('Code Studio phase migration', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('contains only Structure and Recall', () => {
    expect(phaseSequence({ hasPieces: true })).toEqual(['reassemble', 'recall']);
    expect(phaseSequence({ hasPieces: false })).toEqual(['recall']);
  });

  it('normalizes a saved legacy Quiz phase to the first live phase', () => {
    localStorage.setItem(STORAGE_KEYS.CODE_PHASE('two-sum', 0), JSON.stringify('quiz'));

    expect(loadPhase('two-sum', 0, { hasPieces: true })).toBe('reassemble');
    expect(loadPhase('two-sum', 0, { hasPieces: false })).toBe('recall');
  });

  it('persists only live Code Studio phases', () => {
    savePhase('two-sum', 0, 'recall');
    expect(loadPhase('two-sum', 0, { hasPieces: true })).toBe('recall');
  });

  it('keeps free practice progress temporary and separate from saved Pro progress', () => {
    savePhase('free-practice', 0, 'recall', false);
    saveReassembleProgress(
      'free-practice',
      0,
      {
        placedIds: ['a'],
        trayIds: ['b'],
        mistakes: 1,
      },
      false,
    );

    expect(loadPhase('free-practice', 0, { hasPieces: true }, false)).toBe('recall');
    expect(loadReassembleProgress('free-practice', 0, false)).toEqual({
      placedIds: ['a'],
      trayIds: ['b'],
      mistakes: 1,
    });
    expect(localStorage.getItem(STORAGE_KEYS.CODE_PHASE('free-practice', 0))).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.REASSEMBLE_PROGRESS('free-practice', 0))).toBeNull();
    expect(loadPhase('free-practice', 0, { hasPieces: true }, true)).toBe('reassemble');
  });
});

describe('phase and puzzle progress per variant identity', () => {
  it("keeps one language's state off another language even if list positions shift", () => {
    localStorage.clear();
    savePhase('two-sum', 'python:two-pass', 'recall');
    saveReassembleProgress('two-sum', 'python:two-pass', {
      placedIds: ['a'],
      trayIds: ['b'],
      mistakes: 1,
    });
    expect(loadPhase('two-sum', 'python:two-pass', { hasPieces: true })).toBe('recall');
    expect(loadPhase('two-sum', 'go:two-pass', { hasPieces: true })).toBe('reassemble');
    expect(loadReassembleProgress('two-sum', 'go:two-pass')).toBeNull();
    expect(loadReassembleProgress('two-sum', 'python:two-pass')?.placedIds).toEqual(['a']);
  });

  it('drops in-memory (non-persisted) progress when the account state is cleared', () => {
    const progress = { placedIds: ['a'], trayIds: ['b'], mistakes: 1 };
    savePhase('two-sum', 0, 'recall', false);
    saveReassembleProgress('two-sum', 0, progress, false);
    expect(loadReassembleProgress('two-sum', 0, false)).toEqual(progress);

    announceAccountStateCleared();

    expect(loadReassembleProgress('two-sum', 0, false)).toBeNull();
    expect(loadPhase('two-sum', 0, { hasPieces: true }, false)).toBe('reassemble');
  });
});
