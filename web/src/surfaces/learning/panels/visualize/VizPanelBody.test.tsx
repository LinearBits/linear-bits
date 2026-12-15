/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { VizPanelBody } from './VizPanelBody';

const frames = [
  { move: { type: 'START', caption: 'start', note: '', tone: 'neutral' }, state: { l: 0, r: 4 } },
  { move: { type: 'DONE', caption: 'done', note: '', tone: 'good' }, state: { l: 2, r: 2 } },
];

vi.mock('@/store/workspace', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/store/workspace')>()),
  useWorkspaceNavigation: () => ({ mode: 'workspace' }),
}));

vi.mock('@/surfaces/collaboration/collab/sync/useCanvasFrameFollow', () => ({
  useCanvasFrameFollow: () => {},
}));

vi.mock('../shared/highlightFrameChanges', () => ({ useHighlightFrameChanges: () => true }));

vi.mock('@/surfaces/collaboration/canvas', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/surfaces/collaboration/canvas')>();
  return {
    ...actual,
    useCanvasStatic: () => ({
      plugin: {
        meta: { id: 'demo', title: 'Demo', static: false },
        inputs: [{ id: 'sample', label: 'Sample', value: {} }],
        View: () => <div className="board-area">board</div>,
      },
      item: { id: 'demo', courseId: 'algorithms' },
      inputId: 'sample',
      selectedNode: null,
      setSelectedNode: () => {},
    }),
    useCanvasFrame: () => ({
      frames,
      frame: frames[1],
      player: { index: 1 },
      changedKeys: ['l', 'r'],
    }),
  };
});

describe('VizPanelBody', () => {
  it('keeps the default delta strip outside the fit box', () => {
    const { container } = render(<VizPanelBody showTransport={false} />);

    const card = container.querySelector('.viz-panel-card');
    const fitBox = container.querySelector('.viz-fit-box');
    const deltaStrip = container.querySelector('.viz-delta-strip');
    expect(card).not.toBeNull();
    expect(fitBox).not.toBeNull();
    expect(deltaStrip).not.toBeNull();
    expect(card!.contains(fitBox)).toBe(true);
    expect(card!.contains(deltaStrip)).toBe(true);
    expect(fitBox!.contains(deltaStrip)).toBe(false);
    expect(card!.classList.contains('viz-fit-box')).toBe(false);
    expect(fitBox!.querySelector('.board-area')).not.toBeNull();
    expect(deltaStrip!.textContent).toContain('Δ l');
    expect(deltaStrip!.textContent).toContain('Δ r');
  });

  it('can hide the delta strip without removing the fitted board', () => {
    const { container } = render(<VizPanelBody showTransport={false} showDeltaStrip={false} />);

    expect(container.querySelector('.viz-delta-strip')).toBeNull();
    expect(container.querySelector('.viz-fit-box .board-area')).not.toBeNull();
  });
});
