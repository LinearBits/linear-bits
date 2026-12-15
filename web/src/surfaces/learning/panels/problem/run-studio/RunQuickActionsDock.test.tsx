/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RunQuickActionsDock } from './RunQuickActionsDock';

function renderDock(props: { reference: string; referenceLocked?: boolean }) {
  const onToggleReference = vi.fn();
  render(
    <RunQuickActionsDock
      puzzleMode={false}
      languageAutocompleteEnabled={false}
      ghostEnabled={false}
      referenceOpen={false}
      showHarness={false}
      onToggleReference={onToggleReference}
      {...props}
    />,
  );
  return { onToggleReference };
}

describe('RunQuickActionsDock Reference lock', () => {
  it('keeps a withheld reference clickable, wearing the lock on its own glyph', () => {
    const { onToggleReference } = renderDock({ reference: '', referenceLocked: true });

    const button = screen.getByRole('button', { name: 'Quick peek solution (locked)' });
    expect(button.hasAttribute('disabled')).toBe(false);
    expect(button.querySelector('svg.lucide-book-open')).not.toBeNull();
    expect(button.querySelector('[data-pro-lock="lock"]')).not.toBeNull();
    fireEvent.click(button);
    expect(onToggleReference).toHaveBeenCalledOnce();
  });

  it('still disables an empty reference that is not locked, without a lock', () => {
    renderDock({ reference: '' });

    const button = screen.getByRole('button', { name: 'Quick peek solution' });
    expect(button.hasAttribute('disabled')).toBe(true);
    expect(button.querySelector('[data-pro-lock]')).toBeNull();
  });
});
