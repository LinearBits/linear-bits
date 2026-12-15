/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it } from 'vitest';
import { readInterviewToolQuery, writeInterviewToolQuery } from './interviewToolQuery';

afterEach(() => {
  writeInterviewToolQuery(null);
});

describe('interviewToolQuery', () => {
  it('reads known tool ids and ignores anything else', () => {
    expect(readInterviewToolQuery('?tool=timer')).toBe('timer');
    expect(readInterviewToolQuery('?tool=notes')).toBe('notes');
    expect(readInterviewToolQuery('?tool=gallery')).toBeNull();
    expect(readInterviewToolQuery('')).toBeNull();
  });

  it('writes the tool the HUD asked to open', () => {
    writeInterviewToolQuery('questions');
    expect(readInterviewToolQuery()).toBe('questions');
    writeInterviewToolQuery(null);
    expect(readInterviewToolQuery()).toBeNull();
  });
});
