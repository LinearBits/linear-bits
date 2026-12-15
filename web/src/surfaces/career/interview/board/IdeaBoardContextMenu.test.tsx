/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import * as Y from 'yjs';
import {
  addIdeaNote,
  readIdeaBoard,
  updateIdeaNote,
  type IdeaNote,
  type IdeaSection,
} from './ideaBoardDocument';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

const flags = vi.hoisted(() => ({ roomsStudio: true, hideHints: false }));
vi.mock('./ideaBoardViewer', () => ({
  useBoardViewer: () => ({ policy: { hideSolutions: false, hideHints: flags.hideHints } }),
}));
vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>();
  return {
    ...actual,
    useFeatureFlag: (key: Parameters<typeof actual.useFeatureFlag>[0]) =>
      key === 'rooms_studio' ? flags.roomsStudio : actual.useFeatureFlag(key),
  };
});

import { IdeaBoardContextMenu, type IdeaBoardContextMenuProps } from './IdeaBoardContextMenu';

afterEach(() => {
  cleanup();
  flags.roomsStudio = true;
  flags.hideHints = false;
});

const note = (patch: Partial<IdeaNote> = {}) =>
  ({
    id: 'n1',
    title: 'Clarify',
    color: 'sun',
    status: 'open',
    kind: 'idea',
    meta: {},
    sectionId: null,
    ...patch,
  }) as IdeaNote;

const section = { id: 's1', title: 'Plan', color: 'sky' } as IdeaSection;

function board(patch: Partial<IdeaBoardApi> = {}): IdeaBoardApi {
  return {
    canEdit: true,
    guestAccess: 'edit',
    notes: [note()],
    sections: [section],
    links: [],
    checkpoint: vi.fn(),
    updateNote: vi.fn(),
    updateSection: vi.fn(),
    removeSection: vi.fn(),
    removeNoteBridged: vi.fn(),
    ...patch,
  } as unknown as IdeaBoardApi;
}

function props(patch: Partial<IdeaBoardContextMenuProps>): IdeaBoardContextMenuProps {
  return {
    x: 20,
    y: 20,
    target: { kind: 'note', note: note() },
    board: board(),
    pendingSource: null,
    onClose: vi.fn(),
    onAddNote: vi.fn(),
    onAddCatalog: vi.fn(),
    onAddNoteToSection: vi.fn(),
    onOpenLibrary: vi.fn(),
    onConnect: vi.fn(),
    onReveal: vi.fn(),
    onEditLink: vi.fn(),
    onOpenSettings: vi.fn(),
    nodeActions: () => [],
    ...patch,
  };
}

describe('IdeaBoardContextMenu', () => {
  it('shows the card as it is now while the menu stays open across picks', () => {
    const view = render(<IdeaBoardContextMenu {...props({})} />);
    const status = screen.getByRole('group', { name: 'Status' });
    expect(within(status).getByRole('button', { name: 'Open' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    // The board answers the pick; the target the menu was opened with is a stale copy.
    view.rerender(
      <IdeaBoardContextMenu {...props({ board: board({ notes: [note({ status: 'done' })] }) })} />,
    );
    expect(within(status).getByRole('button', { name: 'Done' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('opens a palace room in the Rooms Studio only while rooms_studio is on', () => {
    const room = note({ kind: 'room', referenceId: 'two-pointers', palaceId: 'algorithms-house' });
    const view = () => (
      <IdeaBoardContextMenu
        {...props({ target: { kind: 'note', note: room }, board: board({ notes: [room] }) })}
      />
    );
    const { unmount } = render(view());
    expect(screen.getByRole('menuitem', { name: 'Open memory room' })).toBeTruthy();
    unmount();

    flags.roomsStudio = false;
    render(view());
    expect(screen.queryByRole('menuitem', { name: 'Open memory room' })).toBeNull();
  });

  it("marks a section's cards done in one write, not one per card", () => {
    const doc = new Y.Doc();
    const ids = [0, 1, 2].map((index) =>
      addIdeaNote(doc, { x: index * 320, y: 0 }, 'me', null, { title: `${index}` })!,
    );
    let updates = 0;
    doc.on('update', () => {
      updates += 1;
    });
    render(
      <IdeaBoardContextMenu
        {...props({
          target: { kind: 'section', section },
          board: board({
            doc,
            notes: ids.map((id) => note({ id, sectionId: section.id })),
            updateNote: ((id: string, change: Parameters<typeof updateIdeaNote>[2]) =>
              updateIdeaNote(doc, id, change)) as IdeaBoardApi['updateNote'],
          }),
        })}
      />,
    );
    fireEvent.click(screen.getByRole('menuitem', { name: 'Mark all done' }));
    expect(readIdeaBoard(doc).notes.map((item) => item.status)).toEqual(['done', 'done', 'done']);
    expect(updates).toBe(1);
  });

  it('offers a commenting guest no section changes it is not allowed to make', () => {
    render(
      <IdeaBoardContextMenu
        {...props({
          target: { kind: 'section', section },
          board: board({ guestAccess: 'comment' }),
        })}
      />,
    );
    expect(
      (screen.getByRole('menuitem', { name: /Delete section/ }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Section color: Blue' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('quick-inserts a note on the empty canvas, a commenting guest included', () => {
    const onAddCatalog = vi.fn();
    render(
      <IdeaBoardContextMenu
        {...props({
          target: { kind: 'stage', point: { x: 5, y: 6 } },
          board: board({ guestAccess: 'comment' }),
          onAddCatalog,
        })}
      />,
    );
    const quick = screen.getByRole('group', { name: 'Quick insert' });
    const add = within(quick).getByRole('button', { name: 'Note' }) as HTMLButtonElement;
    expect(add.disabled).toBe(false);
    expect(
      (within(quick).getByRole('button', { name: 'Code' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    fireEvent.click(add);
    expect(onAddCatalog).toHaveBeenCalledWith(expect.objectContaining({ id: 'idea' }), {
      x: 5,
      y: 6,
    });
  });

  it('gives focus back to what had it when the menu closes', () => {
    const card = document.createElement('button');
    document.body.append(card);
    card.focus();
    const view = render(<IdeaBoardContextMenu {...props({})} />);
    expect(document.activeElement).not.toBe(card);
    view.unmount();
    expect(document.activeElement).toBe(card);
    card.remove();
  });

  it('offers a commenting guest no edits on a card that is not theirs', () => {
    render(
      <IdeaBoardContextMenu {...props({ board: board({ mayEditNote: () => false } as never) })} />,
    );
    expect(screen.getByRole('menuitem', { name: /^Delete/ }).hasAttribute('disabled')).toBe(true);
    const status = screen.getByRole('group', { name: 'Status' });
    expect(within(status).getByRole('button', { name: 'Done' }).hasAttribute('disabled')).toBe(
      true,
    );
  });

  it('keeps a masked memory room nameless and view-only', () => {
    flags.hideHints = true;
    const room = note({ kind: 'room', title: 'Two pointers' });
    render(
      <IdeaBoardContextMenu
        {...props({ target: { kind: 'note', note: room }, board: board({ notes: [room] }) })}
      />,
    );
    expect(screen.queryByText('Two pointers')).toBeNull();
    expect(screen.getByRole('menu', { name: 'Memory room menu' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: /^Delete/ }).hasAttribute('disabled')).toBe(true);
  });

  it('closes on Escape', () => {
    const onClose = vi.fn();
    render(<IdeaBoardContextMenu {...props({ onClose })} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });

  it('closes on an outside click that lands right after a re-render with a new onClose', () => {
    vi.useFakeTimers();
    try {
      const firstClose = vi.fn();
      const view = render(<IdeaBoardContextMenu {...props({ onClose: firstClose })} />);
      vi.advanceTimersByTime(20);
      const latestClose = vi.fn();
      view.rerender(<IdeaBoardContextMenu {...props({ onClose: latestClose })} />);
      fireEvent.pointerDown(document.body);
      expect(latestClose).toHaveBeenCalledTimes(1);
      expect(firstClose).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
