import { describe, expect, it } from 'vitest';
import { applyStepGalleryCommand, clampStepIndex, stepGalleryCommandForKey } from './stepGallery';

describe('stepGallery', () => {
  it('clamps the photo index into range', () => {
    expect(clampStepIndex(-3, 10)).toBe(0);
    expect(clampStepIndex(8, 10)).toBe(8);
    expect(clampStepIndex(99, 10)).toBe(9);
    expect(clampStepIndex(0, 0)).toBe(0);
  });

  it('maps keyboard keys to gallery commands', () => {
    expect(stepGalleryCommandForKey('ArrowRight')).toBe('next');
    expect(stepGalleryCommandForKey('ArrowLeft')).toBe('prev');
    expect(stepGalleryCommandForKey('j')).toBe('next');
    expect(stepGalleryCommandForKey('k')).toBe('prev');
    expect(stepGalleryCommandForKey('Home')).toBe('start');
    expect(stepGalleryCommandForKey('End')).toBe('end');
    expect(stepGalleryCommandForKey('x')).toBeNull();
  });

  it('applies commands without overshooting', () => {
    expect(applyStepGalleryCommand(0, 27, 'next')).toBe(1);
    expect(applyStepGalleryCommand(26, 27, 'next')).toBe(26);
    expect(applyStepGalleryCommand(3, 27, 'prev')).toBe(2);
    expect(applyStepGalleryCommand(3, 27, 'start')).toBe(0);
    expect(applyStepGalleryCommand(3, 27, 'end')).toBe(26);
  });
});
