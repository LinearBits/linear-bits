/**
 * @vitest-environment happy-dom
 */
import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ExtraEditor } from './ExtraEditor';

describe('ExtraEditor', () => {
  it('emits an explicit empty object when the last field is cleared', () => {
    const onChange = vi.fn();
    render(
      <ExtraEditor
        value={JSON.stringify({ wires: ['signalA'] })}
        error={null}
        onChange={onChange}
      />,
    );

    fireEvent.change(screen.getByLabelText('Wires (one per line)'), { target: { value: '' } });

    // `''` means "leave the column alone" on the save path, so the clear would
    // report success and change nothing.
    expect(JSON.parse(onChange.mock.calls[0]![0] as string)).toEqual({});
  });

  it('keeps other keys when a field is edited', () => {
    const onChange = vi.fn();
    render(
      <ExtraEditor
        value={JSON.stringify({ wires: ['signalA'], boardSize: 4 })}
        error={null}
        onChange={onChange}
      />,
    );

    fireEvent.change(screen.getByLabelText('Wires (one per line)'), {
      target: { value: 'signalA\nsignalB' },
    });

    expect(JSON.parse(onChange.mock.calls[0]![0] as string)).toEqual({
      wires: ['signalA', 'signalB'],
      boardSize: 4,
    });
  });

  it('locks a list of structured entries to the JSON tab instead of rewriting it', () => {
    const onChange = vi.fn();
    render(
      <ExtraEditor
        value={JSON.stringify({ wires: [{ from: 'a', to: 'b' }] })}
        error={null}
        onChange={onChange}
      />,
    );

    const wires = screen.getByLabelText('Wires (one per line)') as HTMLTextAreaElement;
    expect(wires.disabled).toBe(true);
    expect(
      screen.getByText('Holds structured entries — edit this key in the JSON tab.'),
    ).toBeTruthy();
  });
  it('keeps a typed line break so a second entry can be added', () => {
    function Harness() {
      const [value, setValue] = useState(JSON.stringify({ wires: ['signalA'] }));
      return <ExtraEditor value={value} error={null} onChange={setValue} />;
    }
    render(<Harness />);
    const wires = screen.getByLabelText('Wires (one per line)') as HTMLTextAreaElement;

    // The textarea used to be derived from the trimmed list, so Enter vanished
    // on the very next render and only pasting could add a line.
    fireEvent.change(wires, { target: { value: 'signalA\n' } });
    expect(wires.value).toBe('signalA\n');
    fireEvent.change(wires, { target: { value: 'signalA\nsignal B' } });
    expect(wires.value).toBe('signalA\nsignal B');
  });

  it('lets a view-only operator read the JSON tab', () => {
    render(
      <ExtraEditor
        value={JSON.stringify({ boardSize: 4 })}
        error={null}
        onChange={vi.fn()}
        readOnly
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'JSON' }));
    const json = screen.getByLabelText(/problems\.extra/) as HTMLTextAreaElement;
    expect(json.readOnly).toBe(true);
    expect(json.value).toContain('boardSize');
  });
});
