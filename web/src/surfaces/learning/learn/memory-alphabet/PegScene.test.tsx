// @vitest-environment happy-dom
import { act, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PegScene } from './PegScene';
import { pegById } from './pegs';

describe('memory scene SVG composition', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('keeps every lighting and character reference local when a picture appears twice', () => {
    const option = { ...pegById('n0')!.options[0]!, id: 'test-vector-fallback' };
    const { container } = render(
      <>
        <PegScene option={option} />
        <PegScene option={option} />
      </>,
    );
    const ids = Array.from(container.querySelectorAll('[id]'), (element) => element.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const scene of container.querySelectorAll('.peg-art__drawing')) {
      const localIds = new Set(Array.from(scene.querySelectorAll('[id]'), (element) => element.id));
      const references = Array.from(scene.querySelectorAll('*')).flatMap((element) =>
        Array.from(element.attributes).flatMap((attribute) =>
          Array.from(attribute.value.matchAll(/url\(#([^)]*)\)/g), (match) => match[1]),
        ),
      );
      expect(references.length).toBeGreaterThan(6);
      for (const reference of references) expect(localIds.has(reference!)).toBe(true);
    }
  });

  it('uses the approved cinematic plate while retaining vector-only and room-only modes', () => {
    const option = pegById('d')!.options.find((candidate) => candidate.id === 'd-drum')!;
    const { container, rerender } = render(<PegScene option={option} sceneMoment="impact" />);
    const scene = container.querySelector('.peg-art__drawing--cinematic');
    expect(scene?.getAttribute('data-memory-scene')).toBe('d-drum');
    expect(scene?.getAttribute('data-scene-moment')).toBe('impact');
    expect(scene?.querySelector('image')?.getAttribute('width')).toBe('1376');

    rerender(<PegScene option={option} isolated />);
    expect(container.querySelector('.peg-art__drawing--cinematic')).toBeNull();
    expect(container.querySelector('.peg-art__subject')).not.toBeNull();

    rerender(<PegScene option={option} stageOnly />);
    expect(container.querySelector('.peg-art__drawing--cinematic')).toBeNull();
    expect(container.querySelector('.peg-art__drawing')).not.toBeNull();
  });

  it('exports the isolated subject without scenery, force marks or lighting dependencies', () => {
    const option = pegById('n0')!.options[0]!;
    const { container } = render(<PegScene option={option} isolated />);
    expect(container.querySelector('.peg-art__subject')).not.toBeNull();
    expect(
      container.querySelector('[data-scene-action], [data-scene-depth], [filter], defs'),
    ).toBeNull();
  });

  it('fetches a cinematic picture only once it nears the viewport, or at once when eager', () => {
    const observed: Element[] = [];
    let notify: ((entries: Partial<IntersectionObserverEntry>[]) => void) | undefined;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: (entries: Partial<IntersectionObserverEntry>[]) => void) {
          notify = callback;
        }
        observe(node: Element) {
          observed.push(node);
        }
        unobserve() {}
        disconnect() {}
      },
    );
    const option = pegById('d')!.options.find((candidate) => candidate.id === 'd-drum')!;
    const { container } = render(
      <>
        <PegScene option={option} />
        <PegScene option={option} eager />
      </>,
    );
    const [lazy, eager] = container.querySelectorAll('.peg-art__drawing--cinematic image');
    expect(lazy?.hasAttribute('href')).toBe(false);
    expect(eager?.getAttribute('href')).toContain('d-drum');
    expect(observed).toHaveLength(1);

    act(() => notify?.([{ target: observed[0]!, isIntersecting: true }]));
    expect(lazy?.getAttribute('href')).toContain('d-drum');
  });
});
