/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DraftNotesEditor, draftRawFromPlain, plainTextFromDraftRaw } from './index';
import { coreDraftPlugins } from './plugins';

const draft = vi.hoisted(() => ({ convertToRaw: vi.fn() }));
vi.mock('draft-js', async (importOriginal) => {
  // draft-js is CommonJS: its API sits on the default export.
  const loaded = await importOriginal<{ default?: typeof import('draft-js') }>();
  const actual = loaded.default ?? (loaded as unknown as typeof import('draft-js'));
  draft.convertToRaw.mockImplementation(actual.convertToRaw);
  const mocked = { ...actual, convertToRaw: draft.convertToRaw };
  return { ...mocked, default: mocked };
});

afterEach(cleanup);

const undoButton = () => screen.getByRole('button', { name: '↺' });
const editable = () => document.querySelector<HTMLElement>('[contenteditable="true"]')!;

/** Renders a note a teammate then replaced, so Undo makes a local edit. */
async function renderWithUndo(onChange: (raw: string) => void) {
  const view = render(
    <DraftNotesEditor value={draftRawFromPlain('first draft')} onChange={onChange} />,
  );
  const remote = draftRawFromPlain('from teammate');
  view.rerender(<DraftNotesEditor value={remote} onChange={onChange} />);
  await screen.findByText('from teammate');
  // The toolbar reads the editor's state as of its last render.
  view.rerender(<DraftNotesEditor value={remote} onChange={onChange} />);
  await waitFor(() => expect((undoButton() as HTMLButtonElement).disabled).toBe(false));
  return { ...view, remote };
}

describe('DraftNotesEditor change reporting', () => {
  it('neither serializes nor saves the note for a caret or focus change', async () => {
    const onChange = vi.fn();
    render(<DraftNotesEditor value={draftRawFromPlain('hello')} onChange={onChange} />);
    draft.convertToRaw.mockClear();
    fireEvent.focus(editable());
    fireEvent.focusOut(editable());
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(draft.convertToRaw).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('saves an edit after the typing pause, not on the change itself', async () => {
    const onChange = vi.fn();
    await renderWithUndo(onChange);
    fireEvent.click(undoButton());
    expect(onChange).not.toHaveBeenCalled();
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    expect(plainTextFromDraftRaw(onChange.mock.lastCall![0] as string)).toBe('first draft');
  });

  it('saves a pending edit at once when focus leaves the editor', async () => {
    const onChange = vi.fn();
    await renderWithUndo(onChange);
    fireEvent.click(undoButton());
    fireEvent.focusOut(screen.getByRole('group', { name: 'Rich text editor' }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(plainTextFromDraftRaw(onChange.mock.lastCall![0] as string)).toBe('first draft');
  });

  // A reload or tab close never unmounts, so the typing pause used to lose the last words.
  it('saves a pending edit when the page hides, once even if it then unmounts', async () => {
    const onChange = vi.fn();
    const { unmount } = await renderWithUndo(onChange);
    fireEvent.click(undoButton());
    expect(onChange).not.toHaveBeenCalled();
    act(() => void window.dispatchEvent(new Event('pagehide')));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(plainTextFromDraftRaw(onChange.mock.lastCall![0] as string)).toBe('first draft');
    unmount();
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('reconsiders a teammate edit on pagehide after saving the pending local change once', async () => {
    const onChange = vi.fn();
    const { rerender, unmount } = await renderWithUndo(onChange);
    fireEvent.click(undoButton());
    const incoming = draftRawFromPlain('new teammate edit');
    rerender(<DraftNotesEditor value={incoming} onChange={onChange} />);

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText('first draft')).toBeTruthy();
    expect(screen.queryByText('new teammate edit')).toBeNull();
    act(() => void window.dispatchEvent(new Event('pagehide')));

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(plainTextFromDraftRaw(onChange.mock.lastCall![0] as string)).toBe('first draft');
    await screen.findByText('new teammate edit');
    unmount();
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('saves a pending edit through the editable host when the editor turns read-only', async () => {
    const saves: string[] = [];
    // Each render's handler drops writes while that render was locked, as the notes panel does.
    const hostFor = (locked: boolean) => (raw: string) => {
      if (!locked) saves.push(raw);
    };
    const { rerender, remote } = await renderWithUndo(hostFor(false));
    fireEvent.click(undoButton());
    expect(saves).toHaveLength(0);
    rerender(<DraftNotesEditor value={remote} onChange={hostFor(true)} readOnly />);
    expect(saves).toHaveLength(1);
    expect(plainTextFromDraftRaw(saves[0]!)).toBe('first draft');
  });
});

describe('DraftNotesEditor mentions', () => {
  it('offers no made-up @mention directory', () => {
    expect(coreDraftPlugins.map((plugin) => plugin.id)).not.toContain('mention');
  });
});
