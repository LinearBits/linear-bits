/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import * as Y from 'yjs';
import { YjsCollabProvider } from '@/surfaces/collaboration/collab/yjs/YjsCollabContext';
import { IdeaBoardSurface } from './IdeaBoardSurface';
import { addIdeaNote, addIdeaSection, readIdeaBoard, setIdeaNoteMeta } from './ideaBoardDocument';
import { LOCK_META_KEY } from './ideaBoardNavigation';
import { setBoardAppearance } from './ideaBoardAppearance';

vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({
    self: { id: 'host-1', name: 'Host' },
    players: [],
    session: { boardTitle: 'Interview plan', boardPurpose: 'study' },
    isHost: false,
  }),
  useCanvasPresence: () => ({ peers: [] }),
}));
vi.mock('@/surfaces/collaboration/collab/useInterviewInviteUrl', () => ({
  useInterviewInviteUrl: () => null,
}));
vi.mock('@/content/catalogStore', () => ({
  subscribeCatalog: () => () => {},
  useLiveCatalog: () => ({ items: [], getItem: () => undefined }),
}));

/** The stage sits at the origin in happy-dom and the board opens at (70, 90) × 1. */
const screenAt = (x: number, y: number) => ({ clientX: 70 + x, clientY: 90 + y });
let pointer = 100;

function drag(
  from: Element,
  start: { x: number; y: number },
  path: { x: number; y: number }[],
  init: Partial<PointerEventInit> = {},
) {
  const pointerId = ++pointer;
  fireEvent.pointerDown(from, { button: 0, pointerId, ...screenAt(start.x, start.y), ...init });
  for (const point of path)
    fireEvent.pointerMove(window, { pointerId, ...screenAt(point.x, point.y), ...init });
  const end = path[path.length - 1] ?? start;
  fireEvent.pointerUp(window, { pointerId, ...screenAt(end.x, end.y), ...init });
}

function renderBoard(doc: Y.Doc) {
  return render(
    <YjsCollabProvider
      value={{
        doc,
        synced: true,
        mode: 'transport',
        status: 'connected',
        retry: vi.fn(),
        mirrorSnapshots: vi.fn(),
        writeGraph: vi.fn(),
      }}
    >
      <IdeaBoardSurface canEdit />
    </YjsCollabProvider>,
  );
}

const card = (id: string) => document.querySelector(`[data-note-id="${id}"]`) as HTMLElement;
const noteOf = (doc: Y.Doc, id: string) => readIdeaBoard(doc).notes.find((note) => note.id === id)!;
const notice = () => document.querySelector('.idea-board__notice')?.textContent ?? '';
/** Lay the page tab strip out under the far drop point (happy-dom lays nothing out). */
const placeTabStrip = (tabs: HTMLElement) =>
  vi
    .spyOn(tabs, 'getBoundingClientRect')
    .mockReturnValue(DOMRect.fromRect({ x: 2000, y: 2000, width: 300, height: 200 }));
/** Let the swallowed post-drag click tick pass. */
const tick = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe('ideas board gestures', () => {
  it('resizes a card from its corner handle, snapped, in one undo step', async () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'A' })!;
    renderBoard(doc);
    const handle = within(card(a)).getByRole('button', { name: /^Resize / });
    drag(handle, { x: 240, y: 148 }, [
      { x: 280, y: 170 },
      { x: 330, y: 205 },
    ]);
    expect(noteOf(doc, a)).toMatchObject({ x: 0, y: 0, width: 330, height: 205 });
    await tick();
    fireEvent.keyDown(window, { key: 'z', metaKey: true });
    expect(noteOf(doc, a).width).toBeUndefined();
  });

  it('resizes a section from its corner, never below its minimum', () => {
    const doc = new Y.Doc();
    const id = addIdeaSection(doc, { x: 0, y: 0 })!;
    renderBoard(doc);
    const handle = screen.getByRole('button', { name: /^Resize section / });
    drag(handle, { x: 660, y: 460 }, [
      { x: 700, y: 480 },
      { x: 790, y: 530 },
    ]);
    expect(readIdeaBoard(doc).sections.find((section) => section.id === id)).toMatchObject({
      width: 790,
      height: 530,
    });
    drag(handle, { x: 790, y: 530 }, [{ x: 0, y: 0 }]);
    expect(readIdeaBoard(doc).sections.find((section) => section.id === id)).toMatchObject({
      width: 340,
      height: 280,
    });
  });

  it('scales a group from a selection handle', async () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'A' })!;
    const b = addIdeaNote(doc, { x: 400, y: 200 }, 'Host', null, { title: 'B' })!;
    renderBoard(doc);
    const rects = () =>
      [noteOf(doc, a), noteOf(doc, b)].map(({ x, y, width, height }) => ({ x, y, width, height }));
    fireEvent.click(card(a));
    fireEvent.click(card(b), { shiftKey: true });
    const se = document.querySelector('.idea-board__selection-handle--se')!;
    expect(se).toBeTruthy();
    drag(se, { x: 650, y: 358 }, [
      { x: 700, y: 400 },
      { x: 960, y: 548 },
    ]);
    expect(rects()).toEqual([
      { x: 0, y: 0, width: 356, height: 229 },
      { x: 594, y: 309, width: 356, height: 229 },
    ]);
    await tick();
    const nw = document.querySelector('.idea-board__selection-handle--nw')!;
    drag(nw, { x: -10, y: -10 }, [{ x: 600, y: 400 }]);
    // Scaled down past an idea card's own minimum width (140), each stops there.
    expect(rects()).toEqual([
      { x: 610, y: 410, width: 140, height: 80 },
      { x: 823, y: 484, width: 140, height: 80 },
    ]);
  });

  it('commits a group scale in one write per document, undone in one step', async () => {
    const doc = new Y.Doc();
    const ids = [0, 1, 2, 3].map((i) =>
      addIdeaNote(doc, { x: i * 300, y: 0 }, 'Host', null, { title: `C${i}` })!,
    );
    renderBoard(doc);
    fireEvent.click(card(ids[0]!));
    for (const id of ids.slice(1)) fireEvent.click(card(id), { shiftKey: true });
    let writes = 0;
    doc.on('afterTransaction', () => (writes += 1));
    const se = document.querySelector('.idea-board__selection-handle--se')!;
    drag(se, { x: 1150, y: 148 }, [
      { x: 1200, y: 170 },
      { x: 1400, y: 200 },
    ]);
    // The sizes in one transaction and the places in one move, not one write per card.
    expect(writes).toBeLessThanOrEqual(2);
    expect(noteOf(doc, ids[3]!).width).toBeGreaterThan(240);
    await tick();
    fireEvent.keyDown(window, { key: 'z', metaKey: true });
    expect(ids.map((id) => noteOf(doc, id).width)).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
    expect(noteOf(doc, ids[3]!).x).toBe(900);
  });

  it('offers no group resize in a dense view, where cards show a display size', () => {
    setBoardAppearance({ density: 'compact' });
    try {
      const doc = new Y.Doc();
      const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'A' })!;
      const b = addIdeaNote(doc, { x: 400, y: 0 }, 'Host', null, { title: 'B' })!;
      renderBoard(doc);
      fireEvent.click(card(a));
      fireEvent.click(card(b), { shiftKey: true });
      expect(screen.getByRole('toolbar', { name: 'Selection tools' })).toBeTruthy();
      expect(document.querySelector('.idea-board__selection-handle')).toBeNull();
    } finally {
      setBoardAppearance({ density: 'comfortable' });
    }
  });

  it('takes scaled cards out of the section they no longer sit in', () => {
    const doc = new Y.Doc();
    const section = addIdeaSection(doc, { x: 0, y: 0 })!;
    const a = addIdeaNote(doc, { x: 30, y: 90 }, 'Host', section, { title: 'A' })!;
    const b = addIdeaNote(doc, { x: 330, y: 90 }, 'Host', section, { title: 'B' })!;
    renderBoard(doc);
    fireEvent.click(card(a));
    fireEvent.click(card(b), { shiftKey: true });
    const se = document.querySelector('.idea-board__selection-handle--se')!;
    drag(se, { x: 570, y: 238 }, [
      { x: 700, y: 280 },
      { x: 900, y: 330 },
    ]);
    expect(noteOf(doc, b).x).toBeGreaterThan(400);
    expect(noteOf(doc, b).sectionId).toBeNull();
    expect(noteOf(doc, a).sectionId).toBe(section);
  });

  it('moves a dragged card, a group or a section to the page tab it is dropped on', async () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'A' })!;
    const b = addIdeaNote(doc, { x: 400, y: 0 }, 'Host', null, { title: 'B' })!;
    const c = addIdeaNote(doc, { x: 0, y: 400 }, 'Host', null, { title: 'C' })!;
    renderBoard(doc);
    fireEvent.click(screen.getByRole('button', { name: 'Add page' }));
    const tabs = screen.getByRole('tablist', { name: 'Board pages' });
    fireEvent.click(within(tabs).getByRole('tab', { name: /Page 1/ }));
    const second = () => within(tabs).getByRole('tab', { name: /Page 2/ });
    const far = screenAt(2000, 2000);
    placeTabStrip(tabs);
    const hitTest = vi
      .spyOn(document, 'elementFromPoint')
      .mockImplementation((x) => (x >= far.clientX ? second() : null));
    drag(card(a), { x: 100, y: 60 }, [
      { x: 200, y: 100 },
      { x: 2000, y: 2000 },
    ]);
    expect(notice()).toBe('Moved 1 item to Page 2');
    // Only the moves over the tab strip hit-test (the far point and the release).
    expect(hitTest).toHaveBeenCalledTimes(2);
    expect(card(a)).toBeNull();
    const pageOf = (id: string) => noteOf(doc, id).page;
    expect(pageOf(a)).toBe(second().getAttribute('data-page-drop'));
    await tick();

    fireEvent.click(card(b));
    fireEvent.click(card(c), { shiftKey: true });
    drag(card(b), { x: 500, y: 60 }, [
      { x: 600, y: 100 },
      { x: 2000, y: 2000 },
    ]);
    expect(notice()).toBe('Moved 2 items to Page 2');
    expect(pageOf(b)).toBe(pageOf(a));
    expect(pageOf(c)).toBe(pageOf(a));
    expect(document.querySelectorAll('[data-note-id]')).toHaveLength(0);
    // The tab stops showing the drop once the drag ends.
    expect(second().hasAttribute('data-drop-over')).toBe(false);
  });

  it('leaves a locked card on its page when its section goes to another page', () => {
    const doc = new Y.Doc();
    const section = addIdeaSection(doc, { x: 0, y: 0 })!;
    const a = addIdeaNote(doc, { x: 30, y: 90 }, 'Host', section, { title: 'A' })!;
    const b = addIdeaNote(doc, { x: 330, y: 90 }, 'Host', section, { title: 'B' })!;
    setIdeaNoteMeta(doc, b, { [LOCK_META_KEY]: true });
    renderBoard(doc);
    fireEvent.click(screen.getByRole('button', { name: 'Add page' }));
    const tabs = screen.getByRole('tablist', { name: 'Board pages' });
    fireEvent.click(within(tabs).getByRole('tab', { name: /Page 1/ }));
    const second = () => within(tabs).getByRole('tab', { name: /Page 2/ });
    const far = screenAt(2000, 2000);
    placeTabStrip(tabs);
    vi.spyOn(document, 'elementFromPoint').mockImplementation((x) =>
      x >= far.clientX ? second() : null,
    );
    const frame = document.querySelector('[data-section-id]') as HTMLElement;
    drag(frame, { x: 600, y: 20 }, [
      { x: 700, y: 60 },
      { x: 2000, y: 2000 },
    ]);
    expect(notice()).toBe('Moved 2 items to Page 2; 1 locked card stays until unlocked');
    expect(noteOf(doc, a).page).toBe(second().getAttribute('data-page-drop'));
    expect(noteOf(doc, b).page).toBeUndefined();
    expect(noteOf(doc, b).sectionId).toBeNull();
    expect(card(b)).not.toBeNull();
  });

  it('leaves a card where it was when the drag is cancelled', () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'A' })!;
    renderBoard(doc);
    const pointerId = ++pointer;
    fireEvent.pointerDown(card(a), { button: 0, pointerId, ...screenAt(100, 60) });
    fireEvent.pointerMove(window, { pointerId, ...screenAt(300, 260) });
    fireEvent.pointerCancel(window, { pointerId, ...screenAt(300, 260) });
    expect(noteOf(doc, a)).toMatchObject({ x: 0, y: 0 });
  });

  it('caches stage bounds during a high-rate drag and coalesces pan and link moves into animation frames', () => {
    const doc = new Y.Doc();
    const a = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'A' })!;
    const b = addIdeaNote(doc, { x: 420, y: 0 }, 'Host', null, { title: 'B' })!;
    renderBoard(doc);

    const stage = document.querySelector<HTMLElement>('.idea-board__stage')!;
    const rectSpy = vi
      .spyOn(stage, 'getBoundingClientRect')
      .mockReturnValue(DOMRect.fromRect({ x: 0, y: 0, width: 1000, height: 700 }));
    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });

    // 1) High-rate card drag: stage.getBoundingClientRect is read once on pointerDown, not per move.
    const moveId = ++pointer;
    fireEvent.pointerDown(card(a), { button: 0, pointerId: moveId, ...screenAt(100, 60) });
    rectSpy.mockClear();
    for (let i = 1; i <= 25; i++) {
      fireEvent.pointerMove(window, {
        pointerId: moveId,
        ...screenAt(100 + i * 6, 60 + i * 2),
      });
    }
    expect(rectSpy).not.toHaveBeenCalled();
    fireEvent.pointerUp(window, { pointerId: moveId, ...screenAt(250, 110) });

    // 2) High-rate pan burst within one frame schedules one RAF and flushes deterministically on pointerUp.
    const world = document.querySelector<HTMLElement>('.idea-board__world')!;
    const beforeTransform = world.style.transform;
    rafCallbacks.length = 0;
    const panId = ++pointer;
    fireEvent.pointerDown(stage, { button: 0, pointerId: panId, clientX: 500, clientY: 300 });
    for (let i = 1; i <= 20; i++) {
      fireEvent.pointerMove(window, {
        pointerId: panId,
        clientX: 500 - i * 5,
        clientY: 300 - i * 3,
      });
    }
    // Transform has not re-rendered 20 times mid-frame; a single RAF is queued.
    expect(rafCallbacks).toHaveLength(1);
    expect(world.style.transform).toBe(beforeTransform);
    fireEvent.pointerUp(window, { pointerId: panId, clientX: 400, clientY: 240 });
    expect(world.style.transform).not.toBe(beforeTransform);

    // 3) High-rate link drag coalesces intermediate moves and still connects on synchronous release.
    rafCallbacks.length = 0;
    const handle = card(a).querySelector('[data-side="right"]')!;
    const linkId = ++pointer;
    fireEvent.pointerDown(handle, { button: 0, pointerId: linkId, ...screenAt(390, 90) });
    for (let i = 1; i <= 15; i++) {
      fireEvent.pointerMove(window, {
        pointerId: linkId,
        ...screenAt(390 + i * 10, 90),
      });
    }
    expect(rafCallbacks.length).toBeLessThanOrEqual(1);
    const bRect = card(b);
    expect(bRect).toBeTruthy();
    fireEvent.pointerUp(window, { pointerId: linkId, clientX: 400 + 70 + 20, clientY: 240 + 50 });
    expect(readIdeaBoard(doc).links).toHaveLength(1);
  });
});
