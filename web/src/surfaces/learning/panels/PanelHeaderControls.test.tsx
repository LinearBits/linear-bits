// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CanvasFrameProvider, CanvasStaticProvider } from '@/surfaces/collaboration/canvas';
import { HeaderInputSelect, HeaderStep } from './PanelHeaderControls';

const inputs = [
  { id: 'a', label: '[1,2,3]', value: { nums: [1, 2, 3] } },
  { id: 'b', label: '[4,5]', value: { nums: [4, 5] }, hint: 'Two items' },
];

function renderSelect(
  overrides: { meta?: Record<string, unknown>; inputs?: typeof inputs; customInput?: unknown } = {},
) {
  const setInputId = vi.fn();
  render(
    <CanvasStaticProvider
      value={
        {
          plugin: { meta: { id: 'demo', ...overrides.meta }, inputs: overrides.inputs ?? inputs },
          inputId: 'a',
          setInputId,
          customInput: overrides.customInput ?? null,
        } as never
      }
    >
      <HeaderInputSelect />
    </CanvasStaticProvider>,
  );
  return setInputId;
}

describe('HeaderStep', () => {
  it('does not count a first step before the animation has frames', () => {
    render(
      <CanvasFrameProvider value={{ player: { index: 0, total: 0 } } as never}>
        <HeaderStep />
      </CanvasFrameProvider>,
    );
    expect(screen.getByText('0/0')).toBeTruthy();
  });
});

describe('HeaderInputSelect', () => {
  it('lists every example and hands the pick to the canvas', () => {
    const setInputId = renderSelect();
    const select = screen.getByRole('combobox', { name: 'Example input' }) as HTMLSelectElement;
    expect(select.value).toBe('a');
    expect([...select.options].map((option) => option.textContent)).toEqual(['[1,2,3]', '[4,5]']);

    fireEvent.change(select, { target: { value: 'b' } });
    expect(setInputId).toHaveBeenCalledWith('b');
  });

  it('shows a custom entry while an edited input replaces the examples', () => {
    const setInputId = renderSelect({ customInput: { nums: [9] } });
    const select = screen.getByRole('combobox', { name: 'Example input' }) as HTMLSelectElement;
    expect(select.selectedOptions[0]?.textContent).toBe('Custom input');

    fireEvent.change(select, { target: { value: 'a' } });
    expect(setInputId).toHaveBeenCalledWith('a');
  });

  it('renders nothing for a single example or a fixed design scene', () => {
    renderSelect({ inputs: inputs.slice(0, 1) });
    renderSelect({ meta: { designHybrid: true } });
    renderSelect({ meta: { static: true } });
    expect(screen.queryByRole('combobox')).toBeNull();
  });
});
