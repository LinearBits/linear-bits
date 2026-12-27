/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useLayoutEffect } from 'react';
import { PlayIcon } from 'lucide-react';
import { createPortal } from 'react-dom';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { IdeaNote } from './ideaBoardDocument';
import type { IdeaNodeAction, IdeaNodeBodyProps } from './ideaNodeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import { claimFormatDock, useFormatDock } from './ideaFormatDock';
import { IdeaNodeTopPanel } from './IdeaNodeTopPanel';

/** Stands in for the card's Draft editor: claims the dock and portals its bar into it. */
function DockedEditor({ id }: { id: string }) {
  const runtime = useAppRuntime();
  const dock = useFormatDock(id);
  useLayoutEffect(() => claimFormatDock(id, runtime), [id, runtime]);
  const bar = (
    <button tabIndex={0} type="button" aria-label="Bold">
      B
    </button>
  );
  return dock ? createPortal(bar, dock) : <div data-testid="inline-pill">{bar}</div>;
}

const note = {
  id: 'n1',
  kind: 'idea',
  title: 'Plan',
  color: 'sun',
  shape: 'card',
  meta: {},
} as unknown as IdeaNote;

function setup({
  editing,
  withEditor,
  actions = [],
}: {
  editing: boolean;
  withEditor: boolean;
  actions?: IdeaNodeAction[];
}) {
  const setEditing = vi.fn();
  const board = { canEdit: true, checkpoint: vi.fn(), updateNote: vi.fn() };
  const props = {
    note,
    board: board as unknown as IdeaBoardApi,
    env: {},
    editing,
    setEditing,
    selected: true,
    far: false,
  } as unknown as IdeaNodeBodyProps;
  const runtime = createTestRuntime();
  const view = render(
    <RuntimeProvider runtime={runtime}>
      <article data-note-id={note.id} tabIndex={-1}>
        <IdeaNodeTopPanel
          props={props}
          actions={actions}
          pendingSource={null}
          onConnect={vi.fn()}
          onDelete={vi.fn()}
        />
        {withEditor ? <DockedEditor id={note.id} /> : null}
      </article>
    </RuntimeProvider>,
  );
  return {
    setEditing,
    view,
    toolbar: () => screen.getByRole('toolbar', { name: /Tools for note/ }),
  };
}

afterEach(cleanup);

describe('IdeaNodeTopPanel writing mode', () => {
  it('docks the editor formatting and swaps card actions for Done while a text card is written', () => {
    const { setEditing, toolbar } = setup({ editing: true, withEditor: true });
    const bar = within(toolbar());
    expect(bar.getByRole('button', { name: 'Bold' })).toBeTruthy();
    expect(screen.queryByTestId('inline-pill')).toBeNull();
    expect(bar.queryByRole('button', { name: /^Delete/ })).toBeNull();
    expect(bar.queryByRole('button', { name: /^Connect/ })).toBeNull();
    expect(bar.getByRole('button', { name: /More actions/ })).toBeTruthy();

    fireEvent.click(bar.getByRole('button', { name: 'Done editing Plan' }));
    expect(setEditing).toHaveBeenCalledWith(false);
    expect(document.activeElement?.getAttribute('data-note-id')).toBe('n1');
  });

  it('keeps the card actions when nothing claims the dock (not editing, or a document card)', () => {
    const idle = setup({ editing: false, withEditor: false });
    expect(within(idle.toolbar()).getByRole('button', { name: /^Delete/ })).toBeTruthy();
    expect(within(idle.toolbar()).queryByRole('button', { name: /^Done editing/ })).toBeNull();
    cleanup();

    const unclaimed = setup({ editing: true, withEditor: false });
    const bar = within(unclaimed.toolbar());
    expect(bar.getByRole('button', { name: /^Delete/ })).toBeTruthy();
    expect(bar.queryByRole('button', { name: /^Done editing/ })).toBeNull();
    expect(
      unclaimed.toolbar().querySelector('.idea-node-bar__format')?.hasAttribute('hidden'),
    ).toBe(true);
  });

  it('falls back to the inline pill once the toolbar is gone', () => {
    const { view } = setup({ editing: true, withEditor: true });
    view.rerender(
      <article data-note-id={note.id}>
        <DockedEditor id={note.id} />
      </article>,
    );
    expect(screen.getByTestId('inline-pill')).toBeTruthy();
  });
});

describe('IdeaNodeTopPanel size menu', () => {
  it('keeps a hover-opened size menu open while a size is being typed', () => {
    vi.useFakeTimers();
    try {
      setup({ editing: false, withEditor: false });
      fireEvent.pointerEnter(screen.getByTestId('node-resize-btn'), { pointerType: 'mouse' });
      act(() => {
        vi.advanceTimersByTime(200);
      });
      const menu = screen.getByTestId('node-resize-menu');
      fireEvent.focus(within(menu).getByRole('spinbutton', { name: 'Card width' }));
      fireEvent.pointerLeave(menu, { pointerType: 'mouse' });
      act(() => {
        vi.advanceTimersByTime(500);
      });
      expect(screen.getByTestId('node-resize-menu')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('still closes a hover-opened size menu nobody typed into', () => {
    vi.useFakeTimers();
    try {
      setup({ editing: false, withEditor: false });
      fireEvent.pointerEnter(screen.getByTestId('node-resize-btn'), { pointerType: 'mouse' });
      act(() => {
        vi.advanceTimersByTime(200);
      });
      fireEvent.pointerLeave(screen.getByTestId('node-resize-menu'), { pointerType: 'mouse' });
      act(() => {
        vi.advanceTimersByTime(500);
      });
      expect(screen.queryByTestId('node-resize-menu')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('spells a key name whole outside Apple platforms', () => {
    vi.stubGlobal('navigator', { platform: 'Win32', userAgent: 'Windows NT 10.0' });
    try {
      const action = { icon: PlayIcon, run: vi.fn(), group: 'kind', primary: true } as const;
      setup({
        editing: false,
        withEditor: false,
        actions: [
          { ...action, id: 'edit', label: 'Edit', shortcut: 'Enter' },
          { ...action, id: 'run', label: 'Run', shortcut: '⌘⏎' },
        ] as unknown as IdeaNodeAction[],
      });
      expect(screen.getByRole('button', { name: 'Edit' }).title).toBe('Edit (Enter)');
      expect(screen.getByRole('button', { name: 'Run' }).title).toBe('Run (Ctrl+Enter)');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
