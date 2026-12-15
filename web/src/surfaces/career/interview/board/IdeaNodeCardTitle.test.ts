import { describe, expect, it } from 'vitest';
import type { IdeaNote } from './ideaBoardDocument';
import { shownTitle } from './IdeaNodeCard';
import type { IdeaNodeEnv } from './ideaNodeTypes';

const env = (hideHints: boolean) =>
  ({
    role: () => 'guest',
    candidatePolicy: () => ({ codeEditable: true, hideHints, hideSolutions: false }),
  }) as unknown as IdeaNodeEnv;
const note = (kind: string, title: string) => ({ kind, title }) as unknown as IdeaNote;

describe('card titles a candidate sees', () => {
  it('hides a memory room’s name (it can name the pattern) while the host hides hints', () => {
    expect(shownTitle(note('room', 'Sliding Window Station'), env(true))).toBe('Memory room');
    expect(shownTitle(note('room', 'Sliding Window Station'), env(false))).toBe(
      'Sliding Window Station',
    );
    expect(shownTitle(note('idea', 'Sliding window?'), env(true))).toBe('Sliding window?');
    expect(shownTitle(note('idea', ''), env(false))).toBe('Untitled');
  });
});
