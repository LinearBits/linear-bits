/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest';
import { draftRawFromPlain, plainTextFromDraftRaw } from './serialize';

describe('draft notes serialization', () => {
  it('round-trips plain text through Draft raw JSON', () => {
    const raw = draftRawFromPlain('Invariant · left stays sorted');
    expect(plainTextFromDraftRaw(raw)).toBe('Invariant · left stays sorted');
  });

  it('returns an empty string for a blank or broken document', () => {
    expect(plainTextFromDraftRaw('')).toBe('');
    expect(plainTextFromDraftRaw('not-json')).toBe('');
  });
});
