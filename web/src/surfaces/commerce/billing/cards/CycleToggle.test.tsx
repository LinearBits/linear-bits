// @vitest-environment happy-dom

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CycleToggle } from './CycleToggle';

const PRICES = { week: 700, month: 1700, year: 7900 } as const;

function view(value: 'week' | 'month' | 'year', onChange = vi.fn()) {
  render(
    <CycleToggle
      cycles={['week', 'month', 'year']}
      value={value}
      monthlyCents={PRICES.month}
      priceFor={(cycle) => PRICES[cycle]}
      onChange={onChange}
    />,
  );
  return onChange;
}

describe('CycleToggle', () => {
  it('is one Tab stop: only the checked radio is tabbable', () => {
    view('month');
    const radios = screen.getAllByRole('radio');
    expect(radios.map((radio) => radio.getAttribute('tabindex'))).toEqual(['-1', '0', '-1']);
    expect(radios.map((radio) => radio.getAttribute('aria-checked'))).toEqual([
      'false',
      'true',
      'false',
    ]);
  });

  it('moves and selects with the arrow keys, wrapping at the ends', () => {
    const onChange = view('month');
    const group = screen.getByRole('radiogroup', { name: 'Billing cycle' });
    fireEvent.keyDown(group, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith('year');
    fireEvent.keyDown(group, { key: 'ArrowLeft' });
    expect(onChange).toHaveBeenLastCalledWith('week');
    fireEvent.keyDown(group, { key: 'End' });
    expect(onChange).toHaveBeenLastCalledWith('year');
    fireEvent.keyDown(group, { key: 'Home' });
    expect(onChange).toHaveBeenLastCalledWith('week');
  });

  it('wraps from the last cycle back to the first', () => {
    const onChange = view('year');
    fireEvent.keyDown(screen.getByRole('radiogroup', { name: 'Billing cycle' }), {
      key: 'ArrowRight',
    });
    expect(onChange).toHaveBeenLastCalledWith('week');
  });

  it('clamps an unsold value to the first sold cycle so the group stays reachable', () => {
    // `cycles` is the union across paid plans; `priceFor` reads one plan that
    // does not sell weekly. Without the clamp every radio was tabIndex -1.
    const onChange = vi.fn();
    render(
      <CycleToggle
        cycles={['week', 'month', 'year']}
        value="week"
        monthlyCents={PRICES.month}
        priceFor={(cycle) => (cycle === 'week' ? undefined : PRICES[cycle])}
        onChange={onChange}
      />,
    );
    const radios = screen.getAllByRole('radio');
    expect(radios.map((radio) => radio.textContent)).toEqual(['Monthly$17', 'Yearly$79']);
    expect(radios.map((radio) => radio.getAttribute('tabindex'))).toEqual(['0', '-1']);
    expect(radios.map((radio) => radio.getAttribute('aria-checked'))).toEqual(['true', 'false']);
    // Arrow keys walk from the clamped cycle, not from the phantom one.
    fireEvent.keyDown(screen.getByRole('radiogroup', { name: 'Billing cycle' }), {
      key: 'ArrowRight',
    });
    expect(onChange).toHaveBeenLastCalledWith('year');
  });

  it('shows the computed yearly saving as a data attribute, not as text', () => {
    view('month');
    const yearly = screen.getByRole('radio', { name: /Yearly/ });
    expect(yearly.getAttribute('data-save')).toBe('−61%');
    expect(yearly.textContent).toBe('Yearly$79');
  });

  it('shows the computed monthly saving against the weekly rate, as a data attribute', () => {
    view('month');
    const monthly = screen.getByRole('radio', { name: /Monthly/ });
    expect(monthly.getAttribute('data-save')).toBe('−44%');
    expect(monthly.textContent).toBe('Monthly$17');
  });
});
