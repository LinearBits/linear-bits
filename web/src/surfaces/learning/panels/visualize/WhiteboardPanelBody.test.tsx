// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import '@/shell/registerShellSurfaceSlots';
import { WhiteboardPanelBody } from './WhiteboardPanelBody';

vi.mock('@/surfaces/collaboration/collab/sync/useSubDocSync', () => ({
  useSubDocSync: () => ({
    payload: { elements: [] },
    dark: true,
    readOnly: false,
    isLive: true,
    rev: 1,
    remoteCursors: [{ peerId: 'peer-1', name: 'Alice', x: 200, y: 300 }],
    setPayload: vi.fn(),
  }),
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ canvasVariant: 'interview', problemFocused: false }),
}));

describe('WhiteboardPanelBody (Native)', () => {
  it('renders native whiteboard panel without Excalidraw DOM or wrapper', async () => {
    const { container } = render(<WhiteboardPanelBody />);
    const toolbar = await screen.findByRole('toolbar', { name: /Pen tools/i });
    expect(container.contains(toolbar)).toBe(true);
    expect(container.querySelector('.viz-whiteboard-panel')).not.toBeNull();
    expect(container.querySelector('.excalidraw')).toBeNull();
    expect(container.querySelector('.native-whiteboard-surface')).not.toBeNull();
    expect(
      container.querySelector('svg.idea-sketch-canvas, .idea-whiteboard-canvas'),
    ).not.toBeNull();
  });

  it('hides the live collaboration badge in the interview console', () => {
    render(<WhiteboardPanelBody />);
    expect(screen.queryByText(/Live/i)).toBeNull();
  });
});
