/**
 * @vitest-environment happy-dom
 */
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ARRAY_MEMORY_PROBLEM_IDS } from '@/content/memorizeArrayData';
import { MemorySceneSvg } from './MemorySceneSvg';
import { MEMORY_SCENE_VISUALS } from './memorySceneVisuals';

describe('MemorySceneSvg', () => {
  it('defines one distinct semantic scene for every array memory problem', () => {
    expect(Object.keys(MEMORY_SCENE_VISUALS)).toEqual(ARRAY_MEMORY_PROBLEM_IDS);
    expect(ARRAY_MEMORY_PROBLEM_IDS).toHaveLength(29);

    const specs = ARRAY_MEMORY_PROBLEM_IDS.map((id) => MEMORY_SCENE_VISUALS[id]);
    expect(new Set(specs.map(({ sceneKey }) => sceneKey)).size).toBe(29);
    expect(new Set(specs.map(({ markers }) => markers.join('|'))).size).toBe(29);

    for (const spec of specs) {
      expect(spec.title.trim()).not.toBe('');
      expect(spec.description.trim()).not.toBe('');
      expect(spec.memoryHook.trim()).not.toBe('');
      expect(spec.memoryHook.trim().split(/\s+/).length).toBeLessThanOrEqual(12);
      expect(spec.markers.length).toBeGreaterThanOrEqual(3);
      expect(new Set(spec.markers).size).toBe(spec.markers.length);
    }
  });

  it('renders the matching accessible art and semantic markers for all 29 scenes', () => {
    const { container } = render(
      <>
        {ARRAY_MEMORY_PROBLEM_IDS.map((id) => (
          <MemorySceneSvg key={id} problemId={id} />
        ))}
      </>,
    );

    for (const id of ARRAY_MEMORY_PROBLEM_IDS) {
      const spec = MEMORY_SCENE_VISUALS[id];
      const scene = container.querySelector<SVGSVGElement>(`[data-memory-scene="${id}"]`);
      expect(scene).toBeTruthy();
      expect(scene?.dataset.sceneKey).toBe(spec.sceneKey);
      expect(scene?.getAttribute('role')).toBe('img');
      expect(scene?.getAttribute('data-memory-markers')).toBe(spec.markers.join(' '));

      const labelledBy = scene?.getAttribute('aria-labelledby')?.split(' ') ?? [];
      expect(labelledBy).toHaveLength(2);
      expect(container.querySelector(`#${labelledBy[0]}`)?.textContent).toBe(spec.title);
      expect(container.querySelector(`#${labelledBy[1]}`)?.textContent).toBe(spec.description);

      const renderedMarkers = [
        ...(scene?.querySelectorAll<SVGGElement>('g[data-memory-marker]') ?? []),
      ].map((marker) => marker.dataset.memoryMarker);
      expect(renderedMarkers).toEqual(spec.markers);
      expect(scene?.querySelector('[tabindex]')).toBeNull();
    }
  });

  it('uses collision-free accessible IDs and hides decorative copies', () => {
    const problemId = ARRAY_MEMORY_PROBLEM_IDS[0];
    const { container } = render(
      <>
        <MemorySceneSvg problemId={problemId} />
        <MemorySceneSvg problemId={problemId} />
        <MemorySceneSvg problemId={problemId} decorative />
      </>,
    );
    const scenes = container.querySelectorAll<SVGSVGElement>(`[data-memory-scene="${problemId}"]`);
    const firstIds = scenes[0]?.getAttribute('aria-labelledby');
    const secondIds = scenes[1]?.getAttribute('aria-labelledby');

    expect(firstIds).toBeTruthy();
    expect(secondIds).toBeTruthy();
    expect(secondIds).not.toBe(firstIds);
    expect(scenes[2]?.getAttribute('aria-hidden')).toBe('true');
    expect(scenes[2]?.hasAttribute('role')).toBe(false);
    expect(scenes[2]?.hasAttribute('aria-labelledby')).toBe(false);
  });

  it('switches the compact caption from landmark to algorithm hook', () => {
    const problemId = ARRAY_MEMORY_PROBLEM_IDS[0];
    const spec = MEMORY_SCENE_VISUALS[problemId];
    const { container, rerender } = render(
      <MemorySceneSvg problemId={problemId} emphasis="story" />,
    );
    expect(container.textContent).toContain(spec.title);

    rerender(<MemorySceneSvg problemId={problemId} emphasis="algorithm" />);
    expect(container.textContent).toContain(spec.memoryHook);
  });

  it('can omit the outer card chrome for embedded hosts', () => {
    const problemId = 'prep-arrays-max-profit-selling-stocks' as const;
    const spec = MEMORY_SCENE_VISUALS[problemId];
    const { container } = render(
      <MemorySceneSvg problemId={problemId} emphasis="algorithm" framed={false} />,
    );
    const scene = container.querySelector<SVGSVGElement>(`[data-memory-scene="${problemId}"]`);

    expect(scene?.dataset.memoryFramed).toBe('false');
    expect(scene?.getAttribute('viewBox')).toBe('0 0 320 168');
    expect(container.textContent).toContain('CHEAPEST');
    expect(container.textContent).not.toContain(spec.memoryHook);
  });

  it('shows the seen map as value to index for Unsorted Two Sum', () => {
    const { container } = render(
      <MemorySceneSvg problemId="prep-arrays-two-sum" emphasis="algorithm" />,
    );

    expect(container.textContent).toContain('7 → index 0');
    expect(container.textContent).toContain('11 → index 1');
    expect(container.textContent).not.toContain('2 → 7');
  });

  it('draws the Product Forge order of operations instead of a generic product row', () => {
    const { container } = render(
      <MemorySceneSvg problemId="prep-arrays-self-exclude-product" emphasis="algorithm" />,
    );

    expect(container.textContent).toContain('EAST GOAT');
    expect(container.textContent).toContain('STAMP BEFORE');
    expect(container.textContent).toContain('then feed 7');
    expect(container.textContent).toContain('PRESS BEFORE');
    expect(container.textContent).toContain('0 jams divide');
    expect(container.textContent).toContain('Write left-before; multiply right-after.');
  });

  it('keeps every unframed array memory scene inside the 0 0 320 168 viewBox', () => {
    const { container } = render(
      <>
        {ARRAY_MEMORY_PROBLEM_IDS.map((id) => (
          <MemorySceneSvg key={id} problemId={id} framed={false} />
        ))}
      </>,
    );

    for (const id of ARRAY_MEMORY_PROBLEM_IDS) {
      const scene = container.querySelector<SVGSVGElement>(`[data-memory-scene="${id}"]`);
      expect(scene?.getAttribute('viewBox')).toBe('0 0 320 168');

      for (const text of scene?.querySelectorAll('text') ?? []) {
        if (text.closest('g[transform]')) continue;
        const y = Number(text.getAttribute('y'));
        expect(y, `${id} text "${text.textContent}" y=${y}`).toBeGreaterThanOrEqual(14);
        expect(y, `${id} text "${text.textContent}" y=${y}`).toBeLessThanOrEqual(164);
      }

      for (const rect of scene?.querySelectorAll('rect') ?? []) {
        const height = Number(rect.getAttribute('height') ?? 0);
        const transform = rect.parentElement?.getAttribute('transform') ?? '';
        const translateMatch = /translate\(([-\d.]+)\s+([-\d.]+)\)/.exec(transform);
        const y = translateMatch ? Number(translateMatch[2]) : Number(rect.getAttribute('y') ?? 0);
        expect(y + height, `${id} rect bottom=${y + height}`).toBeLessThanOrEqual(166);
      }

      for (const circle of scene?.querySelectorAll('circle') ?? []) {
        const cy = Number(circle.getAttribute('cy') ?? 0);
        const r = Number(circle.getAttribute('r') ?? 0);
        expect(cy + r, `${id} circle bottom=${cy + r}`).toBeLessThanOrEqual(166);
      }
    }
  });
});
