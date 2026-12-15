// @vitest-environment happy-dom

import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { sameOriginCatalogUrl } from '@linearbits/shared/assets';
import { SCENE_BOOK_TOPICS } from './sceneBookData';
import { SceneArtwork } from './sceneArtwork';
import type { SceneSample } from './sceneBookTypes';
import { isTwoSumFamilySceneId } from './twoSumFamilySceneArt';

const PLATE = '/catalog/learn-scenes/hash-brown-cafe.webp';
const PLATE_THUMB = '/catalog/learn-scenes/hash-brown-cafe.w256.webp';

vi.mock('@/content/_generated/sceneBookThumbnails', () => ({
  SCENE_BOOK_THUMBNAILS: {
    '/catalog/learn-scenes/hash-brown-cafe.webp': '/catalog/learn-scenes/hash-brown-cafe.w256.webp',
  },
}));

const imageSamples = SCENE_BOOK_TOPICS.flatMap((topic) =>
  topic.entries.flatMap((entry) => entry.samples.filter((sample) => sample.art.kind === 'image')),
);
const familySamples = SCENE_BOOK_TOPICS.flatMap((topic) =>
  topic.entries.flatMap((entry) =>
    entry.samples.filter((sample) => isTwoSumFamilySceneId(sample.id)),
  ),
);

const painted: SceneSample = {
  id: 'hash-brown-cafe',
  title: 'Hash Brown Café',
  trigger: 'Need, look, store',
  story: 'A painted plate still resolves through the thumbnail map.',
  art: { kind: 'image', src: PLATE },
  motifIds: [],
};

describe('SceneArtwork', () => {
  it('renders a distinct diagram for every linked problem slide', () => {
    expect(familySamples).toHaveLength(21);
    for (const sample of familySamples) {
      const view = render(<SceneArtwork sample={sample} />);
      expect(
        view.container.querySelector(`svg[data-scene-family-art="${sample.id}"]`),
      ).toBeTruthy();
      expect(view.container.querySelectorAll('svg text').length).toBeGreaterThan(2);
      view.unmount();
    }
  });

  it('uses local 256-pixel art only for image thumbnails', async () => {
    const { SCENE_BOOK_THUMBNAILS } = await vi.importActual<
      typeof import('@/content/_generated/sceneBookThumbnails')
    >('@/content/_generated/sceneBookThumbnails');
    for (const sample of imageSamples) {
      if (sample.art.kind !== 'image') continue;
      const original = sameOriginCatalogUrl(sample.art.src);
      expect(SCENE_BOOK_THUMBNAILS[original]).toMatch(/\.w256\.webp$/);
    }

    const thumb = render(<SceneArtwork sample={painted} className="scene-book__art--thumb" />);
    expect(thumb.container.firstElementChild?.getAttribute('style')).toContain(PLATE_THUMB);
    thumb.unmount();

    const hero = render(<SceneArtwork sample={painted} />);
    const style = hero.container.firstElementChild?.getAttribute('style') ?? '';
    expect(style).toContain(PLATE);
    expect(style).not.toContain('.w256.webp');
    hero.unmount();
  });
});
