/** @vitest-environment happy-dom */
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PegPlate } from './PegPlate';
import { NUMBER_PEGS } from './pegs';
import { STORY_PEG_GLYPHS } from './pegStoryGlyphs';

describe('number story illustrations', () => {
  it('renders all thirty number-story rooms as cinematic stills', () => {
    const choices = NUMBER_PEGS.flatMap((peg) => peg.options.slice(8));
    const { container } = render(
      <>
        {choices.map((option) => (
          <PegPlate key={option.id} option={option} />
        ))}
      </>,
    );
    expect(choices).toHaveLength(30);
    expect(container.querySelectorAll('.peg-art__drawing--cinematic')).toHaveLength(30);
    expect(container.querySelectorAll('[data-memory-scene] image')).toHaveLength(30);
    expect(container.querySelectorAll('.peg-art__subject')).toHaveLength(0);
  });

  it.each([
    ['moon-diner-3', 'pea', 3],
    ['moon-diner-4', 'wheel', 4],
    ['undersea-heist-3', 'coin', 3],
    ['undersea-heist-4', 'lock', 4],
    ['undersea-heist-6', 'pearl', 6],
    ['undersea-heist-8', 'arm', 8],
    ['cloud-circus-3', 'ball', 3],
    ['cloud-circus-4', 'flag', 4],
    ['cloud-circus-6', 'ring', 6],
  ] as const)('keeps the count cue visible in %s', (glyphId, part, count) => {
    const Glyph = STORY_PEG_GLYPHS[glyphId];
    const { container } = render(<Glyph />);
    expect(container.querySelectorAll(`[data-story-part="${part}"]`)).toHaveLength(count);
  });
});
