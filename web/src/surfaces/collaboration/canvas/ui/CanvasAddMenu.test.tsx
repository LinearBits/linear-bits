// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CanvasAddMenu } from './CanvasAddMenu';

afterEach(cleanup);

function menu() {
  const panel = vi.fn();
  const effect = vi.fn();
  const browse = vi.fn();
  const onClose = vi.fn();
  render(
    <CanvasAddMenu
      panels={[{ id: 'note', title: 'Text note', icon: null, run: panel }]}
      effects={[{ id: 'glow', title: 'Glow', icon: null, run: effect }]}
      browse={browse}
      onClose={onClose}
    />,
  );
  return { panel, effect, browse, onClose, input: screen.getByRole('searchbox') };
}

describe('CanvasAddMenu', () => {
  it('moves through commands and back to the search field without inserting anything', () => {
    const { input, panel, effect } = menu();
    const note = screen.getByRole('button', { name: 'Text note' });
    const glow = screen.getByRole('button', { name: 'Glow' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(note);
    fireEvent.keyDown(note, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(glow);
    fireEvent.keyDown(glow, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(input);
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(glow);
    expect(panel).not.toHaveBeenCalled();
    expect(effect).not.toHaveBeenCalled();
  });

  it('runs only the filtered effect on Enter and leaves composition alone', () => {
    const { input, panel, effect, onClose } = menu();
    fireEvent.change(input, { target: { value: ' GLOW ' } });
    expect(screen.queryByRole('group', { name: 'Panels' })).toBeNull();
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    expect(effect).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(effect).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
    expect(panel).not.toHaveBeenCalled();
  });

  it('keeps asset browsing separate from search and returns focus when clearing', () => {
    const { input, browse, onClose } = menu();
    fireEvent.change(input, { target: { value: 'absent' } });
    expect(screen.getByRole('status').textContent).toContain('No matching');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(browse).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Clear panel search' }));
    expect(document.activeElement).toBe(input);
    expect(screen.getByRole('group', { name: 'Panels' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Browse All Assets/ }));
    expect(browse).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
  });
});
