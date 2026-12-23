// @vitest-environment happy-dom
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CanvasToolsMenu } from './CanvasToolsMenu';
import { OPEN_TOOL_PANEL_EVENT, pickerPlacement, unpinTool } from './boardToolRail';

afterEach(() => unpinTool('timer'));

describe('CanvasToolsMenu', () => {
  it('opens a tool beside the canvas, pinned, without leaving the board', () => {
    const onBoardViewChange = vi.fn();
    const opened = vi.fn();
    const listener = (event: Event) => opened((event as CustomEvent).detail);
    window.addEventListener(OPEN_TOOL_PANEL_EVENT, listener);
    render(<CanvasToolsMenu boardView="ideas" onBoardViewChange={onBoardViewChange} />);
    fireEvent.click(screen.getByRole('button', { name: /Tools/ }));
    expect(screen.getAllByRole('menuitem')).toHaveLength(10);
    fireEvent.click(screen.getByRole('menuitem', { name: /Stage timer/ }));
    window.removeEventListener(OPEN_TOOL_PANEL_EVENT, listener);
    expect(opened).toHaveBeenCalledWith({ tool: 'timer', pin: true });
    expect(onBoardViewChange).not.toHaveBeenCalled();
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('walks its items with the arrow keys', () => {
    render(<CanvasToolsMenu boardView="ideas" onBoardViewChange={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Tools/ }));
    const items = screen.getAllByRole('menuitem');
    expect(document.activeElement).toBe(items[0]);
    fireEvent.keyDown(items[0]!, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(items[1]);
    fireEvent.keyDown(items[1]!, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(items[0]);
    fireEvent.keyDown(items[0]!, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(items.at(-1));
    fireEvent.keyDown(items.at(-1)!, { key: 'Home' });
    expect(document.activeElement).toBe(items[0]);
  });

  it('closes on Escape and hands focus back to the Tools button', () => {
    render(<CanvasToolsMenu boardView="ideas" onBoardViewChange={vi.fn()} />);
    const trigger = screen.getByRole('button', { name: /Tools/ });
    fireEvent.click(trigger);
    fireEvent.keyDown(screen.getAllByRole('menuitem')[0]!, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('keeps tool items out of the Tab sequence and closes when focus leaves', () => {
    render(
      <>
        <CanvasToolsMenu boardView="ideas" onBoardViewChange={vi.fn()} />
        <button tabIndex={0} type="button">
          After tools
        </button>
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Tools' }));
    const menu = screen.getByRole('menu', { name: 'Session tools' });
    const item = screen.getAllByRole('menuitem')[0]!;
    expect(item.tabIndex).toBe(-1);
    expect(screen.getByRole('button', { name: 'Tools' }).getAttribute('aria-controls')).toBe(
      menu.id,
    );
    const next = screen.getByRole('button', { name: 'After tools' });
    fireEvent.focusOut(item, { relatedTarget: next });
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('offers the full Tools view, and from it the way back to the board', () => {
    const onBoardViewChange = vi.fn();
    const { rerender } = render(
      <CanvasToolsMenu boardView="ideas" onBoardViewChange={onBoardViewChange} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Tools/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /All tools, full size/ }));
    expect(onBoardViewChange).toHaveBeenCalledWith('tools');
    rerender(<CanvasToolsMenu boardView="tools" onBoardViewChange={onBoardViewChange} />);
    fireEvent.click(screen.getByRole('button', { name: /Board/ }));
    expect(onBoardViewChange).toHaveBeenLastCalledWith('ideas');
  });
});

describe('pickerPlacement', () => {
  const viewport = { width: 1024, height: 768 };

  it('rises from the "+" and never past the top of the window', () => {
    const style = pickerPlacement({ left: 960, top: 420, bottom: 452 }, viewport);
    expect(style.bottom).toBe(768 - 452 - 8);
    expect(style.maxHeight).toBe(452 + 8 - 12);
  });

  it('hangs down from a "+" near the top of a short window', () => {
    const style = pickerPlacement(
      { left: 960, top: 90, bottom: 122 },
      { width: 1024, height: 600 },
    );
    expect(style.top).toBe(82);
    expect(style.maxHeight).toBe(600 - 90 - 12);
    expect(style.bottom).toBeUndefined();
  });
});
