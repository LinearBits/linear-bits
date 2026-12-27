/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it } from 'vitest';
import {
  opensToolsPage,
  readInterviewToolQuery,
  writeInterviewToolQuery,
} from './interviewToolQuery';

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

  it('opens the tools page for a tool address, not for a tool on a board', () => {
    const at = (search: string, hash = '') => opensToolsPage({ search, hash });
    expect(at('?tool=retro')).toBe(true);
    expect(at('?tool=nope')).toBe(false);
    expect(at('?tool=retro&view=tools')).toBe(false);
    expect(at('?tool=retro&room=ABCD2345')).toBe(false);
    expect(at('?tool=retro', '#board=b1j.abc')).toBe(false);
  });

  it('writes the tool the HUD asked to open', () => {
    writeInterviewToolQuery('questions');
    expect(readInterviewToolQuery()).toBe('questions');
    writeInterviewToolQuery(null);
    expect(readInterviewToolQuery()).toBeNull();
  });
});
