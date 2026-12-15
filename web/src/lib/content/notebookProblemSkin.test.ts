import { afterEach, describe, expect, it } from 'vitest';
import {
  isNotebookProblemSkinItem,
  NOTEBOOK_PROBLEM_SKIN_EXCLUDED_IDS,
  setNotebookProblemSkinEnabled,
} from './notebookProblemSkin';

describe('notebookProblemSkin', () => {
  afterEach(() => setNotebookProblemSkinEnabled(true));

  it('skins every problem while the kill switch is on', () => {
    expect(isNotebookProblemSkinItem('two-sum-sorted')).toBe(true);
    expect(isNotebookProblemSkinItem('dijkstra')).toBe(true);
    expect(isNotebookProblemSkinItem('max-subarray-sum-k')).toBe(true);
  });

  it('turns off everywhere when the notebook_skin flag is published off', () => {
    setNotebookProblemSkinEnabled(false);
    expect(isNotebookProblemSkinItem('two-sum-sorted')).toBe(false);
    expect(isNotebookProblemSkinItem('dijkstra')).toBe(false);
  });

  it('never fires on an empty id', () => {
    expect(isNotebookProblemSkinItem('')).toBe(false);
    expect(isNotebookProblemSkinItem('   ')).toBe(false);
  });

  it('respects the opt-out list', () => {
    for (const id of NOTEBOOK_PROBLEM_SKIN_EXCLUDED_IDS) {
      expect(id.trim().length).toBeGreaterThan(0);
      expect(isNotebookProblemSkinItem(id)).toBe(false);
    }
  });
});
