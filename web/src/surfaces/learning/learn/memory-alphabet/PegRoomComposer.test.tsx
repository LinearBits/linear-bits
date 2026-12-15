// @vitest-environment happy-dom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PegRoomComposer } from './PegRoomComposer';

describe('room scene builder', () => {
  it('builds a scene from user-selected spatial and temporal cues', () => {
    const onCompose = vi.fn();
    render(<PegRoomComposer name="Zigzag bridge" memory="Take the keys" onCompose={onCompose} />);
    fireEvent.click(screen.getByText('Build a room scene'));
    fireEvent.change(screen.getByLabelText('Room'), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('Location'), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText('Time'), { target: { value: '18:45' } });
    fireEvent.click(screen.getByText('Use this scene'));
    expect(onCompose).toHaveBeenCalledWith(
      expect.stringContaining('18:45, in my garden, picture Zigzag bridge by the window'),
    );
    expect(onCompose).toHaveBeenCalledWith(expect.stringContaining('Take the keys'));
  });
  it('does not create an empty memory and lets the user vary the cues', () => {
    render(<PegRoomComposer name="Moon lamp" memory="" onCompose={vi.fn()} />);
    fireEvent.click(screen.getByText('Build a room scene'));
    expect(
      (screen.getByText('Use this scene').closest('button') as HTMLButtonElement).disabled,
    ).toBe(true);
    fireEvent.click(screen.getByText('Shuffle scene cues'));
    expect((screen.getByLabelText('Room') as HTMLSelectElement).value).not.toBe('0');
    expect((screen.getByLabelText('Time') as HTMLInputElement).value).not.toBe('08:00');
  });
});
