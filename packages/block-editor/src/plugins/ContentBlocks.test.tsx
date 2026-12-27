/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as toastBridge from '../toast';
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

describe('gallery uploads', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('keeps a removed picture removed and reports files that are not pictures', async () => {
    const push = vi.spyOn(toastBridge, 'pushAppToast').mockImplementation(() => {});
    const onUpdate = vi.fn();
    const at = (images: string[]) => block('gallery', { images });
    const { rerender } = render(
      <GalleryBlock block={at(['/a.png', '/b.png'])} onUpdate={onUpdate} />,
    );
    fireEvent.change(screen.getByLabelText('Add pictures'), {
      target: {
        files: [
          new File(['x'], 'c.png', { type: 'image/png' }),
          new File(['x'], 'd.txt', { type: 'text/plain' }),
        ],
      },
    });
    rerender(<GalleryBlock block={at(['/b.png'])} onUpdate={onUpdate} />);
    await waitFor(() => expect(onUpdate).toHaveBeenCalled());
    const { images } = onUpdate.mock.calls[0]![0].props;
    expect(images).toHaveLength(2);
    expect(images[0]).toBe('/b.png');
    expect(push).toHaveBeenCalledWith(expect.stringContaining('left out'), 'bad');
  });
});
