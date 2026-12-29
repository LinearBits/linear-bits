// @vitest-environment happy-dom
import { act, fireEvent, render } from '@testing-library/react';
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

  it('replaces the SVG image node and shows a loading state across D -> O -> G swaps', () => {
    const dog = pegById('d')!.options.find((o) => o.name === 'Dog') ?? pegById('d')!.options[0]!;
    const octopus =
      pegById('o')!.options.find((o) => o.name === 'Octopus') ?? pegById('o')!.options[0]!;
    const gift = pegById('g')!.options.find((o) => o.name === 'Gift') ?? pegById('g')!.options[0]!;

    const { container, rerender } = render(<PegScene option={dog} eager />);
    const svgD = container.querySelector('.peg-art__drawing--cinematic')!;
    const imgD = svgD.querySelector('image')!;
    expect(svgD.getAttribute('data-loading')).toBe('true');

    fireEvent.load(imgD);
    expect(svgD.getAttribute('data-loading')).toBeNull();

    // Stepping D -> O mounts a fresh <image> node so the prior Dog bitmap is never retained.
    rerender(<PegScene option={octopus} eager />);
    const svgO = container.querySelector('.peg-art__drawing--cinematic')!;
    const imgO = svgO.querySelector('image')!;
    expect(imgO).not.toBe(imgD);
    expect(svgO.getAttribute('data-loading')).toBe('true');

    fireEvent.load(imgO);
    expect(svgO.getAttribute('data-loading')).toBeNull();

    // Stepping O -> G mounts another fresh <image> node with loading state until loaded.
    rerender(<PegScene option={gift} eager />);
    const svgG = container.querySelector('.peg-art__drawing--cinematic')!;
    const imgG = svgG.querySelector('image')!;
    expect(imgG).not.toBe(imgO);
    expect(svgG.getAttribute('data-loading')).toBe('true');

    // Revisiting an already-loaded image (D) skips the loading shimmer immediately.
    rerender(<PegScene option={dog} eager />);
    expect(
      container.querySelector('.peg-art__drawing--cinematic')?.getAttribute('data-loading'),
    ).toBeNull();
  });
});
