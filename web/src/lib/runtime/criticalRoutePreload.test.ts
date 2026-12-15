import { describe, expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';
import { preloadImageUrl } from '../../../scripts/criticalRoutePreload.mjs';

const publicDir = fileURLToPath(new URL('../../../public/', import.meta.url));
const local = 'http://127.0.0.1:14322';
const imagePath = '/assets/memory-language/quiz/too-hot-too-cold.webp';

describe('critical route image preloads', () => {
  it('uses the current deployment for bundled images in canonical SEO metadata', () => {
    expect(preloadImageUrl(`https://linearbits.com${imagePath}`, local, publicDir)).toBe(imagePath);
    expect(
      preloadImageUrl(
        `https://www.linearbits.com${imagePath}?v=2`,
        'https://learn-dev.linearbits.com',
        publicDir,
      ),
    ).toBe(`${imagePath}?v=2`);
  });

  it('rewrites catalog CDN URLs onto same-origin /catalog', () => {
    const cdn = 'https://assets.linearbits.com/catalog/room.webp';
    expect(preloadImageUrl(cdn, local, publicDir)).toBe('/catalog/room.webp');
    const external = `https://example.com${imagePath}`;
    expect(preloadImageUrl(external, local, publicDir)).toBe(external);
  });

  it('keeps canonical images remote when they are absent from the bundle', () => {
    const image = 'https://linearbits.com/assets/missing-audit-image.webp';
    expect(preloadImageUrl(image, local, publicDir)).toBe(image);
  });
});
