// @vitest-environment happy-dom
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import manifest from '@linearbits/shared/assets/catalog-manifest.json';
import {
  PEG_SCENE_CAST,
  PegSceneCast,
  pegSceneCharacter,
  type PegSceneCharacter,
} from './PegSceneCast';

const directory = dirname(fileURLToPath(import.meta.url));
const manifestAssets = manifest.assets as unknown as Record<
  string,
  { sha256: string; width: number; height: number } | undefined
>;

describe('Big O City scene cast', () => {
  it('bundles the exact six original character sheets recorded in the asset catalog', () => {
    for (const [id, art] of Object.entries(PEG_SCENE_CAST)) {
      const bytes = readFileSync(resolve(directory, 'assets', `${id}.webp`));
      const original = manifestAssets[`pattern-verse/characters/${art.source}.webp`];
      expect(original).toBeDefined();
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(original!.sha256);
      const [x, y, width, height] = art.viewBox.split(' ').map(Number);
      expect(x! + width!).toBeLessThanOrEqual(original!.width);
      expect(y! + height!).toBeLessThanOrEqual(original!.height);
    }
  });

  it('clips full figures with unique SVG references instead of showing portrait cards', () => {
    const { container } = render(
      <svg>
        {Object.keys(PEG_SCENE_CAST).map((id) => (
          <PegSceneCast key={id} character={id as PegSceneCharacter} x={0} y={0} />
        ))}
      </svg>,
    );
    const ids = new Set(Array.from(container.querySelectorAll('clipPath'), (clip) => clip.id));
    expect(ids.size).toBe(6);
    for (const picture of container.querySelectorAll('image')) {
      const reference = picture.getAttribute('clip-path')!.slice(5, -1);
      expect(ids.has(reference)).toBe(true);
    }
  });

  it('keeps each object associated with the same character across surfaces', () => {
    expect(pegSceneCharacter('zap')).toBe('link');
    expect(pegSceneCharacter('moon')).toBe('tya');
    expect(pegSceneCharacter('tya-twins')).toBe('leo');
    expect(pegSceneCharacter('guitar')).toBe('bruno');
  });
});
