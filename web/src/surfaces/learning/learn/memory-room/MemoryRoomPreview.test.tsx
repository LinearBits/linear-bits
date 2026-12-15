/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import index from '@linearbits/shared/assets/catalog-image-variants.json';
import manifest from '@linearbits/shared/assets/catalog-manifest.json';
import { MemoryRoomPreview } from './MemoryRoomPreview';

const source = Object.values(
  manifest.assets as Record<string, { key: string; sha256: string }>,
).find(
  (value) =>
    value.key.startsWith('memory-room-previews/') && value.sha256.slice(0, 12) in index.assets,
)!;
const png = `/catalog/${source.key}`;
const scene = {
  id: 'two-sum',
  title: 'Two Sum',
  sceneName: 'Ledger',
  room: 'Ledger',
  anchor: 'a',
  imageSrc: png,
};

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe('MemoryRoomPreview', () => {
  it('shows the WebP preview, falls back to the PNG, then to the fallback panel', () => {
    vi.stubEnv('VITE_CATALOG_IMAGE_VARIANTS', 'true');
    const { container } = render(<MemoryRoomPreview visible scene={scene} />);
    const img = () => container.querySelector('img');

    expect(img()?.getAttribute('src')).toMatch(/\.w800\.[a-f0-9]{12}\.webp$/);
    fireEvent.error(img()!);
    expect(img()?.getAttribute('src')).toBe(png);
    expect(img()?.hasAttribute('srcset')).toBe(false);
    fireEvent.error(img()!);
    expect(img()).toBeNull();
    expect(container.querySelector('[data-image-state="fallback"]')).toBeTruthy();
  });

  it('shows the PNG itself while variants are off', () => {
    vi.stubEnv('VITE_CATALOG_IMAGE_VARIANTS', 'false');
    const { container } = render(<MemoryRoomPreview visible scene={scene} />);
    expect(container.querySelector('img')?.getAttribute('src')).toBe(png);
    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelector('[data-image-state="fallback"]')).toBeTruthy();
  });
});
