/** @vitest-environment happy-dom */
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SceneArtwork } from '@/surfaces/learning/learn/scenes/sceneArtwork';
import type { SceneSample } from '@/surfaces/learning/learn/scenes/sceneBookTypes';
import { ContentMark } from '@/components/shared/ContentMark';

const painted = {
  id: 'two-sum',
  title: 'Two sum',
  trigger: 'The pair meets',
  story: 'Two walkers close the gap.',
  art: { kind: 'image', src: '/two-sum.webp' },
  motifIds: [],
} satisfies SceneSample;

afterEach(cleanup);

describe('ContentMark', () => {
  it('stamps a decorative brand tile', () => {
    const { container } = render(<ContentMark />);
    const mark = container.querySelector('[data-content-mark]');
    expect(mark?.getAttribute('aria-hidden')).toBe('true');
    expect(mark?.textContent).toBe('');
  });

  it('stamps a painted scene plate and skips a thumbnail', () => {
    const { container, rerender } = render(<SceneArtwork sample={painted} />);
    expect(container.querySelector('[data-content-mark]')).toBeTruthy();

    rerender(<SceneArtwork sample={painted} className="scene-book__art--thumb" />);
    expect(container.querySelector('[data-content-mark]')).toBeNull();
  });
});
