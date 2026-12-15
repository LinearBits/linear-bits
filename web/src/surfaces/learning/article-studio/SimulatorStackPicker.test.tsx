/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SimulatorStackPicker } from './SimulatorUnitView';
import { SIMULATOR_STACK } from './simulatorStack';

vi.mock('@/components/shared/surfaceSlots', () => ({
  AddToBoardButton: () => null,
  OrbitDiscussion: () => null,
}));

const choices = () => screen.queryAllByRole('button', { name: /^Select / });

describe('Simulator stack picker', () => {
  afterEach(cleanup);

  it('names the search that finds nothing and clears it back to every simulator', () => {
    render(<SimulatorStackPicker onClose={vi.fn()} onSelect={vi.fn()} />);
    expect(screen.getByRole('dialog', { name: 'Simulator Stack Browser' })).toBeTruthy();
    const search = screen.getByRole('searchbox', { name: 'Search simulators' });
    expect(choices()).toHaveLength(SIMULATOR_STACK.length);

    fireEvent.change(search, { target: { value: 'zzqx' } });
    expect(screen.getByText('No matches for “zzqx”')).toBeTruthy();
    expect(choices()).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: 'Show every simulator' }));
    expect(choices()).toHaveLength(SIMULATOR_STACK.length);
    expect((search as HTMLInputElement).value).toBe('');
    expect(document.activeElement).toBe(search);
  });

  it('hands the chosen simulator to the editor and closes', () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();
    render(<SimulatorStackPicker onClose={onClose} onSelect={onSelect} />);
    const first = SIMULATOR_STACK[0]!;
    fireEvent.click(screen.getAllByRole('button', { name: `Select ${first.title}` })[0]!);
    expect(onSelect).toHaveBeenCalledWith(first.id);
    expect(onClose).toHaveBeenCalledOnce();
  });
});
