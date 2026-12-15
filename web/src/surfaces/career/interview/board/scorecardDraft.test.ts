/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it } from 'vitest';
import { readScorecardDraft, resetScorecardDraft, updateScorecardDraft } from './scorecardDraft';

afterEach(() => {
  resetScorecardDraft();
  localStorage.clear();
});

describe('resetScorecardDraft', () => {
  it("clears the last candidate's name with the scores, keeping role and template", () => {
    updateScorecardDraft({
      candidateName: 'Candidate A',
      candidateRole: 'Staff Engineer',
      scores: { Communication: 4 },
    });
    resetScorecardDraft();
    const draft = readScorecardDraft();
    expect(draft?.candidateName).toBe('');
    expect(draft?.scores).toEqual({});
    expect(draft?.candidateRole).toBe('Staff Engineer');
  });
});
