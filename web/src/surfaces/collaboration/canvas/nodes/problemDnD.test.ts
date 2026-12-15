import { describe, expect, it } from 'vitest';
import {
  decodeProblemDrag,
  encodeProblemDrag,
  PROBLEM_DND_KEY,
  SCENE_DND_KEY,
  ANIMATION_DND_KEY,
  ARTICLE_DND_KEY,
  BUNDLE_DND_KEY,
} from '@/lib/dnd/problemDnD';

describe('problemDnD', () => {
  it('round-trips problem id in drag payload', () => {
    expect(encodeProblemDrag('binary-search')).toBe('binary-search');
    expect(decodeProblemDrag('  two-sum ')).toBe('two-sum');
    expect(decodeProblemDrag('')).toBeNull();
    expect(PROBLEM_DND_KEY).toBe('application/algomove-problem');
    expect(SCENE_DND_KEY).toBe('application/algomove-scene');
    expect(ANIMATION_DND_KEY).toBe('application/algomove-animation');
    expect(ARTICLE_DND_KEY).toBe('application/algomove-article');
    expect(BUNDLE_DND_KEY).toBe('application/algomove-bundle');
  });
});
