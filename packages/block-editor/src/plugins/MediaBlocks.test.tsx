/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { FileBlock, ImageBlock, VideoBlock } from './MediaBlocks';
import { UNTRUSTED_FRAME_SANDBOX } from './embedFrame';
import { MAX_EMBED_FILE_BYTES } from '../local';
import * as toastBridge from '../toast';
import type { Block } from '../types';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('video block frame', () => {
  beforeAll(() => {
    // The frames point at real hosts: answer them locally instead of fetching.
    (
      window as unknown as { happyDOM: { settings: { fetch: { interceptor: unknown } } } }
    ).happyDOM.settings.fetch.interceptor = {
      beforeAsyncRequest: async () =>
        new Response('', { headers: { 'Content-Type': 'text/html' } }),
    };
  });

  const frameFor = (url: string) => {
    const block = { id: 'v1', type: 'video', content: '', props: { url } } as Block;
    const { container, unmount } = render(<VideoBlock block={block} onUpdate={vi.fn()} />);
    const frame = container.querySelector('iframe')!;
    const attrs = { src: frame.getAttribute('src'), sandbox: frame.getAttribute('sandbox') };
    unmount();
    return attrs;
  };

  it('plays a recognised provider through its own player', () => {
    expect(frameFor('https://youtu.be/dQw4w9WgXcQ')).toEqual({
      src: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
      sandbox: null,
    });
  });

  it('sandboxes any other host and never frames the app itself', () => {
    expect(frameFor('https://example.com/clip')).toEqual({
      src: 'https://example.com/clip',
      sandbox: UNTRUSTED_FRAME_SANDBOX,
    });
    expect(frameFor(`${window.location.origin}/learn/settings`).src).toBeNull();
    expect(frameFor('/learn/settings').src).toBeNull();
  });
});

describe('image block resize', () => {
  function pointer(type: string, pageX: number): Event {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 });
    Object.defineProperty(event, 'pageX', { value: pageX });
    return event;
  }

  function renderImage(props: Record<string, unknown> = {}) {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.tagName === 'IMG' ? 200 : 1000;
    });
    const onUpdate = vi.fn();
    const block = {
      id: 'b1',
      type: 'image',
      content: '',
      props: { url: 'https://x.test/a.png', ...props },
    };
    const view = render(<ImageBlock block={block as Block} onUpdate={onUpdate} />);
    fireEvent.load(view.container.querySelector('img')!);
    return { ...view, onUpdate };
  }

  it('saves once, at the width where the drag was released', () => {
    const { getByRole, onUpdate } = renderImage();
    const handle = getByRole('slider', { name: 'Image width' });

    fireEvent(handle, pointer('pointerdown', 0));
    fireEvent(document, pointer('pointermove', 100));
    fireEvent(document, pointer('pointermove', 300));
    expect(onUpdate).not.toHaveBeenCalled();
    fireEvent(document, pointer('pointerup', 300));

    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onUpdate).toHaveBeenLastCalledWith({ props: expect.objectContaining({ width: 50 }) });
  });

  it('resizes from the keyboard', () => {
    const { getByRole, onUpdate } = renderImage({ width: 50 });
    const handle = getByRole('slider', { name: 'Image width' });
    expect(handle.getAttribute('aria-valuenow')).toBe('50');
    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    expect(onUpdate).toHaveBeenLastCalledWith({ props: expect.objectContaining({ width: 55 }) });
    fireEvent.keyDown(handle, { key: 'Home' });
    expect(onUpdate).toHaveBeenLastCalledWith({ props: expect.objectContaining({ width: 10 }) });
  });
});

describe('image and video captions', () => {
  it('stores typed caption text escaped and shows it back as text', () => {
    const onUpdate = vi.fn();
    const block = {
      id: 'b1',
      type: 'image',
      content: 'AT&amp;T &lt;b&gt;',
      props: { url: 'https://x.test/a.png' },
    };
    const { getByLabelText, container } = render(
      <ImageBlock block={block as Block} onUpdate={onUpdate} />,
    );
    const caption = getByLabelText('Image caption') as HTMLInputElement;
    expect(caption.value).toBe('AT&T <b>');
    // The caption is the alt text until one is written.
    expect(container.querySelector('img')!.getAttribute('alt')).toBe('AT&T <b>');
    fireEvent.change(caption, { target: { value: 'Vector<int> & co' } });
    expect(onUpdate).toHaveBeenLastCalledWith({ content: 'Vector&lt;int&gt; &amp; co' });

    fireEvent.change(getByLabelText('Image alt text'), { target: { value: 'A chart' } });
    expect(onUpdate).toHaveBeenLastCalledWith({
      props: expect.objectContaining({ alt: 'A chart' }),
    });
  });

  it('escapes a video caption the same way', () => {
    const onUpdate = vi.fn();
    const block = {
      id: 'v1',
      type: 'video',
      content: '',
      props: { url: 'https://youtu.be/dQw4w9WgXcQ' },
    };
    const { getByLabelText } = render(<VideoBlock block={block as Block} onUpdate={onUpdate} />);
    fireEvent.change(getByLabelText('Video caption'), { target: { value: 'a<b' } });
    expect(onUpdate).toHaveBeenLastCalledWith({ content: 'a&lt;b' });
  });
});

describe('file block upload', () => {
  function upload(file: File) {
    const onUpdate = vi.fn();
    const block = { id: 'f1', type: 'file', content: '', props: {} };
    const { container } = render(<FileBlock block={block as Block} onUpdate={onUpdate} />);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    fireEvent.change(input);
    return onUpdate;
  }

  it('embeds a small file as a data URL', async () => {
    const onUpdate = upload(new File(['hello'], 'a.txt', { type: 'text/plain' }));
    await waitFor(() => expect(onUpdate).toHaveBeenCalled());
    expect(onUpdate.mock.calls[0]![0].props.url).toMatch(/^data:/);
  });

  it('refuses a file too large to keep in browser storage', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const toast = vi.spyOn(toastBridge, 'pushAppToast').mockImplementation(() => {});
    const big = new File(['x'], 'big.bin');
    Object.defineProperty(big, 'size', { value: MAX_EMBED_FILE_BYTES + 1 });
    const onUpdate = upload(big);
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringContaining('1 MB'), 'bad'));
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it('offers a stored file for download only when it is not a page, SVG or script', () => {
    const hrefFor = (url: string) => {
      const block = { id: 'f1', type: 'file', content: '', props: { url, name: 'invoice' } };
      const { container, unmount } = render(
        <FileBlock block={block as Block} onUpdate={vi.fn()} />,
      );
      const href = container.querySelector('a[title="Download"]')?.getAttribute('href') ?? null;
      unmount();
      return href;
    };
    expect(hrefFor('data:text/html;base64,PGgxPg==')).toBeNull();
    expect(hrefFor('DATA:image/svg+xml,<svg/>')).toBeNull();
    expect(hrefFor('data:application/octet-stream;base64,AAAA')).toBeNull();
    expect(hrefFor('data:text/xsl;base64,AAAA')).toBeNull();
    expect(hrefFor('data:,<script>alert(1)</script>')).toBeNull();
    expect(hrefFor('javascript:alert(1)')).toBeNull();
    expect(hrefFor('data:application/pdf;base64,JVBERg==')).toBe(
      'data:application/pdf;base64,JVBERg==',
    );
    expect(hrefFor('data:text/plain;charset=utf-8,hello')).toBe(
      'data:text/plain;charset=utf-8,hello',
    );
    expect(hrefFor('data:text/csv,a,b')).toBe('data:text/csv,a,b');
    expect(hrefFor('data:application/json,{"ok":true}')).toBe('data:application/json,{"ok":true}');
    expect(hrefFor('data:image/png;base64,iVBOR')).toBe('data:image/png;base64,iVBOR');
    expect(hrefFor('data:image/webp;base64,UklGR')).toBe('data:image/webp;base64,UklGR');
    expect(hrefFor('data:image/avif;base64,AAAA')).toBe('data:image/avif;base64,AAAA');
    expect(hrefFor('https://files.example/a.zip')).toBe('https://files.example/a.zip');
  });

  it('sanitizes download filenames against traversal, control chars, and active extensions', () => {
    const downloadFor = (name: unknown) => {
      const block = {
        id: 'f1',
        type: 'file',
        content: '',
        props: { url: 'data:text/plain,hello', name },
      };
      const { container, unmount } = render(
        <FileBlock block={block as Block} onUpdate={vi.fn()} />,
      );
      const dl = container.querySelector('a[title="Download"]')?.getAttribute('download') ?? null;
      unmount();
      return dl;
    };
    expect(downloadFor('report.pdf')).toBe('report.pdf');
    expect(downloadFor('../dir/evil.html')).toBe('_dir_evil.html.txt');
    expect(downloadFor('sub\\page.HTM')).toBe('sub_page.HTM.txt');
    expect(downloadFor('bad\u0000\nfile.svg')).toBe('badfile.svg.txt');
    expect(downloadFor('payload.xhtml')).toBe('payload.xhtml.txt');
    expect(downloadFor('feed.xml')).toBe('feed.xml.txt');
    expect(downloadFor('sheet.xsl')).toBe('sheet.xsl.txt');
    expect(downloadFor('run.js')).toBe('run.js.txt');
    expect(downloadFor('mod.mjs')).toBe('mod.mjs.txt');
    expect(downloadFor('...')).toBe('');
  });
});

describe('media block input', () => {
  const at = (type: string, props: Record<string, unknown>) =>
    ({ id: 'x', type, content: '', props }) as Block;

  it('saves a video address only when it is one, and completes a bare host', () => {
    const push = vi.spyOn(toastBridge, 'pushAppToast').mockImplementation(() => {});
    const onUpdate = vi.fn();
    const { getByLabelText } = render(<VideoBlock block={at('video', {})} onUpdate={onUpdate} />);
    const field = getByLabelText('Video URL');
    fireEvent.blur(field);
    expect(onUpdate).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
    fireEvent.change(field, { target: { value: 'javascript:alert(1)' } });
    fireEvent.blur(field);
    expect(onUpdate).not.toHaveBeenCalled();
    expect(push).toHaveBeenCalledTimes(1);
    fireEvent.change(field, { target: { value: 'youtu.be/abcdefghijk' } });
    fireEvent.blur(field);
    expect(onUpdate).toHaveBeenCalledWith({ props: { url: 'https://youtu.be/abcdefghijk' } });
  });

  it('asks again for a video an older editor saved as #', () => {
    const { getByLabelText } = render(
      <VideoBlock block={at('video', { url: '#' })} onUpdate={vi.fn()} />,
    );
    expect(getByLabelText('Video URL')).toBeTruthy();
  });

  it('says when an image could not be loaded', () => {
    const { container, getByRole } = render(
      <ImageBlock block={at('image', { url: '/gone.png' })} onUpdate={vi.fn()} />,
    );
    fireEvent.error(container.querySelector('img')!);
    expect(getByRole('status').textContent).toContain('could not be loaded');
  });
});
