/** @vitest-environment happy-dom */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ArpeggiatorBuilder } from './ArpeggiatorBuilder';

function generate(direction: string): number[] {
  const onApply = vi.fn();
  const { unmount } = render(<ArpeggiatorBuilder onApply={onApply} />);
  const [, end] = screen.getAllByRole('spinbutton');
  fireEvent.change(end!, { target: { value: '5' } });
  fireEvent.change(screen.getByRole('combobox'), { target: { value: direction } });
  fireEvent.click(screen.getByRole('button', { name: 'Generate sequence' }));
  unmount();
  return onApply.mock.calls[0]![0] as number[];
}

describe('ArpeggiatorBuilder', () => {
  it('makes down-up the mirror of up-down: neither repeats a turning note', () => {
    expect(generate('up-down')).toEqual([1, 2, 3, 4, 5, 4, 3, 2]);
    expect(generate('down-up')).toEqual([5, 4, 3, 2, 1, 2, 3, 4]);
  });
});
