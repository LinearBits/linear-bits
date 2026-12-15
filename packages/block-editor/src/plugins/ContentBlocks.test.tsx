/**
 * @vitest-environment happy-dom
 */
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Block } from '../types';
import { BannerBlock, CardBlock, GalleryBlock } from './ContentBlocks';

const block = (type: string, props: Record<string, unknown>): Block => ({
  id: `${type}-1`,
  type,
  content: 'Heads up',
  props,
});

describe('content blocks with peer-stored data', () => {
  afterEach(cleanup);

  it('draws a card image only from a safe source', () => {
    const { container, rerender } = render(
      <CardBlock
        block={block('card', { image: 'data:text/html;base64,PGgxPg==' })}
        onUpdate={vi.fn()}
      />,
    );
    expect(container.querySelector('img')).toBeNull();
    rerender(
      <CardBlock
        block={block('card', { image: 'https://cdn.example/a.png' })}
        onUpdate={vi.fn()}
      />,
    );
    expect(container.querySelector('img')?.getAttribute('src')).toBe('https://cdn.example/a.png');
  });

  it('gives a gallery image no source when the stored URL is unsafe', () => {
    const { container } = render(
      <GalleryBlock
        block={block('gallery', {
          images: ['javascript:alert(1)', 'data:image/png;base64,iVBORw0KGgo='],
        })}
        onUpdate={vi.fn()}
      />,
    );
    const srcs = [...container.querySelectorAll('img')].map((img) => img.getAttribute('src'));
    expect(srcs).toEqual([null, 'data:image/png;base64,iVBORw0KGgo=']);
  });

  it('draws a banner with an unknown type as info instead of crashing', () => {
    const { container } = render(
      <BannerBlock block={block('banner', { type: 'tip' })} onUpdate={vi.fn()} />,
    );
    expect(container.textContent).toContain('info');
    expect(container.querySelector('svg')).not.toBeNull();
  });
});
