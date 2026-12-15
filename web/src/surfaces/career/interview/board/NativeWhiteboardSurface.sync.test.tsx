// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { WhiteboardPayload } from '@/lib/session/subdocProtocol';
import { NativeWhiteboardSurface } from './NativeWhiteboardSurface';

const PEER = '#1e293b|2|500,500 600,600';

function payload(strokes: string[]): WhiteboardPayload {
  return { strokes, sysElements: [], elements: [], appState: { strokes }, files: {} };
}

function draw(svg: Element) {
  fireEvent.pointerDown(svg, { clientX: 10, clientY: 10, button: 0, pointerId: 1 });
  fireEvent.pointerMove(svg, { clientX: 60, clientY: 60, button: 0, pointerId: 1 });
  fireEvent.pointerUp(svg, { clientX: 60, clientY: 60, button: 0, pointerId: 1 });
}

function lastStrokes(onChange: ReturnType<typeof vi.fn>): string[] {
  return (onChange.mock.calls.at(-1)![0] as WhiteboardPayload).strokes ?? [];
}

/** Select tool, then press on the stroke through (x, y). */
function grab(container: HTMLElement, x: number, y: number) {
  fireEvent.click(screen.getByRole('button', { name: 'Select (V)' }));
  const svg = container.querySelector('svg.idea-sketch-canvas')!;
  fireEvent.pointerDown(svg, { button: 0, pointerId: 2, clientX: x, clientY: y });
  return svg;
}

const LINE_A = '#1e293b|2|100,100 200,200';
const LINE_B = '#dc2626|2|300,100 400,200';
const LINE_C = '#16a34a|2|500,100 600,200';

describe('NativeWhiteboardSurface pending edits', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('keeps a stroke still in the debounce when a peer update arrives', () => {
    const onChange = vi.fn();
    const { container, rerender } = render(
      <NativeWhiteboardSurface initialData={payload([])} remoteRev={1} onChange={onChange} />,
    );
    draw(container.querySelector('svg.idea-sketch-canvas')!);
    rerender(
      <NativeWhiteboardSurface initialData={payload([PEER])} remoteRev={2} onChange={onChange} />,
    );
    act(() => vi.advanceTimersByTime(200));
    const strokes = lastStrokes(onChange);
    expect(strokes).toContain(PEER);
    expect(strokes).toHaveLength(2);
  });

  it('does not cancel the pending write when the parent passes a new onChange', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { container, rerender } = render(<NativeWhiteboardSurface onChange={first} />);
    draw(container.querySelector('svg.idea-sketch-canvas')!);
    rerender(<NativeWhiteboardSurface onChange={second} />);
    act(() => vi.advanceTimersByTime(200));
    expect(first).not.toHaveBeenCalled();
    expect(lastStrokes(second)).toHaveLength(1);
  });

  it("undoes only this user's stroke: a peer's new one stays, one a peer erased stays gone", () => {
    const onChange = vi.fn();
    const { container, rerender } = render(
      <NativeWhiteboardSurface initialData={payload([LINE_A])} remoteRev={1} onChange={onChange} />,
    );
    draw(container.querySelector('svg.idea-sketch-canvas')!);
    act(() => vi.advanceTimersByTime(200));
    const mine = lastStrokes(onChange).find((stroke) => stroke !== LINE_A)!;
    rerender(
      <NativeWhiteboardSurface
        initialData={payload([mine, PEER])}
        remoteRev={2}
        onChange={onChange}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Undo last change' }));
    act(() => vi.advanceTimersByTime(200));
    expect(lastStrokes(onChange)).toEqual([PEER]);
  });

  it('keeps one of two identical strokes when the other was erased before a peer update', () => {
    const onChange = vi.fn();
    const { container, rerender } = render(
      <NativeWhiteboardSurface
        initialData={payload([LINE_A, LINE_A])}
        remoteRev={1}
        onChange={onChange}
      />,
    );
    const svg = grab(container, 150, 150);
    fireEvent.pointerUp(svg, { button: 0, pointerId: 2, clientX: 150, clientY: 150 });
    fireEvent.click(screen.getByRole('button', { name: 'Delete selection' }));
    rerender(
      <NativeWhiteboardSurface
        initialData={payload([LINE_A, LINE_A, PEER])}
        remoteRev={2}
        onChange={onChange}
      />,
    );
    act(() => vi.advanceTimersByTime(200));
    expect(lastStrokes(onChange)).toEqual([LINE_A, PEER]);
  });

  it('deletes the selected stroke, not the one now at its old index, after a peer edit', () => {
    const onChange = vi.fn();
    const { container, rerender } = render(
      <NativeWhiteboardSurface
        initialData={payload([LINE_A, LINE_B, LINE_C])}
        remoteRev={1}
        onChange={onChange}
      />,
    );
    const svg = grab(container, 550, 150);
    fireEvent.pointerUp(svg, { button: 0, pointerId: 2, clientX: 550, clientY: 150 });
    rerender(
      <NativeWhiteboardSurface
        initialData={payload([LINE_B, LINE_C])}
        remoteRev={2}
        onChange={onChange}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Delete selection' }));
    act(() => vi.advanceTimersByTime(200));
    expect(lastStrokes(onChange)).toEqual([LINE_B]);
  });

  it('moves the grabbed stroke even when a peer edit shifts the list mid-drag', () => {
    const onChange = vi.fn();
    const { container, rerender } = render(
      <NativeWhiteboardSurface
        initialData={payload([LINE_A, LINE_B, LINE_C])}
        remoteRev={1}
        onChange={onChange}
      />,
    );
    const svg = grab(container, 550, 150);
    rerender(
      <NativeWhiteboardSurface
        initialData={payload([LINE_B, LINE_C])}
        remoteRev={2}
        onChange={onChange}
      />,
    );
    fireEvent.pointerMove(svg, { button: 0, pointerId: 2, clientX: 560, clientY: 150 });
    fireEvent.pointerUp(svg, { button: 0, pointerId: 2, clientX: 560, clientY: 150 });
    act(() => vi.advanceTimersByTime(200));
    expect(lastStrokes(onChange)).toEqual([LINE_B, '#16a34a|2|510,100 610,200']);
  });

  it('commits a quick flick that lets go before the board re-renders', () => {
    const onChange = vi.fn();
    const { container } = render(
      <NativeWhiteboardSurface initialData={payload([LINE_A])} remoteRev={1} onChange={onChange} />,
    );
    const svg = grab(container, 150, 150);
    act(() => {
      fireEvent.pointerMove(svg, { button: 0, pointerId: 2, clientX: 170, clientY: 150 });
      fireEvent.pointerUp(svg, { button: 0, pointerId: 2, clientX: 170, clientY: 150 });
    });
    act(() => vi.advanceTimersByTime(200));
    expect(lastStrokes(onChange)).toEqual(['#1e293b|2|120,100 220,200']);
  });

  it('seeds once from initialData without remoteRev: a new object per render keeps edits', () => {
    const onChange = vi.fn();
    const { container, rerender } = render(
      <NativeWhiteboardSurface initialData={payload([LINE_A])} onChange={onChange} />,
    );
    draw(container.querySelector('svg.idea-sketch-canvas')!);
    rerender(<NativeWhiteboardSurface initialData={payload([LINE_A])} onChange={onChange} />);
    expect(container.querySelectorAll('.idea-sketch__path').length).toBe(2);
    act(() => vi.advanceTimersByTime(200));
    expect(lastStrokes(onChange)).toHaveLength(2);
  });

  it('ignores tool shortcuts that carry a modifier key', () => {
    const { container } = render(<NativeWhiteboardSurface />);
    fireEvent.keyDown(window, { key: 'c', metaKey: true });
    const pressed = [...container.querySelectorAll('button[aria-pressed="true"]')].map(
      (button) => button.getAttribute('aria-label') ?? '',
    );
    expect(pressed.some((label) => /^pen/i.test(label))).toBe(true);
    expect(pressed.some((label) => /ellipse/i.test(label))).toBe(false);
  });
});
