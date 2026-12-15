/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BoardModeControl } from './BoardModeControl';
import { getBoardMode } from './boardModeRegistry';

afterEach(cleanup);

function pill() {
  return screen.getByRole('button', { name: /Current mode:/ });
}

describe('BoardModeControl', () => {
  it('leaves focus where it is on mount and when a published mode arrives', () => {
    const editor = document.createElement('textarea');
    document.body.appendChild(editor);
    editor.focus();

    const { rerender } = render(<BoardModeControl mode={getBoardMode('interview')} />);
    expect(document.activeElement).toBe(editor);

    rerender(<BoardModeControl mode={getBoardMode('retro')} />);
    expect(pill().textContent).toContain('Retrospective');
    expect(document.activeElement).toBe(editor);
    editor.remove();
  });

  it('lists the modes as one radio menu and returns focus to the pill on a pick', () => {
    const onSelectMode = vi.fn();
    render(<BoardModeControl mode={getBoardMode('interview')} onSelectMode={onSelectMode} />);
    expect(pill().getAttribute('aria-haspopup')).toBe('menu');
    fireEvent.click(pill());
    const menu = screen.getByRole('menu', { name: 'Board modes' });
    expect(screen.getAllByRole('menuitemradio')).toHaveLength(5);
    expect(screen.queryByRole('menuitemradio', { name: /Video Creatives/ })).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
    // Focus lands on the current mode; arrows walk the rest.
    const interview = screen.getByRole('menuitemradio', { name: /Interview/ });
    expect(interview.getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(interview);
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(
      screen.getByRole('menuitemradio', { name: /Retrospective/ }),
    );
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Workshop/ }));
    expect(onSelectMode).toHaveBeenCalledWith('workshop');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(pill());
  });

  it('closes on Escape without switching and returns focus to the pill', () => {
    const onSelectMode = vi.fn();
    render(<BoardModeControl mode={getBoardMode('study')} onSelectMode={onSelectMode} />);
    fireEvent.click(pill());
    expect(screen.getByRole('menuitemradio', { name: /Study/ }).getAttribute('aria-checked')).toBe(
      'true',
    );
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(onSelectMode).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(pill());
  });

  it('stays closed when the host owns the mode', () => {
    const onSelectMode = vi.fn();
    render(<BoardModeControl mode={getBoardMode('workshop')} onSelectMode={onSelectMode} locked />);
    const pill = screen.getByRole('button', { name: /The host sets the mode/ });
    expect((pill as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(pill);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(onSelectMode).not.toHaveBeenCalled();
  });

  it('does not pull focus back on an outside click', () => {
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    render(<BoardModeControl mode={getBoardMode('interview')} />);
    fireEvent.click(pill());
    outside.focus();
    fireEvent.pointerDown(outside);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(outside);
    outside.remove();
  });
});
