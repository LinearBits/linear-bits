import { afterEach, describe, expect, it } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import {
  isNotebookProblemSkinItem,
  NOTEBOOK_PROBLEM_SKIN_EXCLUDED_IDS,
  setNotebookProblemSkinEnabled,
} from './notebookProblemSkin';

describe('notebookProblemSkin', () => {
  let runtime = createTestRuntime();
  afterEach(() => {
    setNotebookProblemSkinEnabled(true, runtime);
    runtime = createTestRuntime();
  });

  it('skins every problem while the kill switch is on', () => {
    expect(isNotebookProblemSkinItem('two-sum-sorted', runtime)).toBe(true);
    expect(isNotebookProblemSkinItem('dijkstra', runtime)).toBe(true);
    expect(isNotebookProblemSkinItem('max-subarray-sum-k', runtime)).toBe(true);
  });

  it('turns off everywhere when the notebook_skin flag is published off', () => {
    setNotebookProblemSkinEnabled(false, runtime);
    expect(isNotebookProblemSkinItem('two-sum-sorted', runtime)).toBe(false);
    expect(isNotebookProblemSkinItem('dijkstra', runtime)).toBe(false);
  });

  it('never fires on an empty id', () => {
    expect(isNotebookProblemSkinItem('', runtime)).toBe(false);
    expect(isNotebookProblemSkinItem('   ', runtime)).toBe(false);
  });

  it('respects the opt-out list', () => {
    for (const id of NOTEBOOK_PROBLEM_SKIN_EXCLUDED_IDS) {
      expect(id.trim().length).toBeGreaterThan(0);
      expect(isNotebookProblemSkinItem(id, runtime)).toBe(false);
    }
  });
});
