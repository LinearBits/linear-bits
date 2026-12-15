/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render } from '@testing-library/react';
import DOMPurify from 'dompurify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { blockRegistry } from '@linearbits/block-editor/blockRegistry';
import type { Block } from '@linearbits/block-editor/types';
import { ARTICLE_BLOCK } from './articleDocFormat';
import { registerArticleBlocks } from './articleBlockPlugins';

describe('house callout', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('stores only the inline markup a block keeps from a rich paste', () => {
    registerArticleBlocks();
    const Renderer = blockRegistry.get(ARTICLE_BLOCK.HOUSE_CALLOUT)!.Renderer!;
    const onUpdate = vi.fn();
    const block: Block = { id: 'c1', type: ARTICLE_BLOCK.HOUSE_CALLOUT, content: '', props: {} };
    const { container } = render(<Renderer block={block} onUpdate={onUpdate} />);
    const body = container.querySelector<HTMLElement>('[data-placeholder^="Write the callout"]')!;
    // happy-dom's parser breaks DOMPurify itself; what matters is the editor's inline config.
    const sanitize = vi.spyOn(DOMPurify, 'sanitize').mockImplementation(() => 'clean');
    body.innerHTML = '<font>Keep</font><img src="x">';
    fireEvent.input(body);
    expect(sanitize).toHaveBeenCalledWith(
      '<font>Keep</font><img src="x">',
      expect.objectContaining({ ALLOWED_ATTR: ['href'] }),
    );
    expect(onUpdate).toHaveBeenLastCalledWith({ content: 'clean' });
  });

  it('registers the interactive simulator block in the block editor with stack switching', () => {
    registerArticleBlocks();
    const Renderer = blockRegistry.get(ARTICLE_BLOCK.SIMULATOR)!.Renderer!;
    const onUpdate = vi.fn();
    const block: Block = {
      id: 's1',
      type: ARTICLE_BLOCK.SIMULATOR,
      content: 'Caption text',
      props: { simulatorId: 'z-score-univariate', title: '1. Z-Score Simulator' },
    };
    const { getByRole, getByText } = render(<Renderer block={block} onUpdate={onUpdate} />);
    expect(getByText('1. Z-Score Simulator')).toBeTruthy();
    fireEvent.click(getByRole('button', { name: /Stack \(26\)/i }));
    fireEvent.click(
      getByRole('button', { name: 'Select 4. Isolation-Based Anomaly Score (Isolation Forest)' }),
    );
    expect(onUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        props: expect.objectContaining({ simulatorId: 'isolation-forest' }),
      }),
    );
  });

  it('clears top-level block.content when clearing SimulatorBlock caption and blocks //evil links in SourcesBlock', () => {
    registerArticleBlocks();
    const SimRenderer = blockRegistry.get(ARTICLE_BLOCK.SIMULATOR)!.Renderer!;
    const onSimUpdate = vi.fn();
    const simBlock: Block = {
      id: 's2',
      type: ARTICLE_BLOCK.SIMULATOR,
      content: 'Stale caption',
      props: {
        simulatorId: 'z-score-univariate',
        title: '1. Z-Score Simulator',
        caption: 'Stale caption',
      },
    };
    const simView = render(<SimRenderer block={simBlock} onUpdate={onSimUpdate} />);
    const captionInput = simView.container.querySelectorAll('input')[1]!;
    fireEvent.change(captionInput, { target: { value: '' } });
    expect(onSimUpdate).toHaveBeenLastCalledWith({
      content: '',
      props: expect.objectContaining({ caption: '' }),
    });
    simView.unmount();

    const SourcesRenderer = blockRegistry.get(ARTICLE_BLOCK.SOURCES)!.Renderer!;
    const onSourcesUpdate = vi.fn();
    const sourcesBlock: Block = {
      id: 'src1',
      type: ARTICLE_BLOCK.SOURCES,
      content: '',
      props: { items: ['[Spoof](//evil.example/payload)'] },
    };
    const sanitize = vi.spyOn(DOMPurify, 'sanitize').mockImplementation((raw) => String(raw));
    const sourcesView = render(<SourcesRenderer block={sourcesBlock} onUpdate={onSourcesUpdate} />);
    const editable = sourcesView.container.querySelector<HTMLElement>('[contenteditable="true"]')!;
    editable.innerHTML = '[Spoof](//evil.example/payload)';
    fireEvent.blur(editable);
    expect(onSourcesUpdate).not.toHaveBeenCalled();

    editable.innerHTML = '[Paper](https://example.org/paper.pdf)';
    fireEvent.blur(editable);
    expect(onSourcesUpdate).toHaveBeenCalledWith({
      props: {
        items: [
          '<a href="https://example.org/paper.pdf" target="_blank" rel="noopener noreferrer">Paper</a>',
        ],
      },
    });
    sanitize.mockRestore();
  });
});
