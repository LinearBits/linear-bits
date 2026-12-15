// @vitest-environment happy-dom
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PegPlate, PegPlateEmpty } from './PegPlate';
import { ALL_PEGS, pegById, type PegOption } from './pegs';

describe('shared memory pictures', () => {
  it('renders every catalog object as a large cinematic scene', () => {
    const options = ALL_PEGS.flatMap((peg) => peg.options);
    const { container } = render(
      <div>
        {options.map((option) => (
          <PegPlate key={option.id} option={option} />
        ))}
      </div>,
    );

    const plates = container.querySelectorAll('.peg-art[data-cinematic]');
    const scenes = container.querySelectorAll('.peg-art__drawing--cinematic');
    expect(plates).toHaveLength(options.length);
    expect(scenes).toHaveLength(options.length);
    expect(Array.from(scenes, (scene) => scene.getAttribute('data-memory-scene'))).toEqual(
      options.map((option) => option.id),
    );
    for (const scene of scenes) {
      expect(scene.getAttribute('viewBox')).toBe('0 0 1376 768');
      expect(scene.querySelector('image')?.getAttribute('width')).toBe('1376');
      expect(scene.querySelector('image')?.getAttribute('height')).toBe('768');
    }
    expect(container.querySelectorAll('.peg-art__subject')).toHaveLength(0);
    expect(container.querySelectorAll('[data-content-mark]')).toHaveLength(options.length);
    expect(
      container.querySelectorAll('.peg-plate__glyph--depth, .peg-plate__glyph--rim'),
    ).toHaveLength(0);
  });

  it('keeps both canonical Tya characters in one picture at compact size', () => {
    const { container } = render(<PegPlate option={pegById('n2')!.options[0]!} size="sm" />);

    expect(container.querySelectorAll('.peg-art__drawing--cinematic image')).toHaveLength(1);
    expect(container.querySelector('.peg-art')?.hasAttribute('data-cinematic')).toBe(true);
    expect(container.querySelector('.peg-art')?.getAttribute('data-mode')).toBe('story');
    expect(container.querySelector('[data-content-mark]')).toBeNull();
  });

  it('uses the same authored picture at both sizes and hides decorative art from assistive technology', () => {
    const option = pegById('n1')!.options[0]!;
    const { container } = render(
      <>
        <PegPlate option={option} watermark="1" />
        <PegPlate option={option} size="sm" />
      </>,
    );

    const plates = container.querySelectorAll('.peg-art');
    for (const plate of plates) {
      expect(plate.getAttribute('data-mode')).toBe('illustration');
      expect(plate.getAttribute('aria-hidden')).toBe('true');
      expect(plate.querySelector('.peg-art__drawing--cinematic image')).toBeTruthy();
    }
    expect(plates[0]?.querySelector('[data-content-mark]')).toBeTruthy();
    expect(plates[1]?.querySelector('[data-content-mark]')).toBeNull();
  });

  it('renders a personal emoji without its placeholder glyph', () => {
    const option: PegOption = {
      id: 'custom-example',
      name: 'My coffee',
      why: 'The handle is a zero.',
      glyph: 'ring',
      system: 'personal',
      tint: 'plum',
      emoji: '☕',
    };
    const { container } = render(<PegPlate option={option} size="sm" />);

    expect(container.querySelector('.peg-plate__emoji')?.textContent).toBe('☕');
    expect(container.querySelector('.peg-art__subject')).toBeNull();
  });

  it('keeps an empty tile language-neutral and decorative', () => {
    const { container } = render(<PegPlateEmpty watermark="A" />);
    expect(container.textContent).toBe('A');
    expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
  });
});
