/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import * as Y from 'yjs';
import { ToastProvider } from '@/shell/ToastProvider';
import { resetTemplateLibrariesForTests, templateLibrary } from '@/lib/templates';
import { addIdeaNote, addIdeaSection, readIdeaBoard, updateIdeaSection } from './ideaBoardDocument';
import {
  IdeaBoardTemplateGallery,
  PresetPreview,
  type IdeaBoardTemplateGalleryProps,
} from './IdeaBoardTemplateGallery';
import type { BoardTemplatePick, BoardTemplateSource } from './ideaBoardOwnTemplates';
import {
  BOARD_PRESETS,
  applyBoardBlueprint,
  blueprintBounds,
  type BlueprintBoard,
} from './ideaBoardPresets';

/** A handful is enough for most of these, and role queries over every card are slow. */
const FEW = [
  'mind-map',
  'kanban',
  'retro',
  'sailboat',
  'api-design',
  'incident-timeline',
  'hiring-evidence-tree',
  'debrief-calibration',
].map((id) => BOARD_PRESETS.find((preset) => preset.id === id)!);

beforeEach(() => {
  localStorage.clear();
  resetTemplateLibrariesForTests();
});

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

function sourceBoard(): BoardTemplateSource {
  const doc = new Y.Doc();
  const wins = addIdeaSection(doc, { x: 0, y: 0 })!;
  updateIdeaSection(doc, wins, { title: 'Wins' });
  const fixes = addIdeaSection(doc, { x: 900, y: 0 })!;
  updateIdeaSection(doc, fixes, { title: 'Fixes' });
  addIdeaNote(doc, { x: 40, y: 80 }, 'Sam Doe', wins, { title: 'Quiet launch' });
  addIdeaNote(doc, { x: 940, y: 80 }, 'Sam Doe', fixes, { title: 'Slow search' });
  return { content: readIdeaBoard(doc), title: 'Team Friday' };
}

function setup(
  props: Partial<Omit<IdeaBoardTemplateGalleryProps, 'onApply'>> & {
    onApply?: (template: BoardTemplatePick) => unknown;
  } = {},
) {
  const { onApply: answer, ...rest } = props;
  const onClose = vi.fn();
  const onApply = vi.fn((template: BoardTemplatePick) => {
    const result = answer?.(template);
    return typeof result === 'string' ? result : undefined;
  });
  const view = render(
    <ToastProvider>
      <IdeaBoardTemplateGallery
        open
        canEdit
        presets={FEW}
        {...rest}
        onClose={onClose}
        onApply={onApply}
      />
    </ToastProvider>,
  );
  const dialog = screen.getByRole('dialog', { name: 'Templates' });
  const cards = () => within(dialog).queryAllByRole('listitem');
  const search = (value: string) =>
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search templates' }), {
      target: { value },
    });
  return { ...view, onClose, onApply, dialog, cards, search };
}

const card = (name: string) => screen.getByRole('button', { name });

describe('IdeaBoardTemplateGallery', () => {
  it('renders nothing while closed', () => {
    render(<IdeaBoardTemplateGallery open={false} onClose={vi.fn()} canEdit onApply={vi.fn()} />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows every template with a layout preview and focuses search', () => {
    const { cards } = setup({ presets: undefined });
    expect(cards()).toHaveLength(BOARD_PRESETS.length);
    expect(document.activeElement).toBe(
      screen.getByRole('searchbox', { name: 'Search templates' }),
    );
    const kanban = card('Kanban');
    expect(within(kanban).getByText('3 sections · 4 cards')).toBeTruthy();
    expect(kanban.querySelectorAll('.idea-chrome-preview__section')).toHaveLength(3);
    expect(kanban.querySelectorAll('.idea-chrome-preview__note')).toHaveLength(4);
  });

  it('offers the templates of the current mode first', () => {
    const { cards } = setup({ featuredPresetIds: ['sailboat', 'kanban'] });
    const first = cards()
      .slice(0, 2)
      .map((item) => within(item).getAllByRole('heading')[0]!.textContent);
    expect(first.sort()).toEqual(['Kanban', 'Sailboat']);
  });

  it('finds a template by its name, its keywords and the words on its cards', () => {
    const { cards, search } = setup();
    const first = () => within(cards()[0]!).getByRole('heading').textContent;
    search('retro');
    expect(first()).toBe('Retro');
    search('postmortem');
    expect(cards().map((item) => within(item).getByRole('heading').textContent)).toContain(
      'Incident timeline',
    );
    search('idempotency');
    expect(first()).toBe('API design');
  });

  it('filters by group', () => {
    const { cards } = setup();
    const filters = within(screen.getByRole('group', { name: 'Filter templates' }));
    const hiring = filters.getByRole('button', { name: /^Hiring/ });
    fireEvent.click(hiring);
    expect(hiring.getAttribute('aria-pressed')).toBe('true');
    expect(cards()).toHaveLength(2);
    expect(card('Hiring decision evidence tree')).toBeTruthy();
  });

  it('shows an empty state that brings every template back', () => {
    const { cards, search } = setup();
    search('zzz-nothing');
    expect(cards()).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Show all templates' }));
    expect(cards()).toHaveLength(FEW.length);
  });

  it('applies the chosen template through the board API, then closes', () => {
    const board = fakeBoard();
    const { onApply, onClose } = setup({
      onApply: (template) =>
        applyBoardBlueprint(board as unknown as BlueprintBoard, template, { x: 500, y: 300 }),
    });
    fireEvent.click(card('Kanban'));
    const kanban = BOARD_PRESETS.find((p) => p.id === 'kanban')!;
    expect(onApply).toHaveBeenCalledWith({
      title: 'Kanban',
      sections: kanban.sections,
      notes: kanban.notes,
      links: kanban.links,
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(board.checkpoint).toHaveBeenCalled();
    expect(
      board.updateSection.mock.calls.map((call) => (call[1] as { title: string }).title),
    ).toEqual(['To do', 'Doing', 'Done']);
    expect(board.addNote).toHaveBeenCalledTimes(4);
    expect(board.updateNote).toHaveBeenCalledWith(expect.any(String), { status: 'working' });
  });

  it('remembers stars and recent use', () => {
    const first = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Star Sailboat' }));
    fireEvent.click(card('Kanban'));
    first.unmount();
    const { cards } = setup();
    fireEvent.click(screen.getByRole('button', { name: /^Starred/ }));
    expect(cards()).toHaveLength(1);
    expect(card('Sailboat')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Recent/ }));
    expect(cards()).toHaveLength(1);
    expect(card('Kanban')).toBeTruthy();
  });

  it('stays open and says why when the board refuses the template', () => {
    const { onClose, dialog } = setup({ onApply: () => 'Not enough room for 4 cards' });
    fireEvent.click(card('Kanban'));
    expect(onClose).not.toHaveBeenCalled();
    expect(within(dialog).getByRole('alert').textContent).toBe('Not enough room for 4 cards');
    expect(templateLibrary('learn', 'idea-boards').getState().used).toEqual({});
  });

  it.each([
    [{ canEdit: false }, /^View only/],
    [{ guestAccess: 'comment' as const }, /^Needs edit access: you can comment/],
  ])('adds and saves nothing without edit access (%o)', (access, note) => {
    const { onApply, onClose } = setup({ ...access, source: sourceBoard() });
    expect(screen.getByText(note)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save this board' })).toBeNull();
    fireEvent.click(card('Retro'));
    expect(onApply).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe('Needs edit access to add “Retro”.');
  });

  it('clears the search on the first Escape and closes on the next', () => {
    const { onClose, search } = setup();
    search('retro');
    const box = screen.getByRole('searchbox');
    fireEvent.keyDown(box, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    expect((box as HTMLInputElement).value).toBe('');
    fireEvent.keyDown(box, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes from the close button and the backdrop', () => {
    const { onClose } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Close templates' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('keeps Tab inside the dialog', () => {
    const { dialog } = setup();
    const buttons = within(dialog).getAllByRole('button');
    const last = buttons[buttons.length - 1]!;
    last.focus();
    fireEvent.keyDown(last, { key: 'Tab' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close templates' }));
  });

  it('keeps board events inside the portal', () => {
    const onBoard = vi.fn();
    render(
      <div onPointerDown={onBoard} onKeyDown={onBoard} onDoubleClick={onBoard} onWheel={onBoard}>
        <IdeaBoardTemplateGallery open onClose={vi.fn()} canEdit presets={FEW} onApply={vi.fn()} />
      </div>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Templates' });
    fireEvent.pointerDown(dialog);
    fireEvent.keyDown(dialog, { key: 'n' });
    fireEvent.doubleClick(dialog);
    fireEvent.wheel(dialog);
    expect(onBoard).not.toHaveBeenCalled();
  });
});

describe('your own board templates', () => {
  const save = (name: string, drop: string[] = []) => {
    const dialog = screen.getByRole('dialog', { name: 'Save as template' });
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: name } });
    for (const part of drop)
      fireEvent.click(within(dialog).getByRole('checkbox', { name: new RegExp(part) }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save template' }));
  };

  it('saves the board, then adds it back', () => {
    const { onApply, onClose } = setup({ source: sourceBoard() });
    fireEvent.click(screen.getByRole('button', { name: 'Save this board' }));
    const name = within(screen.getByRole('dialog', { name: 'Save as template' })).getByRole(
      'textbox',
    ) as HTMLInputElement;
    expect(name.value).toBe('Team Friday');
    save('Friday retro');
    expect(screen.queryByRole('dialog', { name: 'Save as template' })).toBeNull();
    expect(screen.getByText('Saved “Friday retro” to your templates')).toBeTruthy();
    const own = card('Friday retro');
    expect(within(own.closest('li')!).getByText('Yours')).toBeTruthy();
    expect(within(own).getByText('2 sections · 2 cards')).toBeTruthy();
    expect(within(own).getByText('Wins, Fixes')).toBeTruthy();
    expect(own.querySelectorAll('.idea-chrome-preview__section')).toHaveLength(2);
    fireEvent.click(own);
    const picked = onApply.mock.calls[0]![0];
    expect(picked.title).toBe('Friday retro');
    expect(picked.notes.map((note) => note.title)).toEqual(['Quiet launch', 'Slow search']);
    expect(blueprintBounds(picked)!.width).toBeGreaterThan(900);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps only the sections that stay ticked', () => {
    setup({ source: sourceBoard() });
    fireEvent.click(screen.getByRole('button', { name: 'Save this board' }));
    save('Just the wins', ['Fixes']);
    expect(within(card('Just the wins')).getByText('1 section · 1 card')).toBeTruthy();
  });

  it('saves only the selection when there is one', () => {
    const source = sourceBoard();
    setup({
      source: {
        ...source,
        selection: { noteIds: [], sectionIds: [source.content.sections[1]!.id] },
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save selection' }));
    save('Fix list');
    expect(within(card('Fix list')).getByText('Fixes')).toBeTruthy();
  });

  it('says why an empty board cannot be saved', () => {
    setup({ source: { content: { notes: [], sections: [], links: [] }, title: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save this board' }));
    expect(screen.getByRole('alert').textContent).toMatch(/nothing here to save yet/);
    expect(screen.queryByRole('dialog', { name: 'Save as template' })).toBeNull();
  });

  it('keeps the save dialog open and says why when the board is too long', () => {
    const { content, title } = sourceBoard();
    const long = content.notes.map((note) => ({ ...note, body: 'x'.repeat(20_000) }));
    setup({ source: { content: { ...content, notes: long }, title } });
    fireEvent.click(screen.getByRole('button', { name: 'Save this board' }));
    save('Too long');
    const dialog = screen.getByRole('dialog', { name: 'Save as template' });
    expect(within(dialog).getByRole('alert').textContent).toMatch(/times what a template holds/);
    expect(templateLibrary('learn', 'idea-boards').getState().items).toEqual([]);
  });

  it('renames one and deletes it with a way back', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Make Sailboat yours' }));
    fireEvent.click(screen.getByRole('button', { name: /^Edit Sailboat/ }));
    const dialog = screen.getByRole('dialog', { name: 'Edit template' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: /^Name/ }), {
      target: { value: 'Half way check' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    expect(within(card('Half way check')).getByText('4 sections · 6 cards')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Half way check' }));
    expect(screen.queryByRole('button', { name: 'Half way check' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(card('Half way check')).toBeTruthy();
  });

  it('says so when a saved template cannot be read', () => {
    templateLibrary('learn', 'idea-boards').save({
      title: 'Broken',
      payload: { sections: [], notes: [], links: [] },
    });
    const { onApply } = setup();
    fireEvent.click(card('Broken'));
    expect(onApply).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toMatch(/could not be read/);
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
