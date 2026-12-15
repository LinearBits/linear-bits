/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { IMAGE_NODE, IdeaImageCardBody } from './IdeaImageCardBody';
import type { IdeaNote } from './ideaBoardDocument';
import {
  downloadBoardFile,
  fittedImageCardSize,
  pickBoardImageFile,
  prepareBoardImage,
} from './ideaBoardImage';
import type { IdeaNodeBodyProps, IdeaNodeEnv } from './ideaNodeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

vi.mock('./ideaBoardImage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./ideaBoardImage')>()),
  pickBoardImageFile: vi.fn(),
  prepareBoardImage: vi.fn(),
  downloadBoardFile: vi.fn(),
}));

const PNG = 'data:image/webp;base64,UklGRg==';
let noteSeq = 0;

function makeNote(overrides: Partial<IdeaNote> = {}): IdeaNote {
  noteSeq += 1;
  return {
    id: `image-${noteSeq}`,
    title: 'Architecture',
    body: '',
    blocksJson: '',
    rich: '',
    color: 'sun',
    kind: 'image',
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
    width: 300,
    height: 220,
    sectionId: null,
    author: 'me',
    createdAt: 0,
    ...overrides,
  };
}

function makeBoard(overrides: Record<string, unknown> = {}) {
  return {
    canEdit: true,
    notes: [],
    links: [],
    checkpoint: vi.fn(),
    setNoteMeta: vi.fn(),
    setNoteMedia: vi.fn(() => true),
    updateNote: vi.fn(),
    ...overrides,
  } as unknown as IdeaBoardApi;
}

function makeEnv(board: IdeaBoardApi) {
  return {
    board: () => board,
    selfName: () => 'me',
    peers: () => [],
    select: vi.fn(),
    openEditor: vi.fn(),
    inspect: vi.fn(),
    addLinked: vi.fn(() => 'new-card'),
    addLinkedMany: vi.fn(() => []),
    sendToToolkit: vi.fn(),
    openTool: vi.fn(),
    notify: vi.fn(),
    reveal: vi.fn(),
  } as unknown as IdeaNodeEnv;
}

function setup(
  options: {
    note?: Partial<IdeaNote>;
    board?: Record<string, unknown>;
    editing?: boolean;
    selected?: boolean;
  } = {},
) {
  const note = makeNote(options.note);
  const board = makeBoard(options.board);
  const env = makeEnv(board);
  const setEditing = vi.fn();
  const props: IdeaNodeBodyProps = {
    note,
    board,
    env,
    editing: options.editing ?? false,
    setEditing,
    selected: options.selected ?? true,
    far: false,
  };
  const view = render(<IdeaImageCardBody {...props} />);
  return { note, board, env, setEditing, props, view };
}

const file = () => new File(['x'], 'whiteboard-photo.png', { type: 'image/png' });

beforeEach(() => {
  vi.mocked(prepareBoardImage).mockResolvedValue({
    dataUrl: PNG,
    width: 1600,
    height: 900,
    resized: true,
  });
  vi.mocked(pickBoardImageFile).mockResolvedValue(file());
});

afterEach(() => cleanup());

describe('Image card body', () => {
  it('uploads a downscaled picture into media, never into body', async () => {
    const { board, env, note } = setup();
    expect(screen.getByText('Drop, paste or upload an image')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Upload/ }));
    await waitFor(() => expect(board.setNoteMedia).toHaveBeenCalledWith(note.id, PNG));
    expect(prepareBoardImage).toHaveBeenCalled();
    expect(board.checkpoint).toHaveBeenCalled();
    expect(board.setNoteMeta).toHaveBeenCalledWith(note.id, { w: 1600, h: 900 });
    expect(env.notify).toHaveBeenCalledWith('Image added — resized to 1600×900');
    expect(board.updateNote).not.toHaveBeenCalledWith(
      note.id,
      expect.objectContaining({ body: expect.anything() }),
    );
  });

  it('renders the picture with fit, caption and alt text', () => {
    const { view } = setup({
      note: {
        media: PNG,
        meta: { fit: 'cover', caption: 'Request path', alt: 'Boxes and arrows' },
      },
    });
    const img = screen.getByRole('img', { name: 'Boxes and arrows' });
    expect(img.getAttribute('src')).toBe(PNG);
    expect(img.getAttribute('draggable')).toBe('false');
    expect(view.container.querySelector('.idea-image')?.getAttribute('data-fit')).toBe('cover');
    expect(screen.getByText('Request path')).toBeTruthy();
    expect(view.container.querySelector('.nodrag')).toBeNull();
  });

  it('takes a file dropped onto the card instead of letting the board make a new card', async () => {
    const note = makeNote({ media: PNG });
    const board = makeBoard();
    const outer = vi.fn();
    const view = render(
      <div onDrop={outer}>
        <IdeaImageCardBody
          note={note}
          board={board}
          env={makeEnv(board)}
          editing={false}
          setEditing={vi.fn()}
          selected
          far={false}
        />
      </div>,
    );
    const root = view.container.querySelector('.idea-image')!;
    fireEvent.dragOver(root, { dataTransfer: { types: ['Files'], files: [], getData: () => '' } });
    expect(screen.getByText('Drop to replace')).toBeTruthy();
    fireEvent.drop(root, {
      dataTransfer: { types: ['Files'], files: [file()], getData: () => '' },
    });
    await waitFor(() => expect(board.setNoteMedia).toHaveBeenCalledWith(note.id, PNG));
    expect(outer).not.toHaveBeenCalled();
  });

  it('accepts a pasted image while editing', async () => {
    const { board, note } = setup({ editing: true });
    const event = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', {
      value: { files: [file()], getData: () => '' },
    });
    act(() => {
      window.dispatchEvent(event);
    });
    await waitFor(() => expect(board.setNoteMedia).toHaveBeenCalledWith(note.id, PNG));
    expect(event.defaultPrevented).toBe(true);
  });

  it('a selected empty card takes a pasted picture, but not one pasted into a field elsewhere', async () => {
    const { board, note } = setup({ selected: true });
    const field = document.createElement('input');
    document.body.append(field);
    const intoField = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(intoField, 'clipboardData', {
      value: { files: [file()], getData: () => '' },
    });
    act(() => {
      field.dispatchEvent(intoField);
    });
    expect(intoField.defaultPrevented).toBe(false);
    expect(board.setNoteMedia).not.toHaveBeenCalled();
    field.remove();

    const onBoard = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(onBoard, 'clipboardData', {
      value: { files: [file()], getData: () => '' },
    });
    act(() => {
      window.dispatchEvent(onBoard);
    });
    await waitFor(() => expect(board.setNoteMedia).toHaveBeenCalledWith(note.id, PNG));
  });

  it('edits link, caption, alt and fit inline, and Esc closes the editor', () => {
    const { board, note, setEditing } = setup({ editing: true, note: { media: PNG } });
    const editor = screen.getByRole('form', { name: 'Image details' });
    expect(editor.classList.contains('nodrag')).toBe(true);

    fireEvent.change(screen.getByLabelText('Link'), {
      target: { value: 'https://example.com/diagram.png' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Set' }));
    expect(board.setNoteMedia).toHaveBeenCalledWith(note.id, 'https://example.com/diagram.png');
    expect(board.setNoteMeta).toHaveBeenCalledWith(note.id, { w: null, h: null });

    fireEvent.change(screen.getByLabelText('Caption'), { target: { value: 'Read path' } });
    expect(board.setNoteMeta).toHaveBeenCalledWith(note.id, { caption: 'Read path' });
    fireEvent.change(screen.getByLabelText('Alt text'), { target: { value: 'Three boxes' } });
    expect(board.setNoteMeta).toHaveBeenCalledWith(note.id, { alt: 'Three boxes' });
    fireEvent.change(screen.getByLabelText('Alt text'), { target: { value: '  ' } });
    expect(board.setNoteMeta).toHaveBeenCalledWith(note.id, { alt: null });

    fireEvent.click(screen.getByRole('button', { name: 'Fill' }));
    expect(board.setNoteMeta).toHaveBeenCalledWith(note.id, { fit: 'cover' });

    fireEvent.keyDown(screen.getByLabelText('Caption'), { key: 'Escape' });
    expect(setEditing).toHaveBeenCalledWith(false);
  });

  it('rejects links that are not images', () => {
    const { board } = setup({ editing: true });
    fireEvent.change(screen.getByLabelText('Link'), { target: { value: 'javascript:alert(1)' } });
    fireEvent.click(screen.getByRole('button', { name: 'Set' }));
    expect(board.setNoteMedia).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toMatch(/https:\/\//);
  });

  it('takes only https image links, from the field and from a paste', () => {
    const { board } = setup({ editing: true });
    expect(
      (screen.getByRole('form', { name: 'Image details' }) as HTMLFormElement).noValidate,
    ).toBe(true);
    fireEvent.change(screen.getByLabelText('Link'), {
      target: { value: 'http://example.com/plain.png' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Set' }));
    expect(board.setNoteMedia).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toMatch(/https:\/\//);

    const paste = (text: string) => {
      const event = new Event('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clipboardData', {
        value: { files: [], getData: () => text },
      });
      act(() => {
        window.dispatchEvent(event);
      });
      return event;
    };
    expect(paste('http://example.com/plain.png').defaultPrevented).toBe(false);
    expect(board.setNoteMedia).not.toHaveBeenCalled();
    expect(paste('https://example.com/safe.png').defaultPrevented).toBe(true);
    expect(board.setNoteMedia).toHaveBeenCalledWith(
      expect.any(String),
      'https://example.com/safe.png',
    );
  });

  it('removes the picture from the editor', () => {
    const { board, note } = setup({ editing: true, note: { media: PNG } });
    fireEvent.click(screen.getByRole('button', { name: 'Remove image' }));
    expect(board.setNoteMedia).toHaveBeenCalledWith(note.id, '');
  });

  it('never writes the opening link back after Remove when the editor closes', () => {
    const link = 'https://example.com/cat.png';
    const { board, note, props, view } = setup({ editing: true, note: { media: link } });
    fireEvent.click(screen.getByRole('button', { name: 'Remove image' }));
    // The board now holds no picture; the form still shows the link it opened with.
    view.rerender(<IdeaImageCardBody {...props} note={{ ...note, media: '' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(board.setNoteMedia).toHaveBeenCalledTimes(1);
    expect(board.setNoteMedia).toHaveBeenLastCalledWith(note.id, '');
  });

  it('takes in a teammate’s caption while the details are open, so typing builds on it', () => {
    const { board, note, props, view } = setup({
      editing: true,
      note: { media: PNG, meta: { caption: 'Read path' } },
    });
    const caption = screen.getByLabelText('Caption') as HTMLInputElement;
    view.rerender(
      <IdeaImageCardBody {...props} note={{ ...note, meta: { caption: 'Read path, cached' } }} />,
    );
    expect(caption.value).toBe('Read path, cached');
    fireEvent.change(caption, { target: { value: 'Read path, cached!' } });
    expect(board.setNoteMeta).toHaveBeenLastCalledWith(note.id, { caption: 'Read path, cached!' });
  });

  it('opens a full-size lightbox that Esc closes', () => {
    setup({ note: { media: PNG, meta: { caption: 'Big picture' } } });
    fireEvent.click(screen.getByRole('button', { name: 'View Architecture full size' }));
    const dialog = screen.getByRole('dialog', { name: 'Image: Architecture' });
    expect(dialog.parentElement).toBe(document.body);
    expect(dialog.textContent).toContain('Big picture');
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows a recoverable state when the picture fails to load', () => {
    setup({ note: { media: 'https://example.com/missing.png' } });
    fireEvent.error(screen.getByRole('img'));
    expect(screen.getByText('The image could not load.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Replace/ })).toBeTruthy();
  });

  it('retries a broken link once it is fixed anywhere in the string', () => {
    const broken =
      'https://example.com/assets/collections/2026/diagrem/v1/architecture/read-path-final-version.png';
    const { props, view } = setup({ note: { media: broken } });
    const img = screen.getByRole('img');
    expect(img.getAttribute('referrerpolicy')).toBe('no-referrer');
    fireEvent.error(img);
    expect(screen.getByText('The image could not load.')).toBeTruthy();
    // Same length, same ends: only the middle changed.
    const fixed = broken.replace('diagrem', 'diagram');
    view.rerender(<IdeaImageCardBody {...props} note={{ ...props.note, media: fixed }} />);
    expect(screen.queryByText('The image could not load.')).toBeNull();
    expect(screen.getByRole('img').getAttribute('src')).toBe(fixed);
  });

  it('closes the lightbox when the picture is removed or the card unmounts', () => {
    const { props, view } = setup({ note: { media: PNG } });
    fireEvent.click(screen.getByRole('button', { name: 'View Architecture full size' }));
    const dialog = screen.getByRole('dialog', { name: 'Image: Architecture' });
    expect(dialog.querySelector('img')?.getAttribute('referrerpolicy')).toBe('no-referrer');
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    act(() => {
      window.dispatchEvent(tab);
    });
    expect(tab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close image' }));

    view.rerender(<IdeaImageCardBody {...props} note={{ ...props.note, media: '' }} />);
    view.rerender(<IdeaImageCardBody {...props} />);
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'View Architecture full size' }));
    view.unmount();
    const again = render(<IdeaImageCardBody {...props} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    again.unmount();
  });

  it('read-only cards show the picture without edit controls', () => {
    const { setEditing } = setup({ editing: true, board: { canEdit: false } });
    expect(screen.getByText('No image yet.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Upload/ })).toBeNull();
    expect(screen.queryByRole('form')).toBeNull();
    expect(setEditing).toHaveBeenCalledWith(false);
  });
});

describe('Image node module', () => {
  function actionProps(
    overrides: { note?: Partial<IdeaNote>; board?: Record<string, unknown> } = {},
  ) {
    const note = makeNote(overrides.note);
    const board = makeBoard(overrides.board);
    const env = makeEnv(board);
    const setEditing = vi.fn();
    const props: IdeaNodeBodyProps = {
      note,
      board,
      env,
      editing: false,
      setEditing,
      selected: true,
      far: false,
    };
    const actions = IMAGE_NODE.actions!(props);
    return {
      note,
      board,
      env,
      setEditing,
      actions,
      byId: (id: string) => actions.find((action) => action.id === id)!,
    };
  }

  it('has at most three primary actions and inline editing', () => {
    const { actions } = actionProps({ note: { media: PNG } });
    expect(IMAGE_NODE.edit).toBe('inline');
    expect(actions.filter((action) => action.primary).map((action) => action.id)).toEqual([
      'upload',
      'view',
      'annotate',
    ]);
  });

  it('toggles fit, removes, downloads and copies links', () => {
    const { byId, board, note } = actionProps({ note: { media: PNG, meta: { fit: 'cover' } } });
    byId('fit').run();
    expect(board.setNoteMeta).toHaveBeenCalledWith(note.id, { fit: 'contain' });
    byId('remove').run();
    expect(board.setNoteMedia).toHaveBeenCalledWith(note.id, '');
    byId('download').run();
    expect(downloadBoardFile).toHaveBeenCalledWith(PNG, 'architecture.webp');
    expect(byId('copy-image-link').disabled).toBe(true);
  });

  it('fits the card to the picture aspect', () => {
    const { byId, board, note } = actionProps({ note: { media: PNG, meta: { w: 1600, h: 800 } } });
    byId('fit-card').run();
    expect(board.updateNote).toHaveBeenCalledWith(note.id, { width: 300, height: 182 });
  });

  it('annotates in a linked sketch that draws over the picture', () => {
    const { byId, env, note } = actionProps({ note: { media: PNG, meta: { w: 1000, h: 500 } } });
    byId('annotate').run();
    expect(env.addLinked).toHaveBeenCalledWith(
      note.id,
      expect.objectContaining({
        kind: 'whiteboard',
        title: 'Notes on Architecture',
        meta: { under: note.id, underAspect: 0.5, grid: false },
      }),
      { side: 'right', label: 'annotates' },
    );
  });

  it('disables edits on a read-only board', () => {
    const { byId } = actionProps({
      board: { canEdit: false },
      note: { media: PNG, meta: { w: 10, h: 10 } },
    });
    for (const id of ['upload', 'annotate', 'image-details', 'fit', 'fit-card', 'remove']) {
      expect(byId(id).disabled).toBe(true);
    }
    expect(byId('view').disabled).toBe(false);
    expect(byId('download').disabled).toBe(false);
  });

  it('shows the pixel size as a badge', () => {
    const Badge = IMAGE_NODE.Badge!;
    const board = makeBoard();
    render(
      <Badge
        note={makeNote({ media: PNG, meta: { w: 1280, h: 720 } })}
        board={board}
        env={makeEnv(board)}
        editing={false}
        setEditing={vi.fn()}
        selected={false}
        far={false}
      />,
    );
    expect(screen.getByText('1280×720')).toBeTruthy();
  });

  it('sizes a fitted card within limits', () => {
    expect(
      fittedImageCardSize({ width: 300, height: 200 }, { width: 1000, height: 500 }, 32),
    ).toEqual({
      width: 300,
      height: 182,
    });
    expect(
      fittedImageCardSize({ width: 300, height: 200 }, { width: 500, height: 1500 }, 32),
    ).toEqual({
      width: 203,
      height: 640,
    });
    expect(
      fittedImageCardSize({ width: 300, height: 200 }, { width: 500, height: 5000 }, 32).width,
    ).toBe(160);
  });
});

describe('Image card settings', () => {
  it('keeps "Copy image link" out of the Studio ids hidden from candidates', async () => {
    const { STUDIO_ACTION_IDS } = await import('./ideaBoardViewer');
    const { props } = setup({ note: { media: 'https://example.com/a.png' } });
    const copy = IMAGE_NODE.actions!(props).find((entry) => entry.label === 'Copy image link');
    expect(copy?.id).toBe('copy-image-link');
    expect(STUDIO_ACTION_IDS.has(copy!.id)).toBe(false);
  });

  it('writes fit, caption and alt text as undo steps; viewers get disabled fields', () => {
    const Settings = IMAGE_NODE.Settings!;
    const { props, board } = setup({ note: { media: PNG } });
    cleanup();
    render(<Settings {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Fill' }));
    expect(board.setNoteMeta).toHaveBeenCalledWith(props.note.id, { fit: 'cover' });
    const caption = screen.getByRole('textbox', { name: 'Caption' });
    fireEvent.change(caption, { target: { value: '  Final diagram ' } });
    fireEvent.blur(caption);
    expect(board.setNoteMeta).toHaveBeenCalledWith(props.note.id, { caption: 'Final diagram' });
    const alt = screen.getByRole('textbox', { name: 'Alt text' });
    fireEvent.change(alt, { target: { value: 'A tree' } });
    fireEvent.keyDown(alt, { key: 'Enter' });
    expect(board.setNoteMeta).toHaveBeenCalledWith(props.note.id, { alt: 'A tree' });
    expect(board.checkpoint).toHaveBeenCalledTimes(3);
    cleanup();

    render(<Settings {...props} board={makeBoard({ canEdit: false })} />);
    for (const control of [...screen.getAllByRole('button'), ...screen.getAllByRole('textbox')])
      expect(control).toHaveProperty('disabled', true);
  });
});

describe('Image card peer meta and measured sizes', () => {
  it('clamps an oversized caption and alt text to their write limits', () => {
    const { view } = setup({
      note: { media: PNG, meta: { caption: 'c'.repeat(5000), alt: 'a'.repeat(5000) } },
    });
    expect(view.container.querySelector('.idea-image__caption')?.textContent).toHaveLength(140);
    expect(screen.getByRole('img').getAttribute('alt')).toHaveLength(300);
  });

  it('forgets the measured size (and its media string) when the card unmounts', () => {
    const { props, board, env, view } = setup({ note: { media: PNG } });
    const img = screen.getByRole('img');
    Object.defineProperty(img, 'naturalWidth', { value: 800 });
    Object.defineProperty(img, 'naturalHeight', { value: 600 });
    fireEvent.load(img);
    const Badge = IMAGE_NODE.Badge!;
    render(
      <Badge
        note={props.note}
        board={board}
        env={env}
        editing={false}
        setEditing={vi.fn()}
        selected={false}
        far={false}
      />,
    );
    expect(screen.getByText('800×600')).toBeTruthy();
    view.unmount();
    expect(screen.queryByText('800×600')).toBeNull();
  });
});
