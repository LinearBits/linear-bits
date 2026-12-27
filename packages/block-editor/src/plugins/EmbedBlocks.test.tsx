/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  BookmarkBlock,
  EmbedBlock,
  MapBlock,
  MermaidBlock,
  PDFBlock,
  pdfSourceOf,
  revokeEmbedBlob,
  SocialEmbedBlock,
} from './EmbedBlocks';
import { UNTRUSTED_FRAME_SANDBOX } from './embedFrame';
import { MAX_EMBED_FILE_BYTES } from '../local';
import * as toastBridge from '../toast';
import type { Block } from '../types';

afterEach(cleanup);

const block = (props: Record<string, unknown>): Block =>
  ({ id: 'b1', type: 'embed', content: '', props }) as Block;

describe('embed block URLs', () => {
  it('never loads a javascript: URL stored by another collaborator into the iframe', () => {
    const { container } = render(
      <EmbedBlock block={block({ url: 'javascript:alert(1)' })} onUpdate={vi.fn()} />,
    );
    expect(container.querySelector('iframe')).toBeNull();
  });

  it('frames another site in a sandbox, and never the app itself', () => {
    (
      window as unknown as { happyDOM: { settings: { fetch: { interceptor: unknown } } } }
    ).happyDOM.settings.fetch.interceptor = {
      beforeAsyncRequest: async () =>
        new Response('', { headers: { 'Content-Type': 'text/html' } }),
    };
    const { container, rerender } = render(
      <EmbedBlock block={block({ url: 'https://example.com/page' })} onUpdate={vi.fn()} />,
    );
    const frame = container.querySelector('iframe')!;
    expect(frame.getAttribute('src')).toBe('https://example.com/page');
    expect(frame.getAttribute('sandbox')).toBe(UNTRUSTED_FRAME_SANDBOX);

    rerender(
      <EmbedBlock
        block={block({ url: `${window.location.origin}/learn/settings` })}
        onUpdate={vi.fn()}
      />,
    );
    expect(container.querySelector('iframe')).toBeNull();
  });

  it('rejects a pasted javascript: URL and normalises a bare host to https', () => {
    const onUpdate = vi.fn();
    render(<EmbedBlock block={block({})} onUpdate={onUpdate} />);
    const input = screen.getByPlaceholderText('Paste URL...') as HTMLInputElement;

    input.value = 'javascript:alert(1)';
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onUpdate).not.toHaveBeenCalled();

    input.value = 'example.com/page';
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onUpdate).toHaveBeenCalledWith({ props: { url: 'https://example.com/page' } });
  });

  it('renders a stored javascript: social link as a dead anchor', () => {
    render(
      <SocialEmbedBlock
        block={block({ url: 'javascript:alert(1)', platform: 'twitter' })}
        onUpdate={vi.fn()}
      />,
    );
    expect(screen.getByText('javascript:alert(1)').getAttribute('href')).toBe('#');
  });
});

describe('bookmark block', () => {
  it('saves a pasted link without sending it to a third-party unfurl or favicon service', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const onUpdate = vi.fn();
    render(<BookmarkBlock block={block({})} onUpdate={onUpdate} />);
    const input = screen.getByPlaceholderText('Paste URL...') as HTMLInputElement;
    input.value = 'https://intranet.example.com/private/plan';
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(onUpdate).toHaveBeenCalledWith({
      props: {
        url: 'https://intranet.example.com/private/plan',
        title: 'intranet.example.com',
        description: 'Link preview - click to visit',
      },
    });
    fetchSpy.mockRestore();
  });

  it('does not load a Google favicon an older bookmark stored', () => {
    const { container, rerender } = render(
      <BookmarkBlock
        block={block({
          url: 'https://example.com/a',
          favicon: 'https://www.google.com/s2/favicons?domain=https%3A%2F%2Fexample.com%2Fa&sz=64',
        })}
        onUpdate={vi.fn()}
      />,
    );
    expect(container.querySelector('img')).toBeNull();
    rerender(
      <BookmarkBlock
        block={block({ url: 'https://example.com/a', favicon: 'https://example.com/icon.png' })}
        onUpdate={vi.fn()}
      />,
    );
    expect(container.querySelector('img')?.getAttribute('src')).toBe(
      'https://example.com/icon.png',
    );
  });
});

describe('PDF embed blobs', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('revokes only blob: object URLs', () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    revokeEmbedBlob('blob:http://localhost/pdf-1');
    revokeEmbedBlob('https://example.com/doc.pdf');
    expect(revoke).toHaveBeenCalledTimes(1);
    expect(revoke).toHaveBeenCalledWith('blob:http://localhost/pdf-1');
  });
});

describe('PDF block storage', () => {
  const PDF_BYTES = '%PDF-1.4 tiny';
  const PDF_DATA_URL = `data:application/pdf;base64,${btoa(PDF_BYTES)}`;

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('classifies stored URLs: inline PDF, expired blob, web link, and anything unsafe', () => {
    expect(pdfSourceOf(PDF_DATA_URL)).toEqual({ kind: 'inline', dataUrl: PDF_DATA_URL });
    expect(pdfSourceOf('blob:http://localhost/old')).toEqual({ kind: 'expired' });
    expect(pdfSourceOf('https://example.com/a.pdf')).toEqual({
      kind: 'web',
      url: 'https://example.com/a.pdf',
    });
    expect(pdfSourceOf('data:text/html;base64,PHNjcmlwdD4=')).toEqual({ kind: 'none' });
    expect(pdfSourceOf('javascript:alert(1)')).toEqual({ kind: 'none' });
    expect(pdfSourceOf(undefined)).toEqual({ kind: 'none' });
  });

  it('stores an upload as a data: URL that survives a reload, and drops the old blob', async () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const onUpdate = vi.fn();
    render(
      <PDFBlock
        block={block({ url: 'blob:http://localhost/pdf-1', filename: 'one.pdf' })}
        onUpdate={onUpdate}
      />,
    );
    const file = new File([PDF_BYTES], 'two.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByLabelText('Attach PDF again'), { target: { files: [file] } });
    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));
    expect(onUpdate).toHaveBeenCalledWith({ props: { url: PDF_DATA_URL, filename: 'two.pdf' } });
    expect(revoke).toHaveBeenCalledWith('blob:http://localhost/pdf-1');
  });

  it('labels a PDF the OS left untyped as a PDF', async () => {
    const onUpdate = vi.fn();
    render(<PDFBlock block={block({})} onUpdate={onUpdate} />);
    const file = new File([PDF_BYTES], 'scan.PDF', { type: '' });
    fireEvent.change(screen.getByLabelText('Upload PDF'), { target: { files: [file] } });
    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));
    expect(onUpdate.mock.calls[0]![0].props.url).toBe(PDF_DATA_URL);
  });

  it('refuses a PDF over the 1 MB note guard and a file that is not a PDF', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const toast = vi.spyOn(toastBridge, 'pushAppToast').mockImplementation(() => {});
    const onUpdate = vi.fn();
    render(<PDFBlock block={block({})} onUpdate={onUpdate} />);
    const input = screen.getByLabelText('Upload PDF');

    const big = new File(['x'], 'big.pdf', { type: 'application/pdf' });
    Object.defineProperty(big, 'size', { value: MAX_EMBED_FILE_BYTES + 1 });
    fireEvent.change(input, { target: { files: [big] } });
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringContaining('1 MB'), 'bad'));

    fireEvent.change(input, {
      target: { files: [new File(['hi'], 'notes.txt', { type: 'text/plain' })] },
    });
    expect(toast).toHaveBeenLastCalledWith('That file is not a PDF.', 'bad');
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it('shows a re-attach notice, not a broken frame, for a PDF kept only for an earlier visit', () => {
    const { container } = render(
      <PDFBlock
        block={block({ url: 'blob:http://localhost/gone', filename: 'slides.pdf' })}
        onUpdate={vi.fn()}
      />,
    );
    expect(screen.getByText(/This PDF was kept only for that visit/)).toBeTruthy();
    expect(screen.getByText('slides.pdf')).toBeTruthy();
    expect(container.querySelector('iframe')).toBeNull();
    expect(screen.queryByText('Open')).toBeNull();
  });

  it('previews and opens an inline PDF through a page-lifetime object URL', () => {
    // A stand-in for the object URL: happy-dom cannot load a blob: URL into a frame.
    const LIVE = 'about:blank#live-pdf';
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue(LIVE);
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const { container, unmount } = render(
      <PDFBlock block={block({ url: PDF_DATA_URL, filename: 'two.pdf' })} onUpdate={vi.fn()} />,
    );

    const blob = create.mock.calls[0]![0] as Blob;
    expect(blob.type).toBe('application/pdf');
    expect(blob.size).toBe(PDF_BYTES.length);
    expect(container.querySelector('iframe')?.getAttribute('src')).toBe(LIVE);
    expect(container.querySelector('object')).toBeNull();
    expect(screen.getByText('Open').getAttribute('href')).toBe(LIVE);
    const download = screen.getByText('Download');
    expect(download.getAttribute('download')).toBe('two.pdf');

    unmount();
    expect(revoke).toHaveBeenCalledWith(LIVE);
  });

  it('links a stored web PDF without framing the page it names', () => {
    const { container } = render(
      <PDFBlock
        block={block({ url: `${window.location.origin}/learn/settings` })}
        onUpdate={vi.fn()}
      />,
    );
    expect(container.querySelector('iframe')).toBeNull();
    expect(screen.getByText('Open').getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('never frames a stored non-PDF data: URL', () => {
    const { container } = render(
      <PDFBlock block={block({ url: 'data:text/html;base64,PHNjcmlwdD4=' })} onUpdate={vi.fn()} />,
    );
    expect(container.querySelector('iframe')).toBeNull();
    expect(screen.getByLabelText('Upload PDF')).toBeTruthy();
  });
});

describe('Mermaid block', () => {
  const mermaid = (content: string): Block =>
    ({ id: 'm1', type: 'mermaid', content, props: {} }) as Block;

  it('saves each edit with the block instead of only on Preview', () => {
    const onUpdate = vi.fn();
    render(<MermaidBlock block={mermaid('')} onUpdate={onUpdate} />);
    fireEvent.change(screen.getByPlaceholderText('graph TD...'), {
      target: { value: 'graph LR\n  A --> B' },
    });
    expect(onUpdate).toHaveBeenLastCalledWith({ content: 'graph LR\n  A --> B' });
  });

  it("shows a teammate's change to the saved diagram while editing", () => {
    const { rerender } = render(<MermaidBlock block={mermaid('')} onUpdate={vi.fn()} />);
    rerender(<MermaidBlock block={mermaid('graph TD\n  X --> Y')} onUpdate={vi.fn()} />);
    expect((screen.getByPlaceholderText('graph TD...') as HTMLTextAreaElement).value).toBe(
      'graph TD\n  X --> Y',
    );
  });
});

describe('link fields', () => {
  it('saves on leaving the field, keeps a port, and says why a link was refused', () => {
    const push = vi.spyOn(toastBridge, 'pushAppToast').mockImplementation(() => {});
    const onUpdate = vi.fn();
    render(<BookmarkBlock block={block({})} onUpdate={onUpdate} />);
    const field = screen.getByLabelText('Bookmark URL') as HTMLInputElement;
    field.value = 'javascript:alert(1)';
    fireEvent.blur(field);
    expect(onUpdate).not.toHaveBeenCalled();
    expect(push).toHaveBeenCalledTimes(1);
    field.value = 'example.com:8080/docs';
    fireEvent.blur(field);
    expect(onUpdate.mock.calls[0]![0].props.url).toBe('https://example.com:8080/docs');
    push.mockRestore();
  });

  it('explains a page that cannot be framed', () => {
    render(<EmbedBlock block={block({ url: window.location.href })} onUpdate={vi.fn()} />);
    expect(screen.getByText(/can’t be shown inside a note/)).toBeTruthy();
  });

  it('does not map an address of only spaces', () => {
    const onUpdate = vi.fn();
    render(<MapBlock block={block({})} onUpdate={onUpdate} />);
    const field = screen.getByLabelText('Map address') as HTMLInputElement;
    field.value = '   ';
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it('says where a social link opens', () => {
    render(
      <SocialEmbedBlock
        block={block({ url: 'https://x.com/a', platform: 'twitter' })}
        onUpdate={vi.fn()}
      />,
    );
    expect(screen.getByText('Opens on Twitter/X')).toBeTruthy();
    expect(screen.queryByText(/In production/)).toBeNull();
  });
});
