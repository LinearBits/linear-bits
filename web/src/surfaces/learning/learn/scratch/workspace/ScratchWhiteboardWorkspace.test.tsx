// @vitest-environment happy-dom

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent } from '@testing-library/react';
import { ScratchWhiteboardWorkspace } from './ScratchWhiteboardWorkspace';
import {
  resetMultiScratchesForTests,
  createScratch,
  getMultiScratches,
  useMultiScratches,
} from '@/store/persistence/multiScratchStore';
import type { WhiteboardPayload } from '@/lib/session/subdocProtocol';
import type { ToastAction } from '@/shell/ToastProvider';

function draw(svg: Element, at: number) {
  fireEvent.pointerDown(svg, { clientX: at, clientY: at, button: 0, pointerId: 1 });
  fireEvent.pointerMove(svg, { clientX: at + 50, clientY: at + 50, button: 0, pointerId: 1 });
  fireEvent.pointerUp(svg, { clientX: at + 50, clientY: at + 50, button: 0, pointerId: 1 });
}

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({
    openProblem: vi.fn(),
    enterBrowse: vi.fn(),
  }),
}));

const toast = vi.hoisted(() => ({
  push: vi.fn<(message: string, tone?: string, action?: ToastAction) => void>(),
}));
vi.mock('@/shell/ToastProvider', () => ({ useToast: () => toast }));

describe('ScratchWhiteboardWorkspace', () => {
  beforeEach(() => {
    localStorage.clear();
    resetMultiScratchesForTests();
    vi.clearAllMocks();
  });

  it('renders whiteboard title input and native canvas', async () => {
    const scratch = createScratch({
      title: 'System Architecture',
      type: 'whiteboard',
      content: '{"elements":[]}',
    });

    const { container } = render(<ScratchWhiteboardWorkspace scratch={scratch} />);

    expect(screen.getByDisplayValue('System Architecture')).toBeDefined();
    expect(await screen.findByRole('toolbar', { name: /Pen tools/i })).toBeTruthy();
    expect(container.querySelector('.native-whiteboard-surface')).toBeTruthy();
    expect(container.querySelector('svg.idea-sketch-canvas')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Export/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /Reset/i })).toBeDefined();
  });

  it('resets whiteboard canvas content on reset click', () => {
    const scratch = createScratch({
      title: 'Diagram',
      type: 'whiteboard',
      content: '{"elements":[{"id":"1"}]}',
    });

    render(<ScratchWhiteboardWorkspace scratch={scratch} />);

    const resetBtn = screen.getByRole('button', { name: /Reset/i });
    fireEvent.click(resetBtn);

    const scratches = getMultiScratches();
    const updated = scratches.find((s) => s.id === scratch.id)!;
    expect(updated.content).toBe('');
  });

  it('offers Undo after a reset, which puts the drawing back', () => {
    const drawing = '{"elements":[{"id":"1"}]}';
    const scratch = createScratch({ title: 'Diagram', type: 'whiteboard', content: drawing });

    render(<ScratchWhiteboardWorkspace scratch={scratch} />);
    fireEvent.click(screen.getByRole('button', { name: /Reset/i }));

    expect(toast.push).toHaveBeenCalledTimes(1);
    const [, , action] = toast.push.mock.calls[0]!;
    expect(action?.label).toBe('Undo');
    act(() => action!.onClick());

    expect(getMultiScratches().find((s) => s.id === scratch.id)!.content).toBe(drawing);
  });

  it('does not offer Undo when resetting an empty board', () => {
    const scratch = createScratch({ title: 'Blank', type: 'whiteboard', content: '' });

    render(<ScratchWhiteboardWorkspace scratch={scratch} />);
    fireEvent.click(screen.getByRole('button', { name: /Reset/i }));

    expect(toast.push).not.toHaveBeenCalled();
  });

  it('keeps strokes drawn in another view of the same board', async () => {
    const scratch = createScratch({ title: 'Shared', type: 'whiteboard', content: '' });
    // Two live views of one board — a second tab, or Quick Scratch over the page.
    function View({ label }: { label: string }) {
      const current = useMultiScratches().find((item) => item.id === scratch.id);
      return (
        <div data-view={label}>
          {current ? <ScratchWhiteboardWorkspace scratch={current} /> : null}
        </div>
      );
    }
    const { container } = render(
      <>
        <View label="a" />
        <View label="b" />
      </>,
    );
    expect(await screen.findAllByRole('toolbar', { name: /Pen tools/i })).toHaveLength(2);
    const canvas = (label: string) =>
      container.querySelector(`[data-view="${label}"] svg.idea-sketch-canvas`)!;
    const strokes = () =>
      (
        JSON.parse(
          getMultiScratches().find((s) => s.id === scratch.id)!.content,
        ) as WhiteboardPayload
      ).strokes ?? [];

    vi.useFakeTimers();
    try {
      draw(canvas('a'), 10);
      act(() => vi.advanceTimersByTime(300));
      expect(strokes()).toHaveLength(1);

      draw(canvas('b'), 120);
      act(() => vi.advanceTimersByTime(300));
      // View b's stroke lands on top of view a's instead of replacing it.
      expect(strokes()).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('triggers export download on export click', () => {
    const scratch = createScratch({
      title: 'Diagram',
      type: 'whiteboard',
      content: '{"elements":[{"id":"1"}]}',
    });

    const originalCreateObjectUrl = URL.createObjectURL;
    const originalRevokeObjectUrl = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => 'blob:mock-url');
    URL.revokeObjectURL = vi.fn();

    render(<ScratchWhiteboardWorkspace scratch={scratch} />);

    const exportBtn = screen.getByRole('button', { name: /Export/i });
    fireEvent.click(exportBtn);

    expect(URL.createObjectURL).toHaveBeenCalled();

    URL.createObjectURL = originalCreateObjectUrl;
    URL.revokeObjectURL = originalRevokeObjectUrl;
  });
});
