/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { setStudioSpineApi } from '@/store/study/studioSpineStore';
import { StudioStageKeys } from './StudioStageKeys';

describe('StudioStageKeys', () => {
  const onSelect = vi.fn();

  beforeEach(() => {
    onSelect.mockReset();
    setStudioSpineApi({
      presentNodeIds: new Set(['overview', 'run']),
      activeNodeId: 'overview',
      completedNodeIds: new Set(),
      onSelect,
    });
  });

  afterEach(() => {
    cleanup();
    setStudioSpineApi(null);
  });

  it('steps Understand → Run with ↓ and back with ↑', () => {
    render(<StudioStageKeys />);

    act(() => {
      fireEvent.keyDown(window, { key: 'ArrowDown' });
    });
    expect(onSelect).toHaveBeenCalledWith('run');

    onSelect.mockReset();
    setStudioSpineApi({
      presentNodeIds: new Set(['overview', 'run']),
      activeNodeId: 'run',
      completedNodeIds: new Set(),
      onSelect,
    });

    act(() => {
      fireEvent.keyDown(window, { key: 'ArrowUp' });
    });
    expect(onSelect).toHaveBeenCalledWith('overview');
  });

  it('does not steal ← / → (problem paging owns those)', () => {
    render(<StudioStageKeys />);

    act(() => {
      fireEvent.keyDown(window, { key: 'ArrowRight' });
      fireEvent.keyDown(window, { key: 'ArrowLeft' });
    });
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('clamps at the ends of the spine', () => {
    render(<StudioStageKeys />);

    act(() => {
      fireEvent.keyDown(window, { key: 'ArrowUp' });
    });
    expect(onSelect).not.toHaveBeenCalled();

    setStudioSpineApi({
      presentNodeIds: new Set(['overview', 'run']),
      activeNodeId: 'run',
      completedNodeIds: new Set(),
      onSelect,
    });

    act(() => {
      fireEvent.keyDown(window, { key: 'ArrowDown' });
    });
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('leaves ↑ / ↓ to an open modal and to roving widgets', () => {
    render(<StudioStageKeys />);
    const modal = document.createElement('div');
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    const next = document.createElement('button');
    modal.append(next);
    document.body.append(modal);

    const event = new KeyboardEvent('keydown', {
      key: 'ArrowDown',
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      next.dispatchEvent(event);
    });
    expect(onSelect).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
    modal.remove();

    const group = document.createElement('div');
    group.setAttribute('role', 'radiogroup');
    const choice = document.createElement('button');
    group.append(choice);
    document.body.append(group);
    act(() => {
      fireEvent.keyDown(choice, { key: 'ArrowDown' });
    });
    expect(onSelect).not.toHaveBeenCalled();
    group.remove();
  });

  it('scrolls a long stage with ↑ / ↓ and steps only at its edge', () => {
    render(<StudioStageKeys />);
    const scroller = document.createElement('div');
    scroller.style.overflowY = 'auto';
    Object.defineProperty(scroller, 'scrollHeight', { configurable: true, value: 1000 });
    Object.defineProperty(scroller, 'clientHeight', { configurable: true, value: 400 });
    scroller.scrollTop = 0;
    const button = document.createElement('button');
    scroller.append(button);
    document.body.append(scroller);

    act(() => {
      fireEvent.keyDown(button, { key: 'ArrowDown' });
    });
    expect(onSelect).not.toHaveBeenCalled();

    // Nothing focused: the region last clicked is the one the browser scrolls.
    act(() => {
      fireEvent.pointerDown(scroller);
      fireEvent.keyDown(document.body, { key: 'ArrowDown' });
    });
    expect(onSelect).not.toHaveBeenCalled();

    scroller.scrollTop = 600;
    act(() => {
      fireEvent.keyDown(button, { key: 'ArrowDown' });
    });
    expect(onSelect).toHaveBeenCalledWith('run');
    scroller.remove();
  });

  it('no-ops when the spine api is unset', () => {
    setStudioSpineApi(null);
    render(<StudioStageKeys />);

    act(() => {
      fireEvent.keyDown(window, { key: 'ArrowDown' });
    });
    expect(onSelect).not.toHaveBeenCalled();
  });
});
