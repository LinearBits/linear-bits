/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { IdeaNote } from './ideaBoardDocument';
import { IdeaBoardPinTray, truncateTitle } from './IdeaBoardPinTray';

function makeNote(overrides: Partial<IdeaNote> = {}): IdeaNote {
  return {
    id: 'n1',
    title: 'Note',
    body: '',
    blocksJson: '',
    rich: '',
    color: 'sun',
    kind: 'idea',
    status: 'open',
    assignee: '',
    tags: [],
    priority: false,
    votes: [],
    referenceId: '',
    palaceId: '',
    language: '',
    shape: 'card',
    meta: {},
    media: '',
    strokes: [],
    x: 0,
    y: 0,
    sectionId: null,
    author: 'Host',
    createdAt: 0,
    ...overrides,
  };
}

const notes = [
  makeNote({ id: 'a', title: 'Alpha plan for the launch', status: 'done', meta: { pin: 200 } }),
  makeNote({ id: 'b', title: 'Beta', kind: 'question', color: 'sky', meta: { pin: 100 } }),
  makeNote({ id: 'c', title: 'Gamma', status: 'working' }),
  makeNote({ id: 't', title: 'Timer', kind: 'tool' }),
];

function renderTray(overrides: Partial<Parameters<typeof IdeaBoardPinTray>[0]> = {}) {
  const onJump = vi.fn();
  const onUnpin = vi.fn();
  const nextOpenId = vi.fn(() => 'c');
  render(
    <IdeaBoardPinTray
      notes={notes}
      selectedId="b"
      canEdit
      onJump={onJump}
      onUnpin={onUnpin}
      nextOpenId={nextOpenId}
      {...overrides}
    />,
  );
  return { onJump, onUnpin, nextOpenId };
}

describe('IdeaBoardPinTray', () => {
  beforeEach(() => localStorage.clear());

  it('shows pins in pin order with number hints, and highlights the selected one', () => {
    renderTray();
    const chips = screen.getAllByRole('button', { name: /^Go to / });
    expect(chips.map((chip) => chip.getAttribute('aria-label'))).toEqual([
      'Go to Beta (1)',
      'Go to Alpha plan for the launch (2)',
    ]);
    expect(chips[0]!.getAttribute('aria-current')).toBe('true');
    expect(chips[1]!.textContent).toContain('Alpha plan for th…');
    expect(chips[1]!.textContent).toContain('✓');
  });

  it('reports progress without tool cards and jumps to the next unfinished card', () => {
    const { onJump, nextOpenId } = renderTray();
    const progress = screen.getByRole('button', { name: /1 of 3 cards done/ });
    expect(progress.textContent).toContain('1/3');
    fireEvent.click(progress);
    expect(nextOpenId).toHaveBeenCalled();
    expect(onJump).toHaveBeenCalledWith('c');
  });

  it('jumps on click, unpins from the × and the middle button', () => {
    const { onJump, onUnpin } = renderTray();
    fireEvent.click(screen.getByRole('button', { name: 'Go to Beta (1)' }));
    expect(onJump).toHaveBeenCalledWith('b');
    fireEvent.click(screen.getByRole('button', { name: 'Unpin Beta' }));
    expect(onUnpin).toHaveBeenCalledWith('b');
    fireEvent(
      screen.getByRole('button', { name: /Go to Alpha/ }),
      new MouseEvent('auxclick', { button: 1, bubbles: true }),
    );
    expect(onUnpin).toHaveBeenCalledWith('a');
  });

  it('hides unpin controls for viewers and collapses into storage', () => {
    renderTray({ canEdit: false });
    expect(screen.queryByRole('button', { name: /^Unpin / })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Hide pinned cards' }));
    expect(screen.queryByRole('button', { name: /^Go to / })).toBeNull();
    expect(localStorage.getItem('linear-pad:idea-pin-tray-collapsed')).toBe('1');
    expect(screen.getByRole('button', { name: /cards done/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show pinned cards' }));
    expect(screen.getAllByRole('button', { name: /^Go to / })).toHaveLength(2);
  });

  it('keeps the progress ring and hides the pin toggle when nothing is pinned', () => {
    render(
      <IdeaBoardPinTray
        notes={[makeNote({ id: 'a' }), makeNote({ id: 'b', title: 'Beta' })]}
        selectedId={null}
        canEdit
        onJump={vi.fn()}
        onUnpin={vi.fn()}
        nextOpenId={() => 'b'}
      />,
    );
    expect(screen.getByRole('button', { name: /cards done/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /pinned cards/ })).toBeNull();
  });

  it('stays hidden on a near-empty board with nothing pinned', () => {
    const { container } = render(
      <IdeaBoardPinTray
        notes={[makeNote()]}
        selectedId={null}
        canEdit
        onJump={vi.fn()}
        onUnpin={vi.fn()}
        nextOpenId={() => null}
      />,
    );
    expect(container.innerHTML).toBe('');
  });

  it('closes the overflow pins on Escape or a press elsewhere, and walks them with arrows', () => {
    const many = Array.from({ length: 6 }, (_, index) =>
      makeNote({ id: `p${index}`, title: `Pin ${index}`, meta: { pin: index + 1 } }),
    );
    const { onJump } = renderTray({ notes: many, selectedId: null });
    const toggle = screen.getByRole('button', { name: '2 more pinned cards' });
    const menu = () => screen.queryByRole('menu', { name: 'More pinned cards' });

    fireEvent.click(toggle);
    expect(menu()).not.toBeNull();
    const items = screen.getAllByRole('menuitem');
    expect(document.activeElement).toBe(items[0]);
    fireEvent.keyDown(items[0]!, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items[1]);
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    act(() => {
      window.dispatchEvent(escape);
    });
    expect(escape.defaultPrevented).toBe(true);
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(toggle);

    fireEvent.click(toggle);
    fireEvent.pointerDown(document.body);
    expect(menu()).toBeNull();

    fireEvent.click(toggle);
    fireEvent.click(screen.getAllByRole('menuitem')[1]!);
    expect(onJump).toHaveBeenCalledWith('p5');
    expect(menu()).toBeNull();
  });

  it('truncates long titles to 18 characters', () => {
    expect(truncateTitle('Short')).toBe('Short');
    expect(truncateTitle('')).toBe('Untitled');
    expect(truncateTitle('A title that runs well past the limit')).toHaveLength(18);
  });
});
