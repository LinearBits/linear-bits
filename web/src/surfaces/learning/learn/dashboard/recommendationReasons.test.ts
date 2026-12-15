import { describe, expect, it } from 'vitest';
import { FEEDBACK_LABELS, reasonSentence } from './recommendationReasons';

describe('recommendationReasons', () => {
  it('explains every reason code the policy can emit with bespoke copy', () => {
    for (const code of [
      'overdue_review',
      'weak_skill',
      'prerequisite_repair',
      'next_core_activity',
    ]) {
      const sentence = reasonSentence(code);
      expect(sentence).not.toContain('_');
      expect(sentence.endsWith('.')).toBe(true);
      // Bespoke, not the mechanical fallback: "Overdue review." would mean
      // the code fell through the copy map.
      const words = code.replaceAll('_', ' ');
      expect(sentence.toLowerCase()).not.toBe(`${words}.`);
    }
  });

  it('never surfaces a raw code from a newer server', () => {
    expect(reasonSentence('spaced_retrieval_boost')).toBe('Spaced retrieval boost.');
    expect(reasonSentence('')).toBe('Picked from your recent activity.');
  });

  it('labels all four feedback options', () => {
    expect(Object.values(FEEDBACK_LABELS)).toEqual([
      'Helpful',
      'Not useful',
      'Too easy',
      'Too hard',
    ]);
  });
});
