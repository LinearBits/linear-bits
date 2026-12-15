/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { IdeaBoardRunBar } from './IdeaBoardRunBar';
import type { IdeaBoardRun } from './useIdeaBoardRun';

const TITLES: Record<string, string> = { a: 'Intro', b: 'Problem', c: 'Wrap-up' };
const titleOf = (id: string) => TITLES[id] ?? '';

function makeRun(patch: Partial<IdeaBoardRun> = {}): IdeaBoardRun {
  const order = ['a', 'b', 'c'];
  return {
    status: 'idle',
    order,
    index: -1,
    activeId: null,
    stepProgress: 0,
    remainingMs: 0,
    stepElapsedMs: 0,
    measuredAt: Date.now(),
    stepMs: 0,
    planMs: 15 * 60_000,
    paceMinutes: 5,
    doneIds: new Set(),
    queuedIds: new Set(),
    mutedIds: new Set(),
    activeLinkIds: new Set(),
    canEdit: true,
    minutesFor: () => 5,
    runState: () => null,
    orderOf: (id: string) => (order.includes(id) ? order.indexOf(id) + 1 : null),
    get size() {
      return this.order.length;
    },
    inOrder(id: string) {
      return this.order.includes(id);
    },
    start: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    toggle: vi.fn(),
    next: vi.fn(),
    prev: vi.fn(),
    jump: vi.fn(),
    stop: vi.fn(),
    setPace: vi.fn(),
    toggleMute: vi.fn(),
    setMinutes: vi.fn(),
    syncToTimer: vi.fn(() => true),
    ...patch,
  };
}

const running = (patch: Partial<IdeaBoardRun> = {}) =>
  makeRun({
    status: 'running',
    index: 1,
    activeId: 'b',
    stepProgress: 0.2,
    remainingMs: 4 * 60_000,
    stepElapsedMs: 60_000,
    measuredAt: Date.now(),
    stepMs: 5 * 60_000,
    ...patch,
  });

describe('IdeaBoardRunBar', () => {
  it('shows only Play (and run-from-selected) while idle', () => {
    const run = makeRun();
    const { rerender } = render(
      <IdeaBoardRunBar run={run} titleOf={titleOf} canEdit onReveal={vi.fn()} selectedId={null} />,
    );
    expect(screen.getByText('3 cards · 15 min')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Run from selected card' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Play the board' }));
    expect(run.start).toHaveBeenCalledWith();

    rerender(
      <IdeaBoardRunBar run={run} titleOf={titleOf} canEdit onReveal={vi.fn()} selectedId="b" />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Run from selected card' }));
    expect(run.start).toHaveBeenLastCalledWith('b');
  });

  it('renders nothing idle for viewers or an empty board', () => {
    const { container, rerender } = render(
      <IdeaBoardRunBar
        run={makeRun()}
        titleOf={titleOf}
        canEdit={false}
        onReveal={vi.fn()}
        selectedId={null}
      />,
    );
    expect(container.firstChild).toBeNull();
    rerender(
      <IdeaBoardRunBar
        run={makeRun({ order: [] })}
        titleOf={titleOf}
        canEdit
        onReveal={vi.fn()}
        selectedId={null}
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('drives a running board', () => {
    const run = running();
    const onReveal = vi.fn();
    render(
      <IdeaBoardRunBar run={run} titleOf={titleOf} canEdit onReveal={onReveal} selectedId="c" />,
    );
    expect(screen.getByRole('toolbar', { name: 'Board run' }).dataset.status).toBe('running');
    expect(screen.getByText('04:00')).toBeTruthy();
    expect(screen.getByText('2/3')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Show Problem on the board' }));
    expect(onReveal).toHaveBeenCalledWith('b');
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(run.toggle).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Previous card' }));
    expect(run.prev).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Next card' }));
    expect(run.next).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'More minutes per card' }));
    expect(run.setPace).toHaveBeenLastCalledWith(6);
    fireEvent.click(screen.getByRole('button', { name: 'Fewer minutes per card' }));
    expect(run.setPace).toHaveBeenLastCalledWith(4);
    fireEvent.click(screen.getByRole('button', { name: 'Run from selected card' }));
    expect(run.start).toHaveBeenCalledWith('c');
    fireEvent.click(screen.getByRole('button', { name: 'Stop the run' }));
    expect(run.stop).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Sync to stage timer' }));
    expect(run.syncToTimer).toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toBe('Timer set to 3 stages');
  });

  it('says so when the stage timer is not reachable', () => {
    const run = running({ syncToTimer: vi.fn(() => false) });
    render(
      <IdeaBoardRunBar run={run} titleOf={titleOf} canEdit onReveal={vi.fn()} selectedId={null} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Sync to stage timer' }));
    expect(screen.getByRole('status').textContent).toBe(
      'The stage timer is not available on this board',
    );
  });

  it('resumes a paused run and bounds the pace stepper', () => {
    const run = running({ status: 'paused', paceMinutes: 1 });
    render(
      <IdeaBoardRunBar run={run} titleOf={titleOf} canEdit onReveal={vi.fn()} selectedId={null} />,
    );
    expect(screen.getByText(/Paused/)).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Fewer minutes per card' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Play the board' }));
    expect(run.toggle).toHaveBeenCalled();
  });

  it('shows read-only viewers the run without controls', () => {
    const onReveal = vi.fn();
    render(
      <IdeaBoardRunBar
        run={running({ canEdit: false })}
        titleOf={titleOf}
        canEdit={false}
        onReveal={onReveal}
        selectedId="c"
      />,
    );
    expect(screen.queryByRole('button', { name: 'Pause' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Next card' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Sync to stage timer' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show Problem on the board' }));
    expect(onReveal).toHaveBeenCalledWith('b');
  });

  it('offers replay, back and clear once finished', () => {
    const run = makeRun({ status: 'finished', index: 3 });
    render(
      <IdeaBoardRunBar run={run} titleOf={titleOf} canEdit onReveal={vi.fn()} selectedId={null} />,
    );
    expect(screen.getByText('Run finished · 3 cards')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back to the last card' }));
    expect(run.prev).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Clear the run' }));
    expect(run.stop).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Play the board' }));
    expect(run.start).toHaveBeenCalled();
  });

  it('formats the clock and plan length', () => {
    const { rerender } = render(
      <IdeaBoardRunBar
        run={makeRun({ planMs: 80 * 60_000 })}
        titleOf={titleOf}
        canEdit
        onReveal={vi.fn()}
        selectedId={null}
      />,
    );
    expect(screen.getByText('3 cards · 1 h 20 min')).toBeTruthy();
    rerender(
      <IdeaBoardRunBar
        run={makeRun({ planMs: 120 * 60_000 })}
        titleOf={titleOf}
        canEdit
        onReveal={vi.fn()}
        selectedId={null}
      />,
    );
    expect(screen.getByText('3 cards · 2 h')).toBeTruthy();
    // The countdown rounds up, so a running step never reads 00:00.
    rerender(
      <IdeaBoardRunBar
        run={running({ stepElapsedMs: 5 * 60_000 - 61_200 })}
        titleOf={titleOf}
        canEdit
        onReveal={vi.fn()}
        selectedId={null}
      />,
    );
    expect(screen.getByText('01:02')).toBeTruthy();
  });
});
