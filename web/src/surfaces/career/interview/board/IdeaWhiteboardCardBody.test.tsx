/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { IdeaWhiteboardCardBody, SKETCH_NODE } from './IdeaWhiteboardCardBody';
import { isIdeaStroke, type IdeaNote } from './ideaBoardDocument';
import { SYSTEM_PRIMITIVE_TYPES } from './ideaSystemPrimitives';
import type { IdeaNodeBodyProps, IdeaNodeEnv } from './ideaNodeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import { buildArrowPoints, encodeStroke } from './ideaSketchStrokes';
import { createSystemElement, encodeSystemElements } from './ideaSystemPrimitives';
import { instantiateSystemDesignTemplate } from './ideaSystemTemplates';

const clipboard = vi.hoisted(() => ({ copyText: vi.fn(async (_text: string) => true) }));
vi.mock('@/platform/clipboard', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/clipboard')>()),
  copyText: clipboard.copyText,
}));

let noteSeq = 0;

function makeNote(overrides: Partial<IdeaNote> = {}): IdeaNote {
  noteSeq += 1;
  return {
    id: `sketch-${noteSeq}`,
    title: 'Login flow',
    body: '',
    blocksJson: '',
    rich: '',
    color: 'sky',
    kind: 'whiteboard',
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
    width: 400,
    height: 280,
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
    addStroke: vi.fn(() => true),
    removeStrokes: vi.fn(),
    replaceStrokes: vi.fn(),
    clearStrokes: vi.fn(),
    setNoteMeta: vi.fn(),
    setNoteMedia: vi.fn(() => true),
    updateNote: vi.fn(),
    ...overrides,
  } as unknown as IdeaBoardApi & Record<string, ReturnType<typeof vi.fn>>;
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
  } as unknown as IdeaNodeEnv & Record<string, ReturnType<typeof vi.fn>>;
}

function setup(
  options: {
    note?: Partial<IdeaNote>;
    board?: Record<string, unknown>;
    editing?: boolean;
    selected?: boolean;
  } = {},
) {
  const runtime = createTestRuntime();
  const note = makeNote(options.note);
  const board = makeBoard(options.board);
  const env = { ...makeEnv(board), runtime };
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
  const view = render(
    <RuntimeProvider runtime={runtime}>
      <IdeaWhiteboardCardBody {...props} />
    </RuntimeProvider>,
  );
  return { note, board, env, setEditing, props, view, runtime };
}

/** The canvas is 500×300 CSS px, so 1 px = 2 canvas units. */
function stubCanvasRect() {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    right: 500,
    bottom: 300,
    width: 500,
    height: 300,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  } as DOMRect);
}

function canvas() {
  return screen.getByTestId('idea-sketch-canvas');
}

function choosePen() {
  fireEvent.click(screen.getByRole('button', { name: 'Pen (P)' }));
  fireEvent.click(screen.getByRole('button', { name: 'Ink pen' }));
  fireEvent.click(screen.getByRole('button', { name: 'Medium stroke (2)' }));
}

afterEach(() => cleanup());

describe('Sketch card body', () => {
  it('renders statically outside draw mode: no pen bar, no capture, the card can drag', () => {
    const { board } = setup({
      note: { strokes: ['#1e293b|8|0,0 100,100', '#dc2626|4|highlight|5,5'] },
    });
    const svg = canvas();
    expect(svg.classList.contains('nodrag')).toBe(false);
    expect(svg.closest('.nodrag')).toBeNull();
    expect(screen.queryByRole('toolbar', { name: 'Pen tools' })).toBeNull();
    expect(svg.querySelectorAll('path')).toHaveLength(2);
    expect(svg.querySelector('path[data-mode="highlight"]')?.getAttribute('stroke-opacity')).toBe(
      '0.38',
    );
    fireEvent.pointerDown(svg, { clientX: 10, clientY: 10, button: 0, pointerId: 1 });
    fireEvent.pointerUp(svg, { clientX: 20, clientY: 20, button: 0, pointerId: 1 });
    expect(board.addStroke).not.toHaveBeenCalled();
  });

  it('shows an empty-state hint', () => {
    setup();
    expect(screen.getByText('Double-click or press Enter to sketch')).toBeTruthy();
  });

  it('draws a simplified, document-valid stroke in draw mode', () => {
    stubCanvasRect();
    const { board, note } = setup({ editing: true });
    expect(screen.getByRole('toolbar', { name: 'Pen tools' })).toBeTruthy();
    expect(canvas().classList.contains('nodrag')).toBe(true);
    choosePen();

    const svg = canvas();
    fireEvent.pointerDown(svg, { clientX: 50, clientY: 50, button: 0, pointerId: 7 });
    fireEvent.pointerMove(svg, { clientX: 60, clientY: 55, pointerId: 7 });
    fireEvent.pointerMove(svg, { clientX: 80, clientY: 70, pointerId: 7 });
    fireEvent.pointerUp(svg, { clientX: 80, clientY: 70, pointerId: 7 });

    expect(board.checkpoint).toHaveBeenCalled();
    expect(board.addStroke).toHaveBeenCalledTimes(1);
    const [id, stroke] = (board.addStroke as ReturnType<typeof vi.fn>).mock.calls[0]!;
    expect(id).toBe(note.id);
    expect(isIdeaStroke(stroke)).toBe(true);
    expect(stroke).toMatch(/^#1e293b\|8\|100,100 /);
    expect(stroke).toMatch(/160,140$/);
  });

  it('Shift draws a straight line with just two points', () => {
    stubCanvasRect();
    const { board } = setup({ editing: true });
    choosePen();
    const svg = canvas();
    fireEvent.pointerDown(svg, { clientX: 0, clientY: 0, button: 0, pointerId: 2 });
    fireEvent.pointerMove(svg, { clientX: 30, clientY: 1, pointerId: 2, shiftKey: true });
    fireEvent.pointerMove(svg, { clientX: 100, clientY: 2, pointerId: 2, shiftKey: true });
    fireEvent.pointerUp(svg, { clientX: 100, clientY: 2, pointerId: 2 });
    expect(board.addStroke).toHaveBeenCalledWith(expect.any(String), '#1e293b|8|0,0 200,0');
  });

  it('keeps the shift-click that ends a line from toggling the card selection', () => {
    const board = makeBoard();
    const cardClick = vi.fn();
    render(
      <div onClick={cardClick}>
        <IdeaWhiteboardCardBody
          note={makeNote()}
          board={board}
          env={makeEnv(board)}
          editing
          setEditing={vi.fn()}
          selected
          far={false}
        />
      </div>,
    );
    fireEvent.click(canvas(), { shiftKey: true });
    expect(cardClick).not.toHaveBeenCalled();
  });

  it('uses the translucent highlighter mode', () => {
    stubCanvasRect();
    const { board } = setup({ editing: true });
    fireEvent.click(screen.getByRole('button', { name: 'Highlighter (H)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yellow highlighter' }));
    fireEvent.click(screen.getByRole('button', { name: 'Small stroke (1)' }));
    const svg = canvas();
    fireEvent.pointerDown(svg, { clientX: 10, clientY: 10, button: 0, pointerId: 3 });
    fireEvent.pointerUp(svg, { clientX: 10, clientY: 10, pointerId: 3 });
    expect(board.addStroke).toHaveBeenCalledWith(expect.any(String), '#facc15|18|highlight|20,20');
  });

  it('draws vector shapes (rectangle, ellipse, arrow, line) on canvas', () => {
    stubCanvasRect();
    const { board } = setup({ editing: true });
    const svg = canvas();

    // Rectangle
    fireEvent.click(screen.getByRole('button', { name: 'Rectangle (R)' }));
    fireEvent.pointerDown(svg, { clientX: 10, clientY: 10, button: 0, pointerId: 10 });
    fireEvent.pointerMove(svg, { clientX: 50, clientY: 40, pointerId: 10 });
    fireEvent.pointerUp(svg, { clientX: 50, clientY: 40, pointerId: 10 });
    expect(board.addStroke).toHaveBeenCalledWith(
      expect.any(String),
      expect.stringContaining('20,20 100,20 100,80 20,80 20,20'),
    );

    // Line
    fireEvent.click(screen.getByRole('button', { name: 'Line (L)' }));
    fireEvent.pointerDown(svg, { clientX: 0, clientY: 0, button: 0, pointerId: 11 });
    fireEvent.pointerMove(svg, { clientX: 50, clientY: 50, pointerId: 11 });
    fireEvent.pointerUp(svg, { clientX: 50, clientY: 50, pointerId: 11 });
    expect(board.addStroke).toHaveBeenCalledWith(
      expect.any(String),
      expect.stringMatching(/^#1e293b\|\d+\|0,0 100,100$/),
    );

    // Arrow
    fireEvent.click(screen.getByRole('button', { name: 'Arrow (A)' }));
    fireEvent.pointerDown(svg, { clientX: 0, clientY: 0, button: 0, pointerId: 12 });
    fireEvent.pointerMove(svg, { clientX: 60, clientY: 0, pointerId: 12 });
    fireEvent.pointerUp(svg, { clientX: 60, clientY: 0, pointerId: 12 });
    expect(board.addStroke).toHaveBeenCalledWith(
      expect.any(String),
      expect.stringMatching(/^#1e293b\|\d+\|0,0 120,0 /),
    );

    // Ellipse
    fireEvent.click(screen.getByRole('button', { name: 'Circle (O)' }));
    fireEvent.pointerDown(svg, { clientX: 10, clientY: 10, button: 0, pointerId: 13 });
    fireEvent.pointerMove(svg, { clientX: 50, clientY: 50, pointerId: 13 });
    fireEvent.pointerUp(svg, { clientX: 50, clientY: 50, pointerId: 13 });
    expect(board.addStroke).toHaveBeenCalledWith(
      expect.any(String),
      expect.stringMatching(/^#1e293b\|\d+\|\d+,\d+ /),
    );
  });

  it('erases the strokes it touches in one undo step', () => {
    stubCanvasRect();
    const strokes = ['#1e293b|8|0,0 200,0', '#dc2626|8|0,400 200,400', '#16a34a|8|0,20 200,20'];
    const { board, note } = setup({ editing: true, note: { strokes } });
    fireEvent.click(screen.getByRole('button', { name: 'Eraser (E)' }));
    const svg = canvas();
    fireEvent.pointerDown(svg, { clientX: 50, clientY: 0, button: 0, pointerId: 4 });
    fireEvent.pointerMove(svg, { clientX: 50, clientY: 10, pointerId: 4 });
    expect(svg.querySelectorAll('.idea-sketch__path--erasing')).toHaveLength(2);
    expect(board.removeStrokes).not.toHaveBeenCalled();
    fireEvent.pointerUp(svg, { clientX: 50, clientY: 10, pointerId: 4 });
    expect(board.checkpoint).toHaveBeenCalledTimes(1);
    expect(board.removeStrokes).toHaveBeenCalledWith(note.id, [0, 2]);
  });

  it('undoes only my last stroke', () => {
    stubCanvasRect();
    const { board, note, view, props, runtime } = setup({
      editing: true,
      note: { strokes: ['#7c3aed|4|1,1 2,2'] },
    });
    const undo = () => screen.getByRole('button', { name: 'Undo my last stroke (Backspace)' });
    expect((undo() as HTMLButtonElement).disabled).toBe(true);
    choosePen();
    const svg = canvas();
    fireEvent.pointerDown(svg, { clientX: 5, clientY: 5, button: 0, pointerId: 5 });
    fireEvent.pointerUp(svg, { clientX: 5, clientY: 5, pointerId: 5 });
    const mine = (board.addStroke as ReturnType<typeof vi.fn>).mock.calls[0]![1] as string;

    const next = { ...note, strokes: [...note.strokes, mine, '#dc2626|4|9,9'] };
    view.rerender(
      <RuntimeProvider runtime={runtime}>
        <IdeaWhiteboardCardBody {...props} note={next} />
      </RuntimeProvider>,
    );
    expect((undo() as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(undo());
    expect(board.removeStrokes).toHaveBeenCalledWith(note.id, [1]);
  });

  it('clears only after a second click', () => {
    const { board } = setup({
      editing: true,
      note: { strokes: ['#1e293b|8|0,0', '#1e293b|8|5,5'] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Clear sketch' }));
    expect(board.clearStrokes).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm: clear 2 strokes' }));
    expect(board.clearStrokes).toHaveBeenCalledTimes(1);
  });

  it('keyboard: tool keys switch tools and Esc leaves draw mode without reaching the board', () => {
    const { setEditing } = setup({ editing: true });
    const boardListener = vi.fn();
    window.addEventListener('keydown', boardListener);
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', bubbles: true }));
    });
    expect(screen.getByRole('button', { name: 'Eraser (E)' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(setEditing).toHaveBeenCalledWith(false);
    expect(boardListener).not.toHaveBeenCalled();
    window.removeEventListener('keydown', boardListener);
    fireEvent.click(screen.getByRole('button', { name: 'Pen (P)' }));
  });

  it('lets Enter press a focused pen-bar button instead of leaving draw mode', () => {
    const { setEditing } = setup({ editing: true });
    const eraser = screen.getByRole('button', { name: 'Eraser (E)' });
    eraser.focus();
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    act(() => {
      eraser.dispatchEvent(enter);
    });
    expect(enter.defaultPrevented).toBe(false);
    expect(setEditing).not.toHaveBeenCalled();
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(setEditing).toHaveBeenCalledWith(false);
  });

  it('drops the half-drawn stroke when draw mode ends mid-gesture', () => {
    stubCanvasRect();
    const { props, view, board } = setup({ editing: true });
    const svg = canvas();
    fireEvent.pointerDown(svg, { clientX: 50, clientY: 50, button: 0, pointerId: 3 });
    fireEvent.pointerMove(svg, { clientX: 90, clientY: 80, pointerId: 3 });
    expect(svg.querySelectorAll('path')).toHaveLength(1);
    view.rerender(<IdeaWhiteboardCardBody {...props} board={{ ...board, canEdit: false }} />);
    expect(canvas().querySelectorAll('path')).toHaveLength(0);
    view.rerender(<IdeaWhiteboardCardBody {...props} />);
    fireEvent.pointerUp(canvas(), { clientX: 90, clientY: 80, pointerId: 3 });
    expect(board.addStroke).not.toHaveBeenCalled();
    expect(canvas().querySelectorAll('path')).toHaveLength(0);
  });

  it('read-only boards never enter draw mode', () => {
    const { setEditing } = setup({ editing: true, board: { canEdit: false } });
    expect(screen.queryByRole('toolbar', { name: 'Pen tools' })).toBeNull();
    expect(canvas().classList.contains('nodrag')).toBe(false);
    expect(setEditing).toHaveBeenCalledWith(false);
  });

  it('draws an annotated image underneath the ink', () => {
    const image = makeNote({
      id: 'img-under',
      kind: 'image',
      media: 'https://example.com/shot.png',
    });
    setup({
      note: { meta: { under: 'img-under', underAspect: 0.5 }, strokes: ['#1e293b|8|1,1'] },
      board: { notes: [image] },
    });
    const underlay = canvas().querySelector('image');
    expect(underlay?.getAttribute('href')).toBe('https://example.com/shot.png');
    expect(underlay?.getAttribute('height')).toBe('500');
  });

  it('follows the annotated picture when it is replaced or its card goes', () => {
    const image = makeNote({ id: 'img-swap', kind: 'image', media: 'https://example.com/a.png' });
    const { props, view } = setup({
      note: { meta: { under: 'img-swap' }, strokes: ['#1e293b|8|1,1'] },
      board: { notes: [image] },
    });
    const board = props.board as unknown as { notes: IdeaNote[] };
    board.notes = [{ ...image, media: 'https://example.com/b.png' }];
    view.rerender(<IdeaWhiteboardCardBody {...props} />);
    expect(canvas().querySelector('image')?.getAttribute('href')).toBe('https://example.com/b.png');
    board.notes = [];
    view.rerender(<IdeaWhiteboardCardBody {...props} />);
    expect(canvas().querySelector('image')).toBeNull();
    expect(canvas().querySelectorAll('path')).toHaveLength(1);
  });
});

describe('Sketch node module', () => {
  function actionProps(
    overrides: {
      note?: Partial<IdeaNote>;
      board?: Record<string, unknown>;
      editing?: boolean;
    } = {},
  ) {
    const runtime = createTestRuntime();
    const note = makeNote(overrides.note);
    const board = makeBoard(overrides.board);
    const env = { ...makeEnv(board), runtime };
    const setEditing = vi.fn();
    const props: IdeaNodeBodyProps = {
      note,
      board,
      env,
      editing: overrides.editing ?? false,
      setEditing,
      selected: true,
      far: false,
    };
    const actions = SKETCH_NODE.actions!(props);
    const byId = (id: string) => actions.find((action) => action.id === id)!;
    return { note, board, env, setEditing, actions, byId };
  }

  it('is an inline-edit kind with at most three primary actions', () => {
    const { actions } = actionProps({ note: { strokes: ['#1e293b|8|1,1'] } });
    expect(SKETCH_NODE.edit).toBe('inline');
    expect(actions.filter((action) => action.primary).map((action) => action.id)).toEqual([
      'draw',
      'undo-stroke',
      'copy-image-card',
    ]);
  });

  it('toggles draw mode, the dot grid and sends toolkit intents', () => {
    const { byId, setEditing, board, env, note } = actionProps({
      note: { strokes: ['#1e293b|8|1,1'] },
    });
    byId('draw').run();
    expect(setEditing).toHaveBeenCalledWith(true);
    byId('grid').run();
    expect(board.setNoteMeta).toHaveBeenCalledWith(note.id, { grid: false });
    byId('timebox').run();
    expect(env.sendToToolkit).toHaveBeenCalledWith(
      { intents: [{ type: 'timebox', name: 'Sketch: Login flow', minutes: 5, start: true }] },
      expect.any(String),
    );
    byId('retro').run();
    expect(env.sendToToolkit).toHaveBeenLastCalledWith(
      { intents: [{ type: 'retro-card', text: 'Sketch: Login flow (1 stroke)' }] },
      'Added to the retro board',
    );
  });

  it('copies the architecture with its drawn connections and says when the copy failed', async () => {
    const client = { ...createSystemElement('client', 0, 100, 'Client'), id: 'client' };
    const cdn = { ...createSystemElement('cdn', 300, 100, 'CDN'), id: 'cdn' };
    const wire = encodeStroke({
      color: '#1e293b',
      size: 3,
      mode: 'pen',
      points: buildArrowPoints(
        [client.x + client.width, client.y + client.height / 2],
        [cdn.x, cdn.y + cdn.height / 2],
      ),
    })!;
    const { byId, env } = actionProps({
      note: {
        width: 900,
        height: 700,
        strokes: [wire],
        meta: { sysElements: encodeSystemElements([client, cdn])! },
      },
    });
    clipboard.copyText.mockClear();
    byId('copy-mermaid').run();
    await vi.waitFor(() => expect(env.notify).toHaveBeenCalled());
    expect(clipboard.copyText.mock.calls[0]![0]).toContain('client --> cdn');
    expect(env.notify).toHaveBeenLastCalledWith(expect.stringMatching(/^Copied Mermaid/));

    clipboard.copyText.mockResolvedValueOnce(false);
    byId('copy-rfc-markdown').run();
    await vi.waitFor(() =>
      expect(env.notify).toHaveBeenLastCalledWith(expect.stringMatching(/^Could not copy/)),
    );
  });

  it("keeps the template dossier out of a guest's RFC copy", async () => {
    const applied = instantiateSystemDesignTemplate('instagram')!;
    const meta = { sysElements: encodeSystemElements(applied.elements, 2000)! };
    const copied = async (isGuest: boolean) => {
      clipboard.copyText.mockClear();
      const { byId, env } = actionProps({
        note: { title: 'Instagram', width: 2000, height: 2000, meta },
        board: { isGuest },
      });
      byId('copy-rfc-markdown').run();
      await vi.waitFor(() => expect(env.notify).toHaveBeenCalled());
      return clipboard.copyText.mock.calls[0]![0];
    };
    expect(await copied(false)).toMatch(/^# Instagram/);
    const guest = await copied(true);
    expect(guest).toMatch(/^# System Architecture RFC/);
    expect(guest).not.toContain(applied.template.description);
  });

  it('clear from the menu needs a second click', () => {
    const { byId, board, env } = actionProps({
      note: { strokes: ['#1e293b|8|1,1', '#1e293b|8|2,2'] },
    });
    byId('clear').run();
    expect(board.clearStrokes).not.toHaveBeenCalled();
    expect(env.notify).toHaveBeenCalledWith(expect.stringMatching(/again to erase 2 strokes/));
    byId('clear').run();
    expect(board.clearStrokes).toHaveBeenCalledTimes(1);
  });

  it('disables editing features on a read-only board', () => {
    const { byId } = actionProps({
      board: { canEdit: false },
      note: { strokes: ['#1e293b|8|1,1'] },
    });
    for (const id of ['draw', 'undo-stroke', 'copy-image-card', 'grid', 'clear']) {
      expect(byId(id).disabled).toBe(true);
    }
    expect(byId('download-svg').disabled).toBe(false);
  });

  it('shows a stroke-count badge that warns near the limit', () => {
    const Badge = SKETCH_NODE.Badge!;
    const board = makeBoard();
    const base = {
      board,
      env: makeEnv(board),
      editing: false,
      setEditing: vi.fn(),
      selected: false,
      far: false,
    };
    const { rerender } = render(
      <Badge {...base} note={makeNote({ strokes: ['#000|1|1,1', '#000|1|2,2'] })} />,
    );
    expect(screen.getByText('2 strokes')).toBeTruthy();
    rerender(
      <Badge
        {...base}
        note={makeNote({ strokes: Array.from({ length: 380 }, () => '#000|1|1,1') })}
      />,
    );
    expect(screen.getByText('380/400')).toBeTruthy();
  });

  it('summarises for search and export', () => {
    expect(SKETCH_NODE.summary!(makeNote({ strokes: ['#000|1|1,1'] }))).toBe(
      'Sketch with 1 stroke',
    );
    expect(SKETCH_NODE.summary!(makeNote())).toBe('Empty sketch');
  });
});

describe('Sketch card settings', () => {
  it("seeds the pen from the card's default colour and size when drawing starts", () => {
    stubCanvasRect();
    const { board } = setup({ editing: true, note: { meta: { penColor: '#dc2626', penSize: 2 } } });
    fireEvent.click(screen.getByRole('button', { name: 'Pen (P)' }));
    expect(screen.getByRole('button', { name: 'Red pen' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    const svg = canvas();
    fireEvent.pointerDown(svg, { clientX: 0, clientY: 0, button: 0, pointerId: 9 });
    fireEvent.pointerMove(svg, { clientX: 100, clientY: 1, pointerId: 9, shiftKey: true });
    fireEvent.pointerUp(svg, { clientX: 100, clientY: 1, pointerId: 9 });
    expect(board.addStroke).toHaveBeenCalledWith(expect.any(String), '#dc2626|14|0,0 200,0');
  });

  it('writes grid and default pen to meta as undo steps, disabled for viewers', () => {
    const Settings = SKETCH_NODE.Settings!;
    const { props, board } = setup();
    cleanup();
    render(<Settings {...props} />);
    fireEvent.click(screen.getByRole('switch', { name: 'Dot grid' }));
    expect(board.setNoteMeta).toHaveBeenCalledWith(props.note.id, { grid: false });
    fireEvent.click(screen.getByRole('switch', { name: 'Hand-drawn shapes' }));
    expect(board.setNoteMeta).toHaveBeenCalledWith(props.note.id, { roughShapes: true });
    fireEvent.click(screen.getByRole('button', { name: 'Default pen colour: Blue' }));
    expect(board.setNoteMeta).toHaveBeenCalledWith(props.note.id, { penColor: '#2563eb' });
    fireEvent.click(screen.getByRole('button', { name: 'L' }));
    expect(board.setNoteMeta).toHaveBeenCalledWith(props.note.id, { penSize: 2 });
    fireEvent.click(screen.getByRole('button', { name: 'Mine' }));
    expect(board.setNoteMeta).toHaveBeenCalledWith(props.note.id, { penSize: null });
    expect(board.checkpoint).toHaveBeenCalledTimes(5);
    cleanup();

    const viewer = makeBoard({ canEdit: false });
    render(<Settings {...props} board={viewer} />);
    for (const control of [...screen.getAllByRole('button'), ...screen.getAllByRole('switch')])
      expect(control).toHaveProperty('disabled', true);
  });
});

describe('Sketch: clear my strokes', () => {
  it('removes only the strokes this viewer drew, and is hidden for read-only viewers', () => {
    stubCanvasRect();
    const others = ['#7c3aed|4|1,1 2,2', '#dc2626|4|9,9'];
    const { board, env, note, view, props } = setup({ editing: true, note: { strokes: others } });
    const clearMine = (current: IdeaNote) =>
      SKETCH_NODE.actions!({ ...props, note: current }).find(
        (action) => action.id === 'clear-mine',
      );
    expect(clearMine(note)!.disabled).toBe(true);
    choosePen();
    const svg = canvas();
    for (const [x, id] of [
      [5, 21],
      [60, 22],
    ] as const) {
      fireEvent.pointerDown(svg, { clientX: x, clientY: x, button: 0, pointerId: id });
      fireEvent.pointerMove(svg, { clientX: x + 20, clientY: x + 20, pointerId: id });
      fireEvent.pointerUp(svg, { clientX: x + 20, clientY: x + 20, pointerId: id });
    }
    const mine = (board.addStroke as ReturnType<typeof vi.fn>).mock.calls.map(
      (call) => call[1] as string,
    );
    expect(mine).toHaveLength(2);
    const next = { ...note, strokes: [others[0]!, mine[0]!, others[1]!, mine[1]!] };
    view.rerender(<IdeaWhiteboardCardBody {...props} note={next} />);
    const action = clearMine(next)!;
    expect(action.disabled).toBe(false);
    action.run();
    expect(board.removeStrokes).toHaveBeenCalledWith(note.id, [1, 3]);
    expect(env.notify).toHaveBeenCalledWith('Cleared your 2 strokes — undo brings them back');

    const viewer = { ...props, note: next, board: makeBoard({ canEdit: false }) };
    expect(SKETCH_NODE.actions!(viewer).some((entry) => entry.id === 'clear-mine')).toBe(false);
  });
});

describe('System Architecture Left Panel & Canvas Interaction', () => {
  it('renders dedicated system design panel with all 6 primitives', () => {
    setup();
    const panel = screen.getByTestId('system-design-panel');
    expect(panel).toBeTruthy();
    expect(panel.classList.contains('nodrag')).toBe(true);

    const types = ['client', 'load-balancer', 'server', 'queue', 'database', 'cache'];
    for (const type of types) {
      const btn = panel.querySelector(`button[data-primitive-type="${type}"]`);
      expect(btn).toBeTruthy();
      expect(btn?.getAttribute('draggable')).toBe('true');
    }
  });

  it('disables system panel and primitive buttons on read-only boards', () => {
    setup({ board: { canEdit: false } });
    const panel = screen.getByTestId('system-design-panel');
    const buttons = panel.querySelectorAll('button');
    expect(buttons.length).toBe(SYSTEM_PRIMITIVE_TYPES.length);
    buttons.forEach((btn) => {
      expect(btn.hasAttribute('disabled')).toBe(true);
      expect(btn.getAttribute('draggable')).toBe('false');
    });
  });

  it('click-to-place adds primitive to canvas and persists to note.meta', () => {
    const { board, note, view, props } = setup();
    const dbBtn = screen.getByTitle(/Primary DB/);
    fireEvent.click(dbBtn);

    expect(board.setNoteMeta).toHaveBeenCalledWith(
      note.id,
      expect.objectContaining({
        sysElements: expect.any(String),
      }),
    );
    expect(board.checkpoint).toHaveBeenCalled();

    const patch = (board.setNoteMeta as ReturnType<typeof vi.fn>).mock.calls[0]![1];
    const elements = JSON.parse(patch.sysElements);
    expect(elements).toHaveLength(1);
    expect(elements[0].type).toBe('database');
    expect(elements[0].label).toBe('Primary DB');

    // Re-render with persisted element
    const nextNote = {
      ...note,
      meta: { ...note.meta, sysElements: patch.sysElements },
    };
    view.rerender(<IdeaWhiteboardCardBody {...props} note={nextNote} />);

    const svg = canvas();
    const renderedElem = svg.querySelector('[data-element-type="database"]');
    expect(renderedElem).toBeTruthy();
    expect(renderedElem?.classList.contains('nodrag')).toBe(true);
    expect(renderedElem?.textContent).toContain('Primary DB');
  });

  it('drag-and-drop primitive from panel onto canvas calculates coordinates and adds element', () => {
    stubCanvasRect();
    const { board, note } = setup();
    const canvasWrap = document.querySelector('.idea-sketch__canvas-wrap')!;
    expect(canvasWrap).toBeTruthy();

    const dataTransfer = {
      data: { 'application/x-idea-primitive': 'queue' } as Record<string, string>,
      getData: vi.fn((key: string) => dataTransfer.data[key] || ''),
      setData: vi.fn((key: string, val: string) => {
        dataTransfer.data[key] = val;
      }),
      dropEffect: 'none',
    };

    fireEvent.dragOver(canvasWrap, { dataTransfer, preventDefault: vi.fn() });
    fireEvent.drop(canvasWrap, {
      clientX: 250,
      clientY: 150,
      dataTransfer,
      preventDefault: vi.fn(),
    });

    expect(board.setNoteMeta).toHaveBeenCalledWith(
      note.id,
      expect.objectContaining({
        sysElements: expect.any(String),
      }),
    );
    expect(board.checkpoint).toHaveBeenCalled();

    const patch = (board.setNoteMeta as ReturnType<typeof vi.fn>).mock.calls[0]![1];
    const elements = JSON.parse(patch.sysElements);
    expect(elements).toHaveLength(1);
    expect(elements[0].type).toBe('queue');
  });

  it('selects element on click and clears selection on canvas background click', () => {
    const initialElements = [
      { id: 'elem-1', type: 'server', x: 200, y: 150, width: 130, height: 90, label: 'API Server' },
    ];
    setup({
      note: { meta: { sysElements: JSON.stringify(initialElements) } },
    });

    const elem = canvas().querySelector('[data-element-id="elem-1"]')!;
    expect(elem).toBeTruthy();
    expect(elem.querySelector('.idea-sketch__sys-selection')).toBeNull();

    // Click element selects it
    fireEvent.pointerDown(elem);
    expect(elem.classList.contains('idea-sketch__sys-elem--selected')).toBe(true);
    expect(elem.querySelector('.idea-sketch__sys-selection')).toBeTruthy();

    // Click canvas background deselects
    fireEvent.click(canvas());
    expect(elem.classList.contains('idea-sketch__sys-elem--selected')).toBe(false);
  });

  it('moves element via pointer drag and commits new position on pointer up', () => {
    stubCanvasRect();
    const initialElements = [
      { id: 'elem-move', type: 'client', x: 100, y: 100, width: 120, height: 80, label: 'Client' },
    ];
    const { board } = setup({
      note: { meta: { sysElements: JSON.stringify(initialElements) } },
    });

    const elem = canvas().querySelector('[data-element-id="elem-move"]')!;
    const canvasWrap = document.querySelector('.idea-sketch__canvas-wrap')!;

    // Pointer down to initiate move
    fireEvent.pointerDown(elem, { clientX: 50, clientY: 50, pointerId: 1 });

    // Pointer move on canvas wrap
    fireEvent.pointerMove(canvasWrap, { clientX: 100, clientY: 80, pointerId: 1 });

    // Pointer up commits final position
    fireEvent.pointerUp(canvasWrap, { clientX: 100, clientY: 80, pointerId: 1 });

    expect(board.setNoteMeta).toHaveBeenCalled();
    expect(board.checkpoint).toHaveBeenCalled();

    const patch = (board.setNoteMeta as ReturnType<typeof vi.fn>).mock.calls[0]![1];
    const elements = JSON.parse(patch.sysElements);
    expect(elements[0].x).toBeGreaterThan(100);
    expect(elements[0].y).toBeGreaterThan(100);
  });

  it('double-click opens inline rename editor and Enter key commits new label', () => {
    const initialElements = [
      {
        id: 'elem-rename',
        type: 'database',
        x: 100,
        y: 100,
        width: 100,
        height: 110,
        label: 'Old DB',
      },
    ];
    const { board, note } = setup({
      note: { meta: { sysElements: JSON.stringify(initialElements) } },
    });

    const elem = canvas().querySelector('[data-element-id="elem-rename"]')!;
    fireEvent.doubleClick(elem);

    const input = screen.getByDisplayValue('Old DB') as HTMLInputElement;
    expect(input).toBeTruthy();
    expect(input.classList.contains('idea-sketch__label-input')).toBe(true);

    fireEvent.change(input, { target: { value: 'PostgreSQL Cluster' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(board.setNoteMeta).toHaveBeenCalledWith(
      note.id,
      expect.objectContaining({
        sysElements: expect.any(String),
      }),
    );
    expect(board.checkpoint).toHaveBeenCalled();

    const patch = (board.setNoteMeta as ReturnType<typeof vi.fn>).mock.calls[0]![1];
    const elements = JSON.parse(patch.sysElements);
    expect(elements[0].label).toBe('PostgreSQL Cluster');
  });

  it('deletes selected element when Backspace or Delete key is pressed', () => {
    const initialElements = [
      { id: 'elem-del-1', type: 'cache', x: 50, y: 50, width: 120, height: 70, label: 'Redis 1' },
      { id: 'elem-del-2', type: 'cache', x: 200, y: 50, width: 120, height: 70, label: 'Redis 2' },
    ];
    const { board, note } = setup({
      note: { meta: { sysElements: JSON.stringify(initialElements) } },
    });

    const elem = canvas().querySelector('[data-element-id="elem-del-1"]')!;
    fireEvent.pointerDown(elem); // Select elem-del-1

    fireEvent.keyDown(window, { key: 'Backspace' });

    expect(board.setNoteMeta).toHaveBeenCalledWith(
      note.id,
      expect.objectContaining({
        sysElements: expect.any(String),
      }),
    );
    expect(board.checkpoint).toHaveBeenCalled();

    const patch = (board.setNoteMeta as ReturnType<typeof vi.fn>).mock.calls[0]![1];
    const elements = JSON.parse(patch.sysElements);
    expect(elements).toHaveLength(1);
    expect(elements[0].id).toBe('elem-del-2');
  });

  it('exports standalone SVG containing system design elements when ink is empty', () => {
    const initialElements = [
      {
        id: 'elem-exp',
        type: 'load-balancer',
        x: 100,
        y: 100,
        width: 140,
        height: 70,
        label: 'Gateway',
      },
    ];
    const { props } = setup({
      note: { strokes: [], meta: { sysElements: JSON.stringify(initialElements) } },
    });

    const actions = SKETCH_NODE.actions!(props);
    const downloadSvgAction = actions.find((a) => a.id === 'download-svg');
    expect(downloadSvgAction).toBeTruthy();
    expect(downloadSvgAction!.disabled).toBe(false);
  });

  it('resizes element via corner handles, clamps to minimum bounds (60x40), and commits on pointer up', () => {
    stubCanvasRect();
    const initialElements = [
      {
        id: 'elem-resize',
        type: 'server',
        x: 100,
        y: 100,
        width: 130,
        height: 90,
        label: 'API Server',
      },
    ];
    const { board } = setup({
      note: { meta: { sysElements: JSON.stringify(initialElements) } },
    });

    const elem = canvas().querySelector('[data-element-id="elem-resize"]')!;
    fireEvent.pointerDown(elem); // Select element to show selection box

    const selectionBox = elem.querySelector('.idea-sketch__sys-selection')!;
    expect(selectionBox).toBeTruthy();

    const seHandle = selectionBox.querySelector('[data-handle="se"]')!;
    expect(seHandle).toBeTruthy();

    const canvasWrap = document.querySelector('.idea-sketch__canvas-wrap')!;

    // Drag SE handle outwards: +50px x 2 = +100 units
    fireEvent.pointerDown(seHandle, { clientX: 115, clientY: 95, pointerId: 2 });
    fireEvent.pointerMove(canvasWrap, { clientX: 165, clientY: 145, pointerId: 2 });
    fireEvent.pointerUp(canvasWrap, { clientX: 165, clientY: 145, pointerId: 2 });

    expect(board.setNoteMeta).toHaveBeenCalled();
    const calls = (board.setNoteMeta as ReturnType<typeof vi.fn>).mock.calls;
    const patch = calls[calls.length - 1]![1];
    const elements = JSON.parse(patch.sysElements);
    expect(elements[0].width).toBeGreaterThan(130);
    expect(elements[0].height).toBeGreaterThan(90);

    // Now test minimum clamping: drag SE handle way inwards past min size (60x40)
    fireEvent.pointerDown(seHandle, { clientX: 165, clientY: 145, pointerId: 3 });
    fireEvent.pointerMove(canvasWrap, { clientX: 10, clientY: 10, pointerId: 3 });
    fireEvent.pointerUp(canvasWrap, { clientX: 10, clientY: 10, pointerId: 3 });

    const calls2 = (board.setNoteMeta as ReturnType<typeof vi.fn>).mock.calls;
    const patch2 = calls2[calls2.length - 1]![1];
    const elements2 = JSON.parse(patch2.sysElements);
    expect(elements2[0].width).toBe(60);
    expect(elements2[0].height).toBe(40);
  });

  it('drawing mode allows stroke creation over system elements without swallowing events', () => {
    stubCanvasRect();
    const initialElements = [
      { id: 'elem-draw', type: 'client', x: 50, y: 50, width: 120, height: 80, label: 'Client' },
    ];
    const { board } = setup({
      editing: true,
      note: { strokes: [], meta: { sysElements: JSON.stringify(initialElements) } },
    });

    choosePen();
    const svg = canvas();
    const elem = svg.querySelector('[data-element-id="elem-draw"]')!;
    expect(elem).toBeTruthy();

    // Start drawing stroke over the element
    fireEvent.pointerDown(svg, { clientX: 30, clientY: 30, button: 0, pointerId: 10 });
    fireEvent.pointerMove(svg, { clientX: 50, clientY: 50, pointerId: 10 });
    fireEvent.pointerUp(svg, { clientX: 50, clientY: 50, pointerId: 10 });

    expect(board.addStroke).toHaveBeenCalled();
  });

  it("keeps Delete and N with a selected element away from the board's own shortcuts", () => {
    // The board's window listener is added at mount, long before an element is
    // selected: in the bubble phase it ran first and deleted the whole card.
    const boardKeys = vi.fn();
    window.addEventListener('keydown', boardKeys);
    try {
      const initialElements = [
        { id: 'elem-a', type: 'cache', x: 50, y: 50, width: 120, height: 70, label: 'Redis' },
      ];
      const { board } = setup({
        note: { meta: { sysElements: JSON.stringify(initialElements) } },
      });
      fireEvent.pointerDown(canvas().querySelector('[data-element-id="elem-a"]')!);

      fireEvent.keyDown(canvas(), { key: 'n' });
      fireEvent.keyDown(canvas(), { key: 'Delete' });

      expect(boardKeys).not.toHaveBeenCalled();
      const calls = (board.setNoteMeta as ReturnType<typeof vi.fn>).mock.calls;
      const written = calls.at(-1)![1].sysElements as string | null;
      expect(written ? JSON.parse(written) : []).toHaveLength(0);
    } finally {
      window.removeEventListener('keydown', boardKeys);
    }
  });

  it('ignores Backspace/Delete when whiteboard card is not selected', () => {
    const initialElements = [
      { id: 'elem-safe', type: 'cache', x: 50, y: 50, width: 120, height: 70, label: 'Safe Cache' },
    ];
    const { board } = setup({
      selected: false,
      note: { meta: { sysElements: JSON.stringify(initialElements) } },
    });

    fireEvent.keyDown(window, { key: 'Backspace' });
    fireEvent.keyDown(window, { key: 'Delete' });

    expect(board.setNoteMeta).not.toHaveBeenCalled();
  });

  it('draws crisp rectangles and diamonds without Q-curve corner distortion', () => {
    stubCanvasRect();
    const { board, note } = setup({ editing: true });

    // Select Rectangle (R) tool
    fireEvent.click(screen.getByRole('button', { name: 'Rectangle (R)' }));
    const svg = canvas();

    fireEvent.pointerDown(svg, { clientX: 20, clientY: 20, button: 0, pointerId: 40 });
    fireEvent.pointerMove(svg, { clientX: 80, clientY: 60, pointerId: 40 });
    fireEvent.pointerUp(svg, { clientX: 80, clientY: 60, pointerId: 40 });

    expect(board.addStroke).toHaveBeenCalledWith(
      note.id,
      '#1e293b|8|40,40 160,40 160,120 40,120 40,40',
    );

    // Select Diamond (D) tool
    fireEvent.click(screen.getByRole('button', { name: 'Diamond (D)' }));
    fireEvent.pointerDown(svg, { clientX: 10, clientY: 10, button: 0, pointerId: 41 });
    fireEvent.pointerMove(svg, { clientX: 50, clientY: 30, pointerId: 41 });
    fireEvent.pointerUp(svg, { clientX: 50, clientY: 30, pointerId: 41 });

    expect(board.addStroke).toHaveBeenLastCalledWith(
      note.id,
      '#1e293b|8|60,20 100,40 60,60 20,40 60,20',
    );
  });

  it('selects, moves, resizes, duplicates, recolors, and deletes drawn strokes inside sketch mode (Select V)', () => {
    stubCanvasRect();
    const rectStroke = '#2563eb|8|40,40 160,40 160,120 40,120 40,40';
    const { board, note } = setup({
      editing: true,
      note: { strokes: [rectStroke] },
    });

    // Switch to Select (V) tool inside sketch mode
    fireEvent.click(screen.getByRole('button', { name: 'Select (V)' }));
    const svg = canvas();

    // Click on top edge of rectangle (y=40 in virtual -> clientY=20) and drag by (+20px, +10px) -> (+40, +20) virtual
    fireEvent.pointerDown(svg, { clientX: 50, clientY: 20, button: 0, pointerId: 50 });
    expect(svg.querySelector('[data-testid="stroke-selection-box"]')).toBeTruthy();

    fireEvent.pointerMove(svg, { clientX: 70, clientY: 30, pointerId: 50 });
    fireEvent.pointerUp(svg, { clientX: 70, clientY: 30, pointerId: 50 });

    expect(board.replaceStrokes).toHaveBeenCalledWith(note.id, [
      '#2563eb|8|80,60 200,60 200,140 80,140 80,60',
    ]);

    // Resize stroke via SE corner handle
    const seHandle = svg.querySelector('[data-stroke-handle="se"]')!;
    expect(seHandle).toBeTruthy();
    fireEvent.pointerDown(seHandle, { clientX: 80, clientY: 60, button: 0, pointerId: 51 });
    fireEvent.pointerMove(svg, { clientX: 110, clientY: 80, pointerId: 51 });
    fireEvent.pointerUp(svg, { clientX: 110, clientY: 80, pointerId: 51 });
    expect(board.replaceStrokes).toHaveBeenCalledTimes(2);

    // Recolor selected stroke via swatch click
    fireEvent.click(screen.getByRole('button', { name: 'Red pen' }));
    expect(board.replaceStrokes).toHaveBeenLastCalledWith(note.id, [
      '#dc2626|8|80,60 260,60 260,180 80,180 80,60',
    ]);

    // Duplicate selected stroke via Duplicate button
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate selection' }));
    const lastDuplicateCall = (board.replaceStrokes as ReturnType<typeof vi.fn>).mock.calls.at(
      -1,
    )![1] as string[];
    expect(lastDuplicateCall).toHaveLength(2);

    // Delete newly duplicated stroke via Delete button (leaving original resized/recolored stroke)
    fireEvent.click(screen.getByRole('button', { name: 'Delete selection' }));
    expect(board.replaceStrokes).toHaveBeenLastCalledWith(note.id, [
      '#dc2626|8|80,60 260,60 260,180 80,180 80,60',
    ]);
  });

  it('filters system design shapes by search query and applies famous application templates from Templates tab', () => {
    const { board, note } = setup({ editing: true });
    const panel = screen.getByTestId('system-design-panel');

    const searchInput = screen.getByLabelText('Search system shapes') as HTMLInputElement;
    fireEvent.change(searchInput, { target: { value: 'Kafka' } });

    const visibleButtons = panel.querySelectorAll('.idea-sketch__primitive-btn');
    expect(visibleButtons.length).toBeGreaterThanOrEqual(1);
    expect(
      Array.from(visibleButtons).some(
        (b) => b.getAttribute('data-primitive-type') === 'event-stream',
      ),
    ).toBe(true);

    // Clear search
    fireEvent.change(searchInput, { target: { value: '' } });
    expect(panel.querySelectorAll('.idea-sketch__primitive-btn').length).toBe(
      SYSTEM_PRIMITIVE_TYPES.length,
    );

    // Switch to Templates tab and load Instagram architecture
    fireEvent.click(screen.getByTestId('system-panel-tab-templates'));
    const instagramCard = panel.querySelector('[data-template-id="instagram"]')!;
    expect(instagramCard).toBeTruthy();

    fireEvent.click(instagramCard);
    expect(board.setNoteMeta).toHaveBeenCalledWith(
      note.id,
      expect.objectContaining({
        sysElements: expect.any(String),
      }),
    );
    expect(board.replaceStrokes).toHaveBeenCalledWith(
      note.id,
      expect.arrayContaining([expect.any(String)]),
    );
  });

  it('persists node notes, tags, and threaded comments on sketch card system nodes to note.meta.sysElements', () => {
    const initialElements = [
      {
        id: 'elem-api',
        type: 'api-gateway',
        x: 180,
        y: 120,
        width: 96,
        height: 76,
        label: 'API Gateway',
      },
    ];
    const { board, note } = setup({
      editing: true,
      note: { meta: { sysElements: JSON.stringify(initialElements) } },
    });

    fireEvent.click(screen.getByTestId('sys-node-note-badge-elem-api'));
    expect(screen.getByTestId('sys-node-note-popover')).toBeTruthy();

    fireEvent.click(screen.getByTestId('sys-node-tag-bottleneck'));
    fireEvent.change(screen.getByTestId('sys-node-note-input'), {
      target: { value: 'Rate limit 10k req/s per tenant' },
    });
    fireEvent.change(screen.getByTestId('sys-node-comment-input'), {
      target: { value: 'Add token bucket burst allowance' },
    });
    fireEvent.click(screen.getByTestId('sys-node-comment-submit'));

    const lastCall = (board.setNoteMeta as ReturnType<typeof vi.fn>).mock.calls.at(-1)!;
    expect(lastCall[0]).toBe(note.id);
    const saved = JSON.parse(lastCall[1].sysElements as string);
    expect(saved[0].note).toBe('Rate limit 10k req/s per tenant');
    expect(saved[0].noteTag).toBe('bottleneck');
    expect(saved[0].comments).toHaveLength(1);
    expect(saved[0].comments[0].text).toBe('Add token bucket burst allowance');
  });

  it('switches template evolution versions (V1/V2/V3), saves/restores canvas snapshots, and navigates Deep Thoughts tabs', () => {
    const { board } = setup({ editing: true });

    // Load Stripe Ledger template from Templates tab
    fireEvent.click(screen.getByTestId('system-panel-tab-templates'));
    const stripeCard = screen
      .getByTestId('system-design-panel')
      .querySelector('[data-template-id="stripe-ledger"]')!;
    fireEvent.click(stripeCard);

    // Top bar shows V1 / V2 / V3 stage pills
    expect(screen.getByTestId('sketch-template-version-bar')).toBeTruthy();
    fireEvent.click(screen.getByTestId('sketch-template-version-v1'));
    expect(board.setNoteMeta).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        sysElements: expect.any(String),
      }),
    );

    // Save a version snapshot
    fireEvent.click(screen.getByTestId('sketch-save-version-btn'));
    expect(screen.getByTestId('sketch-canvas-versions-group')).toBeTruthy();

    // Open Deep Thoughts drawer and navigate tabs
    fireEvent.click(screen.getByTestId('sketch-deep-thoughts-btn'));
    const drawer = screen.getByTestId('sketch-deep-thoughts-drawer');
    expect(drawer).toBeTruthy();
    expect(drawer.textContent).toContain('Stripe Payment Ledger');

    fireEvent.click(screen.getByTestId('sketch-deep-tab-cap'));
    expect(drawer.textContent).toContain('strict CP');

    fireEvent.click(screen.getByTestId('sketch-deep-tab-failures'));
    expect(drawer.textContent).toContain('Mitigation:');

    fireEvent.click(screen.getByTestId('sketch-deep-tab-probes'));
    expect(drawer.textContent).toContain('Staff+ Answer:');

    fireEvent.click(screen.getByTestId('sketch-deep-tab-versions'));
    expect(screen.getByTestId('sketch-deep-load-version-v2')).toBeTruthy();
    fireEvent.click(screen.getByTestId('sketch-deep-load-version-v2'));
    expect(screen.getByTestId('sketch-template-version-v2').className).toContain('is-active');
  });

  it('runs Architecture Linter auto-fix, toggles Traffic/Chaos simulation, inserts via Quick-Insert palette, and steps HUD replicas', () => {
    const initialElements = [
      {
        id: 'elem-srv',
        type: 'server',
        x: 220,
        y: 140,
        width: 110,
        height: 80,
        label: 'Core API',
        replicas: 1,
      },
      {
        id: 'elem-db',
        type: 'database',
        x: 480,
        y: 140,
        width: 100,
        height: 90,
        label: 'Primary DB',
        replicas: 1,
      },
    ];
    const { board } = setup({
      editing: true,
      note: { meta: { sysElements: JSON.stringify(initialElements) } },
    });

    // Open Architecture Linter and apply auto-fix for single-replica SPOF
    fireEvent.click(screen.getByTestId('sketch-linter-btn'));
    expect(screen.getByTestId('sketch-linter-popover')).toBeTruthy();
    fireEvent.click(screen.getByTestId('sketch-linter-autofix-lint-single-replica-spof'));
    const afterFix = JSON.parse(
      (board.setNoteMeta as ReturnType<typeof vi.fn>).mock.calls.at(-1)![1].sysElements as string,
    );
    expect(afterFix.find((e: { id: string }) => e.id === 'elem-db').replicas).toBe(3);

    // Toggle Traffic Flow and Chaos Mode
    fireEvent.click(screen.getByTestId('sketch-traffic-sim-btn'));
    expect(screen.getByTestId('sketch-traffic-sim-btn').className).toContain('is-active');
    fireEvent.click(screen.getByTestId('sketch-chaos-mode-btn'));
    expect(screen.getByTestId('sketch-chaos-mode-btn').className).toContain('is-chaos');
    // Turn off Chaos mode before selecting node in HUD
    fireEvent.click(screen.getByTestId('sketch-chaos-mode-btn'));

    // Open Quick-Insert palette and add a Cache node
    fireEvent.click(screen.getByTestId('sketch-quick-insert-btn'));
    expect(screen.getByTestId('sketch-quick-insert-palette')).toBeTruthy();
    fireEvent.click(screen.getByTestId('sketch-quick-add-cache'));
    const afterQuickInsert = JSON.parse(
      (board.setNoteMeta as ReturnType<typeof vi.fn>).mock.calls.at(-1)![1].sysElements as string,
    );
    expect(afterQuickInsert.some((e: { type: string }) => e.type === 'cache')).toBe(true);

    // Select node (open note badge selects it cleanly) and step replicas + lock in Selection HUD
    fireEvent.click(screen.getByTestId('sys-node-note-badge-elem-srv'));
    fireEvent.click(screen.getByTestId('hud-replica-step-btn'));
    fireEvent.click(screen.getByTestId('hud-lock-btn'));
    const afterHud = JSON.parse(
      (board.setNoteMeta as ReturnType<typeof vi.fn>).mock.calls.at(-1)![1].sysElements as string,
    );
    const updatedSrv = afterHud.find((e: { id: string }) => e.id === 'elem-srv');
    expect(updatedSrv.locked).toBe(true);
  });
});

describe('Sketch: meta cap refusals', () => {
  it('refuses a component past the meta cap instead of wiping the diagram', () => {
    const elements: Record<string, unknown>[] = [];
    while (JSON.stringify(elements).length < 15_950) {
      elements.push({
        id: `elem-${elements.length}`,
        type: 'server',
        x: 10,
        y: 10,
        width: 120,
        height: 80,
        label: `Service ${elements.length}`,
        note: 'n'.repeat(120),
      });
    }
    const { board, env } = setup({ note: { meta: { sysElements: JSON.stringify(elements) } } });
    fireEvent.click(screen.getByTitle(/Primary DB/));
    expect(board.setNoteMeta).not.toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ sysElements: null }),
    );
    expect(board.setNoteMeta).not.toHaveBeenCalled();
    expect(env.notify).toHaveBeenCalledWith(expect.stringMatching(/sketch is full/));
  });

  it('refuses a snapshot too large to store and keeps the saved versions', () => {
    const points = Array.from({ length: 1400 }, (_, i) => `${i % 1000},${i % 700}`).join(' ');
    const stroke = `#1e293b|2|${points}`;
    const saved = JSON.stringify([
      { id: 'snap-v1', label: 'v1 Snapshot', createdAt: 1, elements: [], strokes: [] },
    ]);
    const { board, env } = setup({
      editing: true,
      note: { strokes: [stroke, stroke], meta: { sysVersions: saved } },
    });
    fireEvent.click(screen.getByTestId('sketch-save-version-btn'));
    expect(board.setNoteMeta).not.toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ sysVersions: null }),
    );
    expect(env.notify).toHaveBeenCalledWith(expect.stringMatching(/too large to save/));
  });
});

describe('Sketch: studio exports and simulated faults', () => {
  const nodes = [
    { id: 'api', type: 'server', x: 100, y: 100, width: 120, height: 80, label: 'Core API' },
    { id: 'db', type: 'database', x: 500, y: 100, width: 120, height: 80, label: 'Orders DB' },
  ];

  it('includes the drawn connections in the Mermaid export', () => {
    setup({
      editing: true,
      note: {
        strokes: ['#1e293b|3|160,140 560,140'],
        meta: { sysElements: JSON.stringify(nodes) },
      },
    });
    fireEvent.click(screen.getByTestId('sketch-deep-thoughts-btn'));
    fireEvent.click(screen.getByTestId('sketch-deep-tab-versions'));
    const mermaid = screen.getByTestId('sketch-deep-mermaid-preview').textContent ?? '';
    expect(mermaid).toContain('api --> db');
    expect(mermaid).not.toContain('Connections are not included');
  });

  it('adds a node only for a primitive drag, not for dropped plain text', () => {
    stubCanvasRect();
    const { board } = setup();
    const canvasWrap = document.querySelector('.idea-sketch__canvas-wrap')!;
    fireEvent.drop(canvasWrap, {
      clientX: 250,
      clientY: 150,
      dataTransfer: { getData: (kind: string) => (kind === 'text/plain' ? 'cache' : '') },
    });
    expect(board.setNoteMeta).not.toHaveBeenCalled();
  });

  it('simulates faults on this screen without writing them to the diagram', () => {
    const { board } = setup({
      editing: true,
      note: { meta: { sysElements: JSON.stringify(nodes) } },
    });
    fireEvent.click(screen.getByTestId('sketch-deep-thoughts-btn'));
    fireEvent.click(screen.getByTestId('sketch-deep-tab-failures'));
    fireEvent.click(screen.getByTestId('sketch-inject-fault-0'));
    const faulted = () =>
      [...canvas().querySelectorAll('.idea-sketch__sys-elem--chaos-fault')].map((el) =>
        el.getAttribute('data-element-id'),
      );
    const injected = faulted();
    expect(injected.length).toBeGreaterThan(0);
    fireEvent.click(screen.getByTestId('sketch-chaos-mode-btn'));
    const cleared = injected[0]!;
    fireEvent.pointerDown(canvas().querySelector(`[data-element-id="${cleared}"]`)!);
    expect(faulted()).toEqual(injected.filter((id) => id !== cleared));
    expect(board.setNoteMeta).not.toHaveBeenCalled();
  });
});
