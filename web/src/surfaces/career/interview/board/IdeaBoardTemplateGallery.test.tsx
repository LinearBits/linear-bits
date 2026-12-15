/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { IdeaBoardTemplateGallery, PresetPreview } from './IdeaBoardTemplateGallery';
import {
  BOARD_PRESETS,
  applyBoardPreset,
  type BlueprintBoard,
  type BoardPreset,
} from './ideaBoardPresets';

function fakeBoard() {
  let next = 0;
  return {
    checkpoint: vi.fn(),
    addSection: vi.fn(() => `section-${++next}`),
    updateSection: vi.fn(),
    addNote: vi.fn(() => `note-${++next}`),
    updateNote: vi.fn(),
    updateNoteBlocks: vi.fn(),
    addLink: vi.fn(() => `link-${++next}`),
  };
}

function setup(
  props: {
    canEdit?: boolean;
    guestAccess?: 'edit' | 'comment' | 'view';
    onApply?: (preset: BoardPreset) => unknown;
  } = {},
) {
  const onClose = vi.fn();
  const onApply = vi.fn((preset: BoardPreset) => {
    const result = props.onApply?.(preset);
    return typeof result === 'string' ? result : undefined;
  });
  render(
    <IdeaBoardTemplateGallery
      open
      onClose={onClose}
      canEdit={props.canEdit ?? true}
      guestAccess={props.guestAccess}
      onApply={onApply}
    />,
  );
  const dialog = screen.getByRole('dialog', { name: 'Templates' });
  const cards = () => within(dialog).queryAllByRole('article');
  return { onClose, onApply, dialog, cards };
}

describe('IdeaBoardTemplateGallery', () => {
  it('renders nothing while closed', () => {
    render(<IdeaBoardTemplateGallery open={false} onClose={vi.fn()} canEdit onApply={vi.fn()} />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows every template with a layout preview and focuses search', () => {
    const { cards } = setup();
    expect(cards()).toHaveLength(BOARD_PRESETS.length);
    expect(document.activeElement).toBe(
      screen.getByRole('searchbox', { name: 'Search templates' }),
    );
    const kanban = screen.getByRole('article', { name: 'Kanban' });
    expect(within(kanban).getByText('3 sections · 4 cards')).toBeTruthy();
    expect(kanban.querySelectorAll('.idea-chrome-preview__section')).toHaveLength(3);
    expect(kanban.querySelectorAll('.idea-chrome-preview__note')).toHaveLength(4);
  });

  it('filters by search and by category chip', () => {
    const { cards } = setup();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'retro' } });
    expect(cards().map((card) => card.getAttribute('aria-labelledby'))).toEqual([
      'idea-preset-retro',
    ]);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '' } });
    const hiring = screen.getByRole('button', { name: /^Hiring/ });
    fireEvent.click(hiring);
    expect(hiring.getAttribute('aria-pressed')).toBe('true');
    expect(cards().length).toBe(BOARD_PRESETS.filter((p) => p.category === 'Hiring').length);
    expect(screen.getByRole('article', { name: 'Hiring decision evidence tree' })).toBeTruthy();
  });

  it('shows an empty state that clears the search', () => {
    const { cards } = setup();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzz-nothing' } });
    expect(cards()).toHaveLength(0);
    expect(screen.getByText('No templates match “zzz-nothing”.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(cards()).toHaveLength(BOARD_PRESETS.length);
  });

  it('applies the chosen template through the board API, then closes', () => {
    const board = fakeBoard();
    const { onApply, onClose } = setup({
      onApply: (preset) =>
        applyBoardPreset(board as unknown as BlueprintBoard, preset, { x: 500, y: 300 }),
    });
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'kanban' } });
    fireEvent.click(screen.getByRole('button', { name: 'Use template: Kanban' }));
    expect(onApply).toHaveBeenCalledWith(BOARD_PRESETS.find((p) => p.id === 'kanban'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(board.checkpoint).toHaveBeenCalled();
    expect(board.addSection).toHaveBeenCalledTimes(3);
    expect(board.addNote).toHaveBeenCalledTimes(4);
    expect(
      board.updateSection.mock.calls.map((call) => (call[1] as { title: string }).title),
    ).toEqual(['To do', 'Doing', 'Done']);
    expect(board.updateNote).toHaveBeenCalledWith(expect.any(String), { status: 'working' });
  });

  it('stays open and says why when the board refuses the template', () => {
    const { onClose, dialog } = setup({ onApply: () => 'Not enough room for 4 cards' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Use template: Kanban' }));
    expect(onClose).not.toHaveBeenCalled();
    expect(within(dialog).getByRole('alert').textContent).toBe('Not enough room for 4 cards');
  });

  it('is view-only without edit access', () => {
    const { onApply } = setup({ canEdit: false });
    expect(screen.getByText(/View only/)).toBeTruthy();
    const use = screen.getByRole('button', { name: 'Use template: Retro' }) as HTMLButtonElement;
    expect(use.disabled).toBe(true);
    fireEvent.click(use);
    expect(onApply).not.toHaveBeenCalled();
  });

  it('needs edit access for a comment-only guest', () => {
    const { onApply } = setup({ guestAccess: 'comment' });
    expect(screen.getByText(/^Needs edit access/)).toBeTruthy();
    const use = screen.getByRole('button', { name: 'Use template: Retro' }) as HTMLButtonElement;
    expect(use.disabled).toBe(true);
    expect(use.title).toBe('Needs edit access');
    fireEvent.click(use);
    expect(onApply).not.toHaveBeenCalled();
  });

  it('closes on Escape, the close button and a backdrop press', () => {
    const first = setup();
    fireEvent.keyDown(first.dialog, { key: 'Escape' });
    expect(first.onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Close templates' }));
    expect(first.onClose).toHaveBeenCalledTimes(2);
    fireEvent.pointerDown(first.dialog.parentElement!);
    expect(first.onClose).toHaveBeenCalledTimes(3);
    fireEvent.pointerDown(first.dialog);
    expect(first.onClose).toHaveBeenCalledTimes(3);
  });

  it('keeps Tab inside the dialog', () => {
    const { dialog } = setup();
    const close = screen.getByRole('button', { name: 'Close templates' });
    const buttons = within(dialog).getAllByRole('button');
    const last = buttons[buttons.length - 1]!;
    last.focus();
    fireEvent.keyDown(last, { key: 'Tab' });
    expect(document.activeElement).toBe(screen.getByRole('searchbox'));
    fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);
    expect(close).toBeTruthy();
  });

  it('keeps board events inside the portal', () => {
    const onBoard = vi.fn();
    render(
      <div onPointerDown={onBoard} onKeyDown={onBoard} onDoubleClick={onBoard}>
        <IdeaBoardTemplateGallery open onClose={vi.fn()} canEdit onApply={vi.fn()} />
      </div>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Templates' });
    fireEvent.pointerDown(dialog);
    fireEvent.keyDown(dialog, { key: 'n' });
    fireEvent.doubleClick(dialog);
    expect(onBoard).not.toHaveBeenCalled();
  });
});

describe('PresetPreview', () => {
  it('draws sections, cards and links in the template coordinate space', () => {
    const map = BOARD_PRESETS.find((preset) => preset.id === 'mind-map')!;
    const { container } = render(<PresetPreview preset={map} />);
    const svg = container.querySelector('svg')!;
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelectorAll('.idea-chrome-preview__note')).toHaveLength(map.notes.length);
    expect(container.querySelectorAll('.idea-chrome-preview__link')).toHaveLength(map.links.length);
    expect(svg.getAttribute('viewBox')?.split(' ')).toHaveLength(4);
  });
});
