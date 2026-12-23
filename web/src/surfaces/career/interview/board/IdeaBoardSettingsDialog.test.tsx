/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { IdeaBoardSettingsDialog } from './IdeaBoardSettingsDialog';
import { resetBoardAppearanceCache, useBoardAppearance } from './ideaBoardAppearance';
import * as Y from 'yjs';
import {
  addIdeaNote,
  readIdeaBoard,
  updateIdeaNote,
  type IdeaNote,
  type IdeaSection,
} from './ideaBoardDocument';
import type { IdeaNodeBodyProps, IdeaNodeEnv } from './ideaNodeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

function Probe() {
  const [appearance] = useBoardAppearance();
  return <output data-testid="appearance">{JSON.stringify(appearance)}</output>;
}
const appearance = () => JSON.parse(screen.getByTestId('appearance').textContent ?? '{}');

const note = (patch: Partial<IdeaNote> = {}): IdeaNote => ({
  id: 'n1',
  title: 'Plan',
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
  author: 'Ada',
  createdAt: 1,
  ...patch,
});

const section: IdeaSection = {
  id: 's1',
  title: 'Discovery',
  color: 'sky',
  x: 0,
  y: 0,
  width: 600,
  height: 400,
  collapsed: false,
  label: '',
  description: '',
  createdAt: 1,
};

function boardWith(notes: IdeaNote[], canEdit = true) {
  return {
    canEdit,
    notes,
    sections: [section],
    links: [],
    checkpoint: vi.fn(),
    updateNote: vi.fn(),
    updateSection: vi.fn(),
    setNoteMeta: vi.fn(),
  } as unknown as IdeaBoardApi & {
    updateNote: ReturnType<typeof vi.fn>;
    updateSection: ReturnType<typeof vi.fn>;
    checkpoint: ReturnType<typeof vi.fn>;
  };
}

function cardProps(board: IdeaBoardApi, card: IdeaNote): IdeaNodeBodyProps {
  return {
    note: card,
    board,
    env: { notify: vi.fn() } as unknown as IdeaNodeEnv,
    editing: false,
    setEditing: vi.fn(),
    selected: true,
    far: false,
  };
}

let runtime: AppRuntime;

beforeEach(() => {
  runtime = createTestRuntime();
  window.localStorage.clear();
  resetBoardAppearanceCache(runtime);
});

describe('IdeaBoardSettingsDialog', () => {
  it('renders nothing while closed', () => {
    render(<IdeaBoardSettingsDialog open={false} onClose={vi.fn()} board={boardWith([])} />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('lists board, card-kind and tool tabs vertically and switches panels', () => {
    render(<IdeaBoardSettingsDialog open onClose={vi.fn()} board={boardWith([])} />);
    const tablist = screen.getByRole('tablist', { name: 'Settings' });
    expect(tablist.getAttribute('aria-orientation')).toBe('vertical');
    expect(within(tablist).getByRole('tab', { name: 'Canvas' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(within(tablist).getByRole('tab', { name: 'Code' })).toBeTruthy();
    expect(within(tablist).getByRole('tab', { name: 'Planning poker' })).toBeTruthy();
    fireEvent.click(within(tablist).getByRole('tab', { name: 'Connections' }));
    expect(screen.getByRole('tabpanel').textContent).toContain('How new connections look');
  });

  it('writes canvas and connection defaults to this viewer only', () => {
    render(
      <RuntimeProvider runtime={runtime}>
        <IdeaBoardSettingsDialog open onClose={vi.fn()} board={boardWith([])} />
        <Probe />
      </RuntimeProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Grid' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Snap to grid' }));
    expect(appearance()).toMatchObject({ background: 'grid', snap: true });
    fireEvent.click(screen.getByRole('tab', { name: 'Connections' }));
    fireEvent.click(screen.getByRole('button', { name: 'Elbow' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Flow animation' }));
    expect(appearance().linkDefaults).toEqual({ path: 'step', animated: true });
  });

  it('opens on the selected card and edits it as one undo step per change', () => {
    const card = note();
    const board = boardWith([card]);
    render(
      <IdeaBoardSettingsDialog
        open
        onClose={vi.fn()}
        board={board}
        cardProps={cardProps(board, card)}
      />,
    );
    expect(screen.getByRole('tab', { selected: true }).textContent).toBe('PlanIdea');
    fireEvent.click(screen.getByRole('button', { name: 'Card color: Blue' }));
    expect(board.checkpoint).toHaveBeenCalledTimes(1);
    expect(board.updateNote).toHaveBeenCalledWith('n1', { color: 'sky' });
    const title = screen.getByRole('textbox', { name: 'Card title' });
    // No longer than the document keeps, so nothing is cut after the fact.
    expect((title as HTMLInputElement).maxLength).toBe(100);
    fireEvent.change(title, { target: { value: 'Launch plan' } });
    fireEvent.blur(title);
    expect(board.updateNote).toHaveBeenLastCalledWith('n1', { title: 'Launch plan' });
    const tags = screen.getByRole('textbox', { name: 'Tags' });
    fireEvent.change(tags, { target: { value: '#risk, scope, risk' } });
    fireEvent.keyDown(tags, { key: 'Enter' });
    expect(board.updateNote).toHaveBeenLastCalledWith('n1', { tags: ['risk', 'scope'] });
  });

  it('disables card edits for viewers', () => {
    const card = note();
    const board = boardWith([card], false);
    render(
      <IdeaBoardSettingsDialog
        open
        onClose={vi.fn()}
        board={board}
        cardProps={cardProps(board, card)}
      />,
    );
    expect((screen.getByRole('textbox', { name: 'Card title' }) as HTMLInputElement).disabled).toBe(
      true,
    );
    expect(screen.getByRole('switch', { name: 'Focus' }).hasAttribute('disabled')).toBe(true);
  });

  it('edits the selected section', () => {
    const board = boardWith([]);
    render(
      <IdeaBoardSettingsDialog
        open
        onClose={vi.fn()}
        board={board}
        section={section}
        initialTab="section"
      />,
    );
    fireEvent.click(screen.getByRole('switch', { name: 'Collapsed' }));
    expect(board.updateSection).toHaveBeenCalledWith('s1', { collapsed: true });
  });

  it('sets a kind default color and selects every card of the kind', () => {
    const onSelectCards = vi.fn();
    const board = boardWith([note(), note({ id: 'n2' }), note({ id: 'c1', kind: 'code' })]);
    render(
      <RuntimeProvider runtime={runtime}>
        <IdeaBoardSettingsDialog
          open
          onClose={vi.fn()}
          board={board}
          initialTab="kind:idea"
          onSelectCards={onSelectCards}
        />
        <Probe />
      </RuntimeProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Idea default color: Green' }));
    expect(appearance().kindColors).toEqual({ idea: 'mint' });
    fireEvent.click(screen.getByRole('button', { name: 'Select all' }));
    expect(onSelectCards).toHaveBeenCalledWith(['n1', 'n2']);
  });

  it('recolors every card of a kind in one write, not one per card', () => {
    const doc = new Y.Doc();
    const ids = [0, 1, 2].map((index) =>
      addIdeaNote(doc, { x: index * 320, y: 0 }, 'me', null, { title: `${index}` })!,
    );
    let updates = 0;
    doc.on('update', () => {
      updates += 1;
    });
    const board = {
      ...boardWith(ids.map((id) => note({ id }))),
      doc,
      updateNote: (id: string, change: Parameters<typeof updateIdeaNote>[2]) =>
        updateIdeaNote(doc, id, change),
    } as unknown as IdeaBoardApi;
    render(<IdeaBoardSettingsDialog open onClose={vi.fn()} board={board} initialTab="kind:idea" />);
    fireEvent.click(screen.getByRole('button', { name: 'Recolor every idea: Green' }));
    expect(readIdeaBoard(doc).notes.map((item) => item.color)).toEqual(['mint', 'mint', 'mint']);
    expect(updates).toBe(1);
  });

  it('filters tabs and moves between them with the arrow keys', () => {
    render(<IdeaBoardSettingsDialog open onClose={vi.fn()} board={boardWith([])} />);
    fireEvent.change(screen.getByRole('searchbox', { name: 'Find a setting' }), {
      target: { value: 'short' },
    });
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Shortcuts']);
    fireEvent.change(screen.getByRole('searchbox', { name: 'Find a setting' }), {
      target: { value: '' },
    });
    const canvas = screen.getByRole('tab', { name: 'Canvas' });
    canvas.focus();
    fireEvent.keyDown(canvas, { key: 'ArrowDown' });
    expect(screen.getByRole('tab', { name: 'Connections' }).getAttribute('aria-selected')).toBe(
      'true',
    );
  });

  it('saves a typed card title when Escape closes the dialog', () => {
    const card = note();
    const board = boardWith([card]);
    const onClose = vi.fn();
    render(
      <IdeaBoardSettingsDialog
        open
        onClose={onClose}
        board={board}
        cardProps={cardProps(board, card)}
      />,
    );
    const title = screen.getByRole('textbox', { name: 'Card title' });
    title.focus();
    fireEvent.change(title, { target: { value: 'Renamed' } });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();
    expect(board.updateNote).toHaveBeenLastCalledWith('n1', { title: 'Renamed' });
  });

  it('toggles the shortcut map with ? from inside the dialog', () => {
    const onClose = vi.fn();
    render(<IdeaBoardSettingsDialog open onClose={onClose} board={boardWith([])} />);
    const dialog = screen.getByRole('dialog');
    fireEvent.keyDown(dialog, { key: '?' });
    expect(screen.getByRole('tab', { selected: true }).textContent).toContain('Shortcuts');
    fireEvent.keyDown(dialog, { key: '?' });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('closes on Escape and the close button', () => {
    const onClose = vi.fn();
    render(<IdeaBoardSettingsDialog open onClose={onClose} board={boardWith([])} />);
    fireEvent.click(screen.getByRole('button', { name: 'Close board settings' }));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('drops aria-labelledby when search hides the active tab', () => {
    render(<IdeaBoardSettingsDialog open onClose={vi.fn()} board={boardWith([])} />);
    fireEvent.change(screen.getByRole('searchbox', { name: 'Find a setting' }), {
      target: { value: 'short' },
    });
    const panel = screen.getByRole('tabpanel');
    expect(panel.getAttribute('aria-labelledby')).toBeNull();
    expect(panel.getAttribute('aria-label')).toBe('Canvas');
  });
});
