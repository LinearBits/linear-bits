/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { computeToolbarPopoverStyle, ToolbarPopover } from '@/components/shared/ToolbarPopover';

describe('ToolbarPopover', () => {
  it('places a low trigger popup above the trigger within the viewport', () => {
    const style = computeToolbarPopoverStyle({
      anchor: { left: 629, right: 651, top: 485, bottom: 507 },
      panelHeight: 255,
      viewportWidth: 1280,
      viewportHeight: 720,
      side: 'bottom',
      wide: false,
    });

    expect(style.top).toBeLessThan(485);
    expect(Number(style.top) + 255).toBeLessThanOrEqual(712);
  });

  it('flips a left popup rightward and keeps it above the viewport bottom', () => {
    const style = computeToolbarPopoverStyle({
      anchor: { left: 20, right: 44, top: 680, bottom: 704 },
      panelHeight: 200,
      viewportWidth: 1280,
      viewportHeight: 720,
      side: 'left',
      wide: true,
    });

    expect(style.left).toBeGreaterThan(44);
    expect(Number(style.top) + 200).toBeLessThanOrEqual(712);
  });

  it('stays open during focus scrolling and returns focus on Escape', () => {
    render(
      <ToolbarPopover icon={<span aria-hidden />} label="Study notes">
        <button tabIndex={0} type="button">
          Save note
        </button>
      </ToolbarPopover>,
    );
    const trigger = screen.getByRole('button', { name: 'Study notes' });
    expect(trigger.getAttribute('aria-haspopup')).toBe('dialog');

    fireEvent.click(trigger);
    const dialog = screen.getByRole('dialog', { name: 'Study notes' });
    expect(trigger.getAttribute('aria-controls')).toBe(dialog.id);
    fireEvent.scroll(window);
    expect(screen.getByRole('dialog', { name: 'Study notes' })).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Study notes' })).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('keeps a locked trigger glyph, pins the lock and still opens the panel', () => {
    render(
      <ToolbarPopover
        icon={<svg data-testid="notes-glyph" aria-hidden />}
        label="Study notes"
        locked
      >
        <button tabIndex={0} type="button">
          Get Pro to save study notes
        </button>
      </ToolbarPopover>,
    );
    const trigger = screen.getByRole('button', { name: 'Study notes (locked)' });
    expect(trigger.querySelector('[data-testid="notes-glyph"]')).not.toBeNull();
    expect(trigger.querySelector('[data-pro-lock="lock"]')).not.toBeNull();
    fireEvent.click(trigger);
    expect(screen.getByRole('dialog', { name: 'Study notes' })).toBeTruthy();
  });

  it('leaves the glyph bare when not locked', () => {
    render(
      <ToolbarPopover icon={<svg data-testid="notes-glyph" aria-hidden />} label="Study notes">
        <span>notes</span>
      </ToolbarPopover>,
    );
    const trigger = screen.getByRole('button', { name: 'Study notes' });
    expect(trigger.querySelector('[data-pro-lock]')).toBeNull();
    expect(trigger.querySelector(':scope > [data-testid="notes-glyph"]')).not.toBeNull();
  });
});
