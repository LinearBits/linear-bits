/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { prepareSceneImageUpload } from './sceneImageUpload';
import { ArticleCoverUpload } from './ArticleCoverUpload';

vi.mock('./sceneImageUpload', () => ({
  prepareSceneImageUpload: vi.fn(),
}));

const preparedBlob = new Blob(['prepared cover'], { type: 'image/webp' });
beforeEach(() => {
  vi.mocked(prepareSceneImageUpload).mockResolvedValue({
    blob: preparedBlob,
    width: 100,
    height: 100,
  });
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    value: vi.fn(() => 'blob:cover-preview'),
  });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const cover = new File(['image bytes'], 'cover.png', { type: 'image/png' });

describe('ArticleCoverUpload', () => {
  it('previews a chosen image and saves its canonical path', async () => {
    const onCoverSrcChange = vi.fn();
    const onPendingChange = vi.fn();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ src: '/articles/covers/my-story.webp' }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const { rerender } = render(
      <ArticleCoverUpload
        slug="my-story"
        coverSrc=""
        onCoverSrcChange={onCoverSrcChange}
        onPendingChange={onPendingChange}
      />,
    );
    fireEvent.change(screen.getByLabelText('Choose article cover image'), {
      target: { files: [cover] },
    });
    expect(screen.getByAltText('Selected cover preview').getAttribute('src')).toBe(
      'blob:cover-preview',
    );
    expect(onPendingChange).toHaveBeenLastCalledWith(true);
    fireEvent.click(screen.getByRole('button', { name: 'Save cover to article assets' }));
    await waitFor(() =>
      expect(onCoverSrcChange).toHaveBeenCalledWith('/articles/covers/my-story.webp'),
    );
    await waitFor(() => expect(onPendingChange).toHaveBeenLastCalledWith(false));
    expect(prepareSceneImageUpload).toHaveBeenCalledWith(cover);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/__local/article-cover?slug=my-story');
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      body: preparedBlob,
      headers: { 'Content-Type': 'image/webp' },
    });
    expect(screen.getByRole('status').textContent).toContain(
      'public/articles/covers/my-story.webp',
    );
    rerender(
      <ArticleCoverUpload
        slug="renamed-story"
        coverSrc="/articles/covers/my-story.webp"
        onCoverSrcChange={onCoverSrcChange}
        onPendingChange={onPendingChange}
      />,
    );
    expect(onPendingChange).toHaveBeenLastCalledWith(true);
    expect(screen.getByRole('status').textContent).toContain('saved for my-story');
  });

  it('rejects multiple files and requires a deliberate replacement after a conflict', async () => {
    const onCoverSrcChange = vi.fn();
    const onPendingChange = vi.fn();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 409,
        json: async () => ({ error: 'A cover already exists for this slug.' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ src: '/articles/covers/my-story.webp' }),
      });
    vi.stubGlobal('fetch', fetchMock);
    render(
      <ArticleCoverUpload
        slug="my-story"
        coverSrc="/articles/covers/my-story.webp"
        onCoverSrcChange={onCoverSrcChange}
        onPendingChange={onPendingChange}
      />,
    );
    fireEvent.drop(screen.getByText('or drop one here').parentElement!, {
      dataTransfer: { files: [cover, cover] },
    });
    expect(screen.getByRole('alert').textContent).toContain('one cover image');
    fireEvent.drop(screen.getByText('or drop one here').parentElement!, {
      dataTransfer: { files: [cover] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save cover to article assets' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('already exists'));
    expect(onCoverSrcChange).not.toHaveBeenCalled();
    expect(screen.getByAltText('Current article cover')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Replace existing cover' }));
    await waitFor(() =>
      expect(onCoverSrcChange).toHaveBeenCalledWith('/articles/covers/my-story.webp'),
    );
    expect(fetchMock.mock.calls[1]?.[0]).toBe('/__local/article-cover?slug=my-story&replace=1');
  });

  it.each([
    ['photo.jpg', 'image/jpeg'],
    ['render.webp', 'image/webp'],
    ['unknown.png', 'application/octet-stream'],
  ])('prepares %s as a supported cover format', async (name, type) => {
    const upload = new File(['image bytes'], name, { type });
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue({ ok: true, json: async () => ({ src: '/articles/covers/demo.webp' }) }),
    );
    render(
      <ArticleCoverUpload
        slug="demo"
        coverSrc=""
        onCoverSrcChange={vi.fn()}
        onPendingChange={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText('Choose article cover image'), {
      target: { files: [upload] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save cover to article assets' }));
    await waitFor(() => expect(prepareSceneImageUpload).toHaveBeenCalled());
    expect(vi.mocked(prepareSceneImageUpload).mock.calls[0]?.[0]?.type).toBe(
      name.endsWith('.png') ? 'image/png' : type,
    );
  });

  it('reports a refused upload in plain words when the answer is not JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 413,
        json: async () => {
          throw new SyntaxError("Unexpected token '<'");
        },
      }),
    );
    render(
      <ArticleCoverUpload
        slug="my-story"
        coverSrc=""
        onCoverSrcChange={vi.fn()}
        onPendingChange={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText('Choose article cover image'), {
      target: { files: [cover] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save cover to article assets' }));
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('Cover could not be saved.'),
    );
    expect(screen.getByRole('alert').textContent).not.toContain('Unexpected token');
  });
});
