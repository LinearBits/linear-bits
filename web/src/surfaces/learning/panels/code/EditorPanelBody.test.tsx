/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import {
  CanvasFrameContext,
  CanvasStaticContext,
} from '@/surfaces/collaboration/canvas/CanvasContext';
import type { CanvasFrame, CanvasStatic } from '@/surfaces/collaboration/canvas/CanvasContext';

const renders = vi.hoisted(() => ({
  form: 0,
  lastProps: null as null | { value?: string; allowEmpty?: boolean },
}));

vi.mock('../../../../components/shared/CategorySelectItems', () => ({
  CategorySelectItems: (props: { value?: string; allowEmpty?: boolean }) => {
    renders.form += 1;
    renders.lastProps = props;
    return <select aria-label="Sample input" />;
  },
}));

vi.mock('../../../../effects/inputBuilders', () => {
  const Pad = ({ playheadCol }: { playheadCol?: number }) => (
    <output aria-label="Playhead">{playheadCol}</output>
  );
  return { INPUT_BUILDERS: { pad: Pad, custom: () => null } };
});

import { EditorPanelBody } from './EditorPanelBody';

const canvasStatic = {
  plugin: {
    inputBuilders: ['pad', 'custom'],
    inputs: [{ id: 's1', label: 'Sample 1', value: { values: [1, 2] } }],
    editable: [{ key: 'values', label: 'Values', type: 'numberArray' }],
  },
  inputId: 's1',
  setInputId: () => undefined,
  customInput: null,
  setCustomInput: () => undefined,
} as unknown as CanvasStatic;

const frameAt = (index: number) => ({ player: { index } }) as unknown as CanvasFrame;

function Harness({ frame, children }: { frame: CanvasFrame; children: ReactNode }) {
  return (
    <CanvasStaticContext.Provider value={canvasStatic}>
      <CanvasFrameContext.Provider value={frame}>{children}</CanvasFrameContext.Provider>
    </CanvasStaticContext.Provider>
  );
}

describe('EditorPanelBody', () => {
  it('moves the builder playhead on a playback tick without re-rendering the form', () => {
    const body = <EditorPanelBody />;
    const { rerender } = render(<Harness frame={frameAt(1)}>{body}</Harness>);
    expect(screen.getByLabelText('Playhead').textContent).toBe('1');
    const formRenders = renders.form;

    rerender(<Harness frame={frameAt(10)}>{body}</Harness>);
    expect(screen.getByLabelText('Playhead').textContent).toBe('2');
    expect(renders.form).toBe(formRenders);
  });

  it('filters out Infinity in numberArray fields and rejects non-object JSON when fields are defined', () => {
    const setCustomInput = vi.fn();
    const staticWithSpy = {
      ...canvasStatic,
      plugin: {
        ...canvasStatic.plugin,
        editable: [
          { key: 'values', label: 'Values', type: 'numberArray', min: -10, max: 10 },
          { key: 'target', label: 'Target', type: 'number', min: -5, max: 5 },
        ],
      },
      setCustomInput,
    } as unknown as CanvasStatic;

    render(
      <CanvasStaticContext.Provider value={staticWithSpy}>
        <CanvasFrameContext.Provider value={frameAt(0)}>
          <EditorPanelBody />
        </CanvasFrameContext.Provider>
      </CanvasStaticContext.Provider>,
    );

    const inputs = screen.getAllByRole('textbox');
    fireEvent.change(inputs[0]!, { target: { value: '1, Infinity, -Infinity, 4' } });
    fireEvent.change(inputs[1]!, { target: { value: 'Infinity' } });
    fireEvent.click(screen.getByRole('button', { name: /Run/i }));
    expect(setCustomInput).toHaveBeenCalledWith(
      expect.objectContaining({ values: [1, 4], target: 0 }),
    );

    setCustomInput.mockClear();
    fireEvent.click(screen.getByRole('button', { name: /Import dataset \(JSON\)/i }));
    const jsonArea = screen.getByPlaceholderText('{ "values": [3,1,2] }');
    fireEvent.change(jsonArea, { target: { value: '[1, 2, 3]' } });
    fireEvent.click(screen.getByRole('button', { name: 'Load JSON' }));
    expect(setCustomInput).not.toHaveBeenCalled();
    expect(screen.getByText('Expected a JSON object')).toBeTruthy();

    fireEvent.change(jsonArea, { target: { value: '42' } });
    fireEvent.click(screen.getByRole('button', { name: 'Load JSON' }));
    expect(setCustomInput).not.toHaveBeenCalled();
    expect(screen.getByText('Expected a JSON object')).toBeTruthy();
  });

  it('defaults Sample input to the first plugin sample and omits empty placeholder when samples exist', () => {
    const emptyInputStatic = {
      ...canvasStatic,
      inputId: '',
    } as unknown as CanvasStatic;
    render(
      <CanvasStaticContext.Provider value={emptyInputStatic}>
        <CanvasFrameContext.Provider value={frameAt(0)}>
          <EditorPanelBody />
        </CanvasFrameContext.Provider>
      </CanvasStaticContext.Provider>,
    );
    expect(renders.lastProps).toMatchObject({ value: 's1', allowEmpty: false });
  });
});
