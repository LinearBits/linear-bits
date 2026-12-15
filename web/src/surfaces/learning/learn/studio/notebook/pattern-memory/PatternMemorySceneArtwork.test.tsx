/**
 * @vitest-environment happy-dom
 */
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PatternMemorySceneArtwork } from './PatternMemorySceneArtwork';
import { getPatternMemoryScene, PATTERN_MEMORY_SCENES } from './patternMemoryScenes';

describe('PatternMemorySceneArtwork', () => {
  it('renders all 24 scenes as accessible, individually authored SVG tableaus', () => {
    const { container } = render(
      <div>
        {PATTERN_MEMORY_SCENES.map((scene) => (
          <PatternMemorySceneArtwork key={scene.id} scene={scene} />
        ))}
      </div>,
    );

    const artworks = Array.from(
      container.querySelectorAll<SVGSVGElement>('svg[data-pattern-scene-art]'),
    );
    expect(PATTERN_MEMORY_SCENES).toHaveLength(24);
    expect(artworks).toHaveLength(24);

    const sceneIds: string[] = [];
    const titleIds: string[] = [];
    const descriptionIds: string[] = [];
    const titleText: string[] = [];
    const descriptionText: string[] = [];
    const tableauMarkers: string[] = [];

    PATTERN_MEMORY_SCENES.forEach((scene, index) => {
      const artwork = artworks[index];
      expect(artwork).toBeDefined();
      if (!artwork) return;

      expect(artwork.getAttribute('viewBox')).toBe('0 0 1200 720');
      expect(artwork.getAttribute('role')).toBe('img');
      expect(artwork.getAttribute('data-pattern-scene-art')).toBe(scene.id);

      const title = artwork.querySelector('title');
      const description = artwork.querySelector('desc');
      expect(title?.textContent).toContain(scene.title);
      expect(description?.textContent).toContain(scene.anchor);
      expect(description?.textContent).toContain(scene.mechanism);

      const titleId = title?.getAttribute('id') ?? '';
      const descriptionId = description?.getAttribute('id') ?? '';
      expect(titleId).not.toBe('');
      expect(descriptionId).not.toBe('');
      expect(artwork.getAttribute('aria-labelledby')).toBe(`${titleId} ${descriptionId}`);

      const primaryTableaus = artwork.querySelectorAll('[data-tableau]');
      expect(primaryTableaus).toHaveLength(1);
      expect(artwork.querySelector('.pms-art__motion')).not.toBeNull();

      sceneIds.push(scene.id);
      titleIds.push(titleId);
      descriptionIds.push(descriptionId);
      titleText.push(title?.textContent ?? '');
      descriptionText.push(description?.textContent ?? '');
      tableauMarkers.push(primaryTableaus[0]?.getAttribute('data-tableau') ?? '');
    });

    expect(new Set(sceneIds).size).toBe(24);
    expect(new Set(titleIds).size).toBe(24);
    expect(new Set(descriptionIds).size).toBe(24);
    expect(new Set(titleText).size).toBe(24);
    expect(new Set(descriptionText).size).toBe(24);
    expect(new Set(tableauMarkers).size).toBe(24);
    expect(tableauMarkers).not.toContain('');

    const allElementIds = Array.from(
      container.querySelectorAll<SVGElement>('[id]'),
      (element) => element.id,
    );
    expect(new Set(allElementIds).size).toBe(allElementIds.length);
  });

  it('shows all three DFS states and a visible back edge for directed cycle detection', () => {
    const scene = getPatternMemoryScene('cycle-detection');
    expect(scene?.id).toBe('pattern-directed-cycle-detection');
    if (!scene) throw new Error('Directed cycle scene must be registered');

    const { container } = render(<PatternMemorySceneArtwork scene={scene} />);
    const tableau = container.querySelector(
      '[data-tableau="directed-cycle-three-state-back-edge"]',
    );
    expect(tableau).not.toBeNull();

    const states = Array.from(tableau?.querySelectorAll('[data-node-state]') ?? [], (node) =>
      node.getAttribute('data-node-state'),
    );
    expect(states).toEqual(expect.arrayContaining(['white', 'gray', 'black']));

    const backEdge = tableau?.querySelector<SVGPathElement>('[data-edge="back-edge"]');
    expect(backEdge?.getAttribute('stroke')).toBe('#ff5575');
    expect(Number(backEdge?.getAttribute('stroke-width'))).toBeGreaterThanOrEqual(8);
    expect(backEdge?.getAttribute('marker-end')).toContain('url(');
    expect(tableau?.querySelector('.pms-art__motion--back-edge')).not.toBeNull();
  });
});
