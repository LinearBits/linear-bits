/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { useDojoGameKeyboard } from './useDojoGameKeyboard';

/**
 * One hook now carries the window key loop for every game in the catalog, so a
 * regression here breaks all of them at once — silently, because each game's
 * own tests drive its engine directly rather than through the DOM.
 */
function Harness({ handleKey }: { handleKey: (key: string) => boolean }) {
  useDojoGameKeyboard(handleKey);
  return (
    <div>
      <input data-testid="field" />
      <button tabIndex={0} type="button" data-testid="control" />
      <div data-testid="board" />
    </div>
  );
}

function press(init: KeyboardEventInit & { key: string }, target?: EventTarget): boolean {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
  (target ?? window).dispatchEvent(event);
  return event.defaultPrevented;
}

afterEach(cleanup);

describe('useDojoGameKeyboard', () => {
  it('hands the key to the game and swallows the ones it claims', () => {
    const handleKey = vi.fn(() => true);
    render(<Harness handleKey={handleKey} />);

    expect(press({ key: 'd' })).toBe(true);
    expect(handleKey).toHaveBeenCalledWith('d');
  });

  it('reads a Caps Lock capital as the lowercase move, and keeps a shifted one', () => {
    const handleKey = vi.fn(() => true);
    render(<Harness handleKey={handleKey} />);

    press({ key: 'L' });
    press({ key: 'L', shiftKey: true });
    expect(handleKey.mock.calls).toEqual([['l'], ['L']]);
  });

  it('leaves a key the game refuses to the page', () => {
    render(<Harness handleKey={() => false} />);
    // Space scrolls a page; a game that does not claim it must not have it eaten.
    expect(press({ key: ' ' })).toBe(false);
  });

  it('never treats typing into a field as a move', () => {
    const handleKey = vi.fn(() => true);
    const { getByTestId } = render(<Harness handleKey={handleKey} />);

    press({ key: 'd' }, getByTestId('field'));
    expect(handleKey).not.toHaveBeenCalled();
  });

  it('leaves browser and OS chords alone', () => {
    const handleKey = vi.fn(() => true);
    render(<Harness handleKey={handleKey} />);

    press({ key: 'r', metaKey: true });
    press({ key: 'r', ctrlKey: true });
    press({ key: 'd', altKey: true });
    expect(handleKey).not.toHaveBeenCalled();
  });

  it('stops listening once the game unmounts', () => {
    const handleKey = vi.fn(() => true);
    const { unmount } = render(<Harness handleKey={handleKey} />);

    unmount();
    press({ key: 'd' });
    expect(handleKey).not.toHaveBeenCalled();
  });

  it('always calls the latest handler, not the one captured on mount', () => {
    const first = vi.fn(() => true);
    const second = vi.fn(() => true);
    const { rerender } = render(<Harness handleKey={first} />);

    rerender(<Harness handleKey={second} />);
    press({ key: 'd' });

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith('d');
  });

  it('subscribes once across handler identity changes and still reaches the latest handler', () => {
    const add = vi.spyOn(window, 'addEventListener');
    const first = vi.fn(() => true);
    const second = vi.fn(() => true);
    const third = vi.fn(() => true);
    const { rerender } = render(<Harness handleKey={first} />);

    rerender(<Harness handleKey={second} />);
    rerender(<Harness handleKey={third} />);
    expect(add.mock.calls.filter(([type]) => String(type) === 'keydown')).toHaveLength(1);
    expect(press({ key: 'd' })).toBe(true);
    expect(third).toHaveBeenCalledWith('d');
    expect(first).not.toHaveBeenCalled();
    expect(second).not.toHaveBeenCalled();
    add.mockRestore();
  });

  it('leaves keys typed in a dialog opened over the game to that dialog', () => {
    const handleKey = vi.fn(() => true);
    const { getByTestId } = render(
      <div className="dojo-dialog" role="dialog" aria-modal="true">
        <Harness handleKey={handleKey} />
        <div className="dojo-arena">
          <div role="dialog" aria-modal="true">
            <span data-testid="own-overlay" />
          </div>
        </div>
      </div>,
    );
    const foreign = document.createElement('div');
    foreign.setAttribute('role', 'dialog');
    foreign.setAttribute('aria-modal', 'true');
    foreign.innerHTML = '<button type="button">Close</button>';
    document.body.append(foreign);
    try {
      expect(press({ key: 'r' }, foreign.querySelector('button')!)).toBe(false);
      expect(press({ key: '?' }, foreign)).toBe(false);
      expect(handleKey).not.toHaveBeenCalled();

      // The dojo's own dialog and the overlays in its arena still play.
      expect(press({ key: 'r' }, getByTestId('board'))).toBe(true);
      expect(press({ key: 'd' }, getByTestId('own-overlay'))).toBe(true);
      expect(handleKey.mock.calls).toEqual([['r'], ['d']]);
    } finally {
      foreign.remove();
    }
  });

  it('leaves Enter and Space on a focused control to that control', () => {
    const handleKey = vi.fn(() => true);
    const { getByTestId } = render(<Harness handleKey={handleKey} />);

    expect(press({ key: 'Enter' }, getByTestId('control'))).toBe(false);
    expect(press({ key: ' ' }, getByTestId('control'))).toBe(false);
    expect(handleKey).not.toHaveBeenCalled();
    expect(press({ key: 'r' }, getByTestId('control'))).toBe(true);
    expect(handleKey).toHaveBeenCalledWith('r');
  });
});
