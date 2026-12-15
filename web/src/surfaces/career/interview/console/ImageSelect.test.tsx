/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ImageCombobox } from './ImageSelect';

const OPTIONS = ['Google', 'Meta', 'Stripe'].map((label) => ({ value: label, label }));

afterEach(cleanup);

function activeLabel(input: HTMLElement): string | null {
  const id = input.getAttribute('aria-activedescendant');
  return id
    ? (document.getElementById(id)?.querySelector('.image-select__label')?.textContent ?? null)
    : null;
}

describe('ImageCombobox keyboard', () => {
  it('ArrowUp from an unhighlighted list lands on the last suggestion', () => {
    render(<ImageCombobox value="" options={OPTIONS} onChange={() => {}} label="Company" />);
    const input = screen.getByRole('combobox', { name: 'Company' });
    fireEvent.click(input);
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(activeLabel(input)).toBe('Stripe');
  });

  it('ArrowDown from an unhighlighted list lands on the first suggestion', () => {
    render(<ImageCombobox value="" options={OPTIONS} onChange={() => {}} label="Company" />);
    const input = screen.getByRole('combobox', { name: 'Company' });
    fireEvent.click(input);
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(activeLabel(input)).toBe('Google');
  });
});
