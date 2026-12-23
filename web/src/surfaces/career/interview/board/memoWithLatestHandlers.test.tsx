/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { memoWithLatestHandlers } from './memoWithLatestHandlers';

afterEach(cleanup);

describe('memoWithLatestHandlers', () => {
  it('skips renders when only the handlers changed, and clicks run the newest one', () => {
    const renders = vi.fn();
    const Button = memoWithLatestHandlers(function Button({
      label,
      onPress,
    }: {
      label: string;
      onPress: () => void;
    }) {
      renders();
      return (
        <button tabIndex={0} type="button" onClick={onPress}>
          {label}
        </button>
      );
    });
    const first = vi.fn();
    const second = vi.fn();
    const view = render(<Button label="Go" onPress={first} />);
    view.rerender(<Button label="Go" onPress={second} />);
    expect(renders).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Go' }));
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledOnce();
    view.rerender(<Button label="Stop" onPress={second} />);
    expect(renders).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: 'Stop' })).toBeTruthy();
  });

  it('passes an absent optional handler through as absent', () => {
    const Probe = memoWithLatestHandlers(function Probe({ onMaybe }: { onMaybe?: () => void }) {
      return <span>{onMaybe ? 'has' : 'none'}</span>;
    });
    const view = render(<Probe />);
    expect(screen.getByText('none')).toBeTruthy();
    view.rerender(<Probe onMaybe={() => {}} />);
    expect(screen.getByText('has')).toBeTruthy();
  });
});
