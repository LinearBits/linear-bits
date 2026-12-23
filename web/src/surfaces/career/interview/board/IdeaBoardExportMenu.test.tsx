/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { IdeaBoardExportMenu } from './IdeaBoardExportMenu';
import { menuKeyDown } from './IdeaNodeActionMenu';

afterEach(cleanup);

function renderMenu() {
  const props = {
    open: true,
    onOpenChange: vi.fn(),
    disabled: false,
    canExportImage: true,
    onMarkdown: vi.fn(),
    onImage: vi.fn(),
    onJson: vi.fn(),
  };
  render(<IdeaBoardExportMenu {...props} />);
  return props;
}

describe('IdeaBoardExportMenu', () => {
  it('keeps letters typed in the menu away from the board shortcuts', () => {
    renderMenu();
    const boardKeys = vi.fn();
    window.addEventListener('keydown', boardKeys);
    fireEvent.keyDown(screen.getByRole('menuitem', { name: /Markdown outline/ }), { key: 'n' });
    window.removeEventListener('keydown', boardKeys);
    expect(boardKeys).not.toHaveBeenCalled();
  });

  it('runs the picked format and closes', () => {
    const props = renderMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: /Board file/ }));
    expect(props.onJson).toHaveBeenCalledOnce();
    expect(props.onOpenChange).toHaveBeenCalledWith(false);
  });
});

describe('menuKeyDown', () => {
  it('starts from the last item on ArrowUp and the first on ArrowDown when none has focus', () => {
    render(
      <div role="menu" onKeyDown={menuKeyDown}>
        <button tabIndex={0} type="button" role="menuitem">
          One
        </button>
        <button tabIndex={0} type="button" role="menuitem">
          Two
        </button>
        <button tabIndex={0} type="button" role="menuitem">
          Three
        </button>
      </div>,
    );
    const menu = screen.getByRole('menu');
    fireEvent.keyDown(menu, { key: 'ArrowUp' });
    expect(document.activeElement?.textContent).toBe('Three');
    (document.activeElement as HTMLElement).blur();
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement?.textContent).toBe('One');
    fireEvent.keyDown(menu, { key: 'ArrowUp' });
    expect(document.activeElement?.textContent).toBe('Three');
  });
});
