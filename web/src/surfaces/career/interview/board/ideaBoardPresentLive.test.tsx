/** @vitest-environment happy-dom */
import { useRef, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import * as Y from 'yjs';
import {
  audienceMode,
  clearOwnLive,
  readLive,
  writeLive,
  type PresentLive,
} from './ideaBoardPresentLive';
import { useBoardAudience, useOptedOutShow } from './useBoardAudience';
import { IdeaBoardAudience } from './IdeaBoardAudience';
import { isPrivateSlide, roomEyebrow, useIdeaBoardPresentation } from './useIdeaBoardPresentation';
import type { Deck } from './ideaBoardDeck';
import type { IdeaNote, IdeaSection } from './ideaBoardDocument';
import type { SessionMeta } from '@/lib/session/types';
import {
  CanvasCollabContext,
  type CanvasCollabApi,
} from '@/surfaces/collaboration/collab/canvasCollabContext';

const live = (patch: Partial<PresentLive> = {}): PresentLive => ({
  by: 'host',
  name: 'Ada',
  show: 's1',
  slideId: 'section:a',
  index: 1,
  total: 4,
  title: 'Prepare',
  eyebrow: '2 cards',
  frame: { x: 0, y: 0, width: 400, height: 300 },
  spot: { x: 0, y: 0, width: 400, height: 300 },
  zoomed: false,
  blank: false,
  ...patch,
});

afterEach(cleanup);

describe('the live show record', () => {
  it('ignores a record whose frame is not a finite rect, and drops a bad spotlight', () => {
    const doc = new Y.Doc();
    const map = doc.getMap<unknown>('idea-board-present-v1');
    map.set('live', { ...live(), frame: { x: Number.NaN, y: 0, width: 400, height: 300 } });
    expect(readLive(doc)).toBeNull();
    map.set('live', { ...live(), spot: { x: 0, y: 0, width: Infinity, height: 1 } });
    expect(readLive(doc)?.spot).toBeNull();
    map.set('live', { ...live(), frame: null });
    expect(readLive(doc)?.frame).toBeNull();
  });

  it('round-trips, syncs, and is cleared only by its own presenter', () => {
    const doc = new Y.Doc();
    const guest = new Y.Doc();
    doc.on('update', (update: Uint8Array) => Y.applyUpdate(guest, update));
    writeLive(doc, live());
    expect(readLive(guest)).toEqual(live());

    clearOwnLive(doc, 'someone-else');
    expect(readLive(guest)).not.toBeNull();
    clearOwnLive(doc, 'host');
    expect(readLive(guest)).toBeNull();
  });

  it('skips writes that change nothing', () => {
    const doc = new Y.Doc();
    let updates = 0;
    doc.on('update', () => (updates += 1));
    writeLive(doc, live());
    writeLive(doc, live());
    expect(updates).toBe(1);
  });

  it('rejects a malformed record', () => {
    const doc = new Y.Doc();
    doc.getMap('idea-board-present-v1').set('live', { by: 'host' });
    expect(readLive(doc)).toBeNull();
  });

  it("carries the show's page, dropping one that is not a short string", () => {
    const doc = new Y.Doc();
    writeLive(doc, live({ page: 'page-2' }));
    expect(readLive(doc)?.page).toBe('page-2');
    writeLive(doc, live());
    expect(readLive(doc)).not.toHaveProperty('page');
    doc.getMap('idea-board-present-v1').set('live', { ...live(), page: 'x'.repeat(65) });
    expect(readLive(doc)).not.toHaveProperty('page');
    doc.getMap('idea-board-present-v1').set('live', { ...live(), page: 7 });
    expect(readLive(doc)).not.toHaveProperty('page');
  });
});

describe('audienceMode', () => {
  const roster = new Set(['host', 'guest']);
  const base = { live: live(), selfId: 'guest', roster, presenting: false, optedOut: null };

  it('follows a presenter who is in the room', () => {
    expect(audienceMode(base)).toBe('follow');
  });

  it('ignores no show, our own show, a show while presenting, and a presenter who left', () => {
    expect(audienceMode({ ...base, live: null })).toBe('none');
    expect(audienceMode({ ...base, selfId: 'host' })).toBe('none');
    expect(audienceMode({ ...base, presenting: true })).toBe('none');
    expect(audienceMode({ ...base, roster: new Set(['guest']) })).toBe('none');
  });

  it('sits out a show after "Stop following", until the next show', () => {
    expect(audienceMode({ ...base, optedOut: 's1' })).toBe('free');
    expect(audienceMode({ ...base, live: live({ show: 's2' }), optedOut: 's1' })).toBe('follow');
  });
});

function Audience({ doc, rosterIds = ['host', 'guest'] }: { doc: Y.Doc; rosterIds?: string[] }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState({ x: 0, y: 0, zoom: 1 });
  const audience = useBoardAudience({
    doc,
    selfId: 'guest',
    rosterIds,
    presenting: false,
    active: true,
    stageRef,
    camera: { fly: (view) => setViewport(view), cancelFlight: () => {} },
    minZoom: 0.1,
  });
  return (
    <div ref={stageRef}>
      <IdeaBoardAudience audience={audience} viewport={viewport} />
    </div>
  );
}

describe('following a show', () => {
  it('names the presenter and slide, and stops and resumes following', () => {
    const runtime = createTestRuntime();
    const doc = new Y.Doc();
    render(
      <RuntimeProvider runtime={runtime}>
        <Audience doc={doc} />
      </RuntimeProvider>,
    );
    expect(screen.queryByRole('status')).toBeNull();

    act(() => writeLive(doc, live()));
    expect(screen.getByRole('status').textContent).toContain('Ada is presenting');
    expect(screen.getByRole('status').textContent).toContain('2/4 · Prepare');
    fireEvent.click(screen.getByRole('button', { name: 'Stop following' }));
    expect(screen.getByRole('button', { name: 'Follow' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Follow' }));

    act(() => writeLive(doc, live({ blank: true })));
    expect(document.querySelector('.idea-audience__blank')).toBeTruthy();

    // Esc on the board is an escape hatch too.
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByRole('button', { name: 'Follow' })).toBeTruthy();

    act(() => writeLive(doc, null));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it("lets go of a guest's show once the host locks the board or drops guests to Comment", () => {
    const doc = new Y.Doc();
    const collab = (session: SessionMeta) =>
      ({
        session,
        players: [
          { id: 'host', name: 'Ada', role: 'host' },
          { id: 'guest-2', name: 'Bo', role: 'guest' },
          { id: 'guest', name: 'Cy', role: 'guest' },
        ],
      }) as unknown as CanvasCollabApi;
    const room = (patch: Partial<NonNullable<SessionMeta['interviewRuntime']>>): SessionMeta => ({
      kind: 'interview',
      interviewRuntime: {
        timer: { durationMs: 0, running: false, endsAt: null, remainingMs: 0 },
        locked: false,
        hostFollow: false,
        hostFrameFollow: false,
        ...patch,
      },
    });
    const runtime = createTestRuntime();
    const view = (session: SessionMeta) => (
      <RuntimeProvider runtime={runtime}>
        <CanvasCollabContext.Provider value={collab(session)}>
          <Audience doc={doc} rosterIds={['host', 'guest-2', 'guest']} />
        </CanvasCollabContext.Provider>
      </RuntimeProvider>
    );
    const { rerender } = render(view(room({})));
    act(() => writeLive(doc, live({ by: 'guest-2', name: 'Bo' })));
    expect(screen.getByRole('status').textContent).toContain('Bo is presenting');

    rerender(view(room({ locked: true })));
    expect(screen.queryByRole('status')).toBeNull();

    rerender(
      view(
        room({
          boardShare: {
            guestAccess: 'comment',
            presence: true,
            hideInterviewCards: true,
            hiddenTools: [],
          },
        }),
      ),
    );
    expect(screen.queryByRole('status')).toBeNull();

    // The host's show is followed whatever guests may do.
    act(() => writeLive(doc, live()));
    expect(screen.getByRole('status').textContent).toContain('Ada is presenting');
  });

  it('shares "Stop following" with the rest of the board (the follow banners read it)', () => {
    const runtime = createTestRuntime();
    const doc = new Y.Doc();
    render(
      <RuntimeProvider runtime={runtime}>
        <Audience doc={doc} />
      </RuntimeProvider>,
    );
    const elsewhere = renderHook(() => useOptedOutShow(doc), {
      wrapper: ({ children }) => <RuntimeProvider runtime={runtime}>{children}</RuntimeProvider>,
    });
    act(() => writeLive(doc, live()));
    expect(elsewhere.result.current).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Stop following' }));
    expect(elsewhere.result.current).toBe(live().show);
    fireEvent.click(screen.getByRole('button', { name: 'Follow' }));
    expect(elsewhere.result.current).toBeNull();
  });
});

describe('following a show across board pages', () => {
  function setup() {
    const doc = new Y.Doc();
    const stage = document.createElement('div');
    stage.getBoundingClientRect = () =>
      ({
        x: 0,
        y: 0,
        top: 0,
        left: 0,
        right: 800,
        bottom: 600,
        width: 800,
        height: 600,
      }) as DOMRect;
    const fly = vi.fn();
    const onPage = vi.fn();
    const hook = renderHook(
      ({ page }: { page: string }) =>
        useBoardAudience({
          doc,
          selfId: 'guest',
          rosterIds: ['host', 'guest'],
          presenting: false,
          active: true,
          stageRef: { current: stage },
          camera: { fly, cancelFlight: () => {} },
          minZoom: 0.1,
          page,
          onPage,
        }),
      { initialProps: { page: 'main' } },
    );
    return { doc, fly, onPage, ...hook };
  }

  it("turns to the show's page once, and frames only once the pages match", () => {
    const { doc, fly, onPage, result, rerender } = setup();
    act(() => writeLive(doc, live({ page: 'p2' })));
    expect(onPage).toHaveBeenCalledTimes(1);
    expect(onPage).toHaveBeenCalledWith('p2');
    expect(result.current.samePage).toBe(false);
    expect(fly).not.toHaveBeenCalled();

    rerender({ page: 'p2' });
    expect(result.current.samePage).toBe(true);
    expect(fly).toHaveBeenCalledTimes(1);

    // Turning away by hand is not undone, and the camera stays put meanwhile.
    rerender({ page: 'main' });
    act(() => writeLive(doc, live({ page: 'p2', frame: { x: 9, y: 9, width: 50, height: 50 } })));
    expect(onPage).toHaveBeenCalledTimes(1);
    expect(fly).toHaveBeenCalledTimes(1);

    // The show moving to another page turns this screen again.
    act(() => writeLive(doc, live({ page: 'p3' })));
    expect(onPage).toHaveBeenCalledTimes(2);
    expect(onPage).toHaveBeenLastCalledWith('p3');
  });

  it("never cuts short the presenter's own glide when its record changes", () => {
    const doc = new Y.Doc();
    const stage = document.createElement('div');
    const cancelFlight = vi.fn();
    renderHook(() =>
      useBoardAudience({
        doc,
        selfId: 'host',
        rosterIds: ['host', 'guest'],
        presenting: true,
        active: true,
        stageRef: { current: stage },
        camera: { fly: vi.fn(), cancelFlight },
        minZoom: 0.1,
      }),
    );
    act(() => writeLive(doc, live()));
    act(() => writeLive(doc, live({ frame: { x: 500, y: 0, width: 400, height: 300 } })));
    expect(cancelFlight).not.toHaveBeenCalled();
  });

  it('stops the glide when a follow ends', () => {
    const doc = new Y.Doc();
    writeLive(doc, live());
    const cancelFlight = vi.fn();
    const { result } = renderHook(() =>
      useBoardAudience({
        doc,
        selfId: 'guest',
        rosterIds: ['host', 'guest'],
        presenting: false,
        active: true,
        stageRef: { current: document.createElement('div') },
        camera: { fly: vi.fn(), cancelFlight },
        minZoom: 0.1,
      }),
    );
    expect(result.current.mode).toBe('follow');
    act(() => writeLive(doc, null));
    expect(cancelFlight).toHaveBeenCalledTimes(1);
  });

  it('keeps the camera where it is while the show frames nothing', () => {
    const { doc, fly, result } = setup();
    act(() => writeLive(doc, live({ page: 'main', frame: null, blank: true })));
    expect(result.current.mode).toBe('follow');
    expect(fly).not.toHaveBeenCalled();
    act(() => writeLive(doc, live({ page: 'main' })));
    expect(fly).toHaveBeenCalledTimes(1);
  });

  it("does not turn a screen already on the show's page, nor for an older presenter", () => {
    const { doc, fly, onPage } = setup();
    act(() => writeLive(doc, live({ page: 'main' })));
    act(() => writeLive(doc, live()));
    expect(onPage).not.toHaveBeenCalled();
    expect(fly).toHaveBeenCalled();
  });
});

function card(id: string, x: number, visibility?: 'private'): IdeaNote {
  return {
    id,
    x,
    y: 20,
    sectionId: 'a',
    title: `Card ${id}`,
    kind: 'idea',
    visibility,
  } as unknown as IdeaNote;
}

const sectionA = {
  id: 'a',
  x: 0,
  y: 0,
  width: 600,
  height: 300,
  title: 'Plan',
  label: '',
  description: '',
  collapsed: false,
} as unknown as IdeaSection;

describe('publishing a show', () => {
  const notes = [card('open', 20), card('secret', 300, 'private')];
  function present(enabled: boolean, deck: Deck = {}) {
    const doc = new Y.Doc();
    let updates = 0;
    doc.on('update', () => (updates += 1));
    const hook = renderHook(
      ({ deck: current }: { deck: Deck }) =>
        useIdeaBoardPresentation({
          notes,
          sections: [sectionA],
          sizeOf: () => ({ width: 100, height: 80 }),
          deck: current,
          page: 'p2',
          active: true,
          ready: true,
          stageRef: { current: null },
          viewportRef: { current: { x: 0, y: 0, zoom: 1 } },
          camera: { fly: () => {}, cancelFlight: () => {} },
          minZoom: 0.1,
          doc,
          live: { selfId: 'host', name: 'Ada', enabled },
          onStart: () => {},
        }),
      { initialProps: { deck } },
    );
    act(() => hook.result.current.start());
    return { doc, updates: () => updates, ...hook };
  }

  afterEach(() => {
    delete document.documentElement.dataset.boardPresenting;
  });

  it('publishes the page, and hides a shared slide zoomed into a private card', () => {
    const { doc, result } = present(true);
    expect(readLive(doc)).toMatchObject({ slideId: 'section:a', page: 'p2', blank: false });

    act(() => result.current.zoomInto('open'));
    expect(readLive(doc)).toMatchObject({ zoomed: true, frame: { x: 20, width: 100 } });

    act(() => result.current.zoomInto('secret'));
    expect(readLive(doc)).toMatchObject({
      title: 'Private slide',
      blank: true,
      spot: null,
      zoomed: false,
      frame: { x: 0, y: 0, width: 600, height: 300 },
    });
  });

  it('hides a shared slide framed on a private card', () => {
    const { doc } = present(true, { 'section:a': { focus: 'secret' } });
    expect(readLive(doc)).toMatchObject({
      blank: true,
      spot: null,
      frame: { x: 0, y: 0, width: 600, height: 300 },
    });
  });

  it('frames nothing for the room on a private first slide, then the last shared frame', () => {
    const doc = new Y.Doc();
    const hidden = { ...sectionA, id: 'p', x: 900, visibility: 'private' } as IdeaSection;
    const { result } = renderHook(() =>
      useIdeaBoardPresentation({
        notes,
        sections: [sectionA, hidden],
        sizeOf: () => ({ width: 100, height: 80 }),
        deck: {},
        page: 'p2',
        active: true,
        ready: true,
        stageRef: { current: null },
        viewportRef: { current: { x: 0, y: 0, zoom: 1 } },
        camera: { fly: () => {}, cancelFlight: () => {} },
        minZoom: 0.1,
        doc,
        live: { selfId: 'host', name: 'Ada', enabled: true },
        onStart: () => {},
      }),
    );
    act(() => result.current.start('section:p'));
    expect(readLive(doc)).toMatchObject({ slideId: 'private', blank: true, frame: null });

    const shared = result.current.slides.findIndex((slide) => slide.id === 'section:a');
    const hiddenAt = result.current.slides.findIndex((slide) => slide.id === 'section:p');
    act(() => result.current.go(shared));
    expect(readLive(doc)?.frame).toEqual({ x: 0, y: 0, width: 600, height: 300 });
    act(() => result.current.go(hiddenAt));
    expect(readLive(doc)).toMatchObject({
      slideId: 'private',
      frame: { x: 0, y: 0, width: 600, height: 300 },
    });
  });

  it('writes nothing to the room without publish access', () => {
    const { doc, result, updates } = present(false);
    act(() => result.current.zoomInto('open'));
    act(() => result.current.exit());
    expect(readLive(doc)).toBeNull();
    expect(updates()).toBe(0);
  });

  it('lets a later show take the room over, and the first neither writes over it nor clears it', () => {
    const doc = new Y.Doc();
    const presenter = (selfId: string, name: string, onTakenOver?: (who: string) => void) =>
      renderHook(() =>
        useIdeaBoardPresentation({
          notes,
          sections: [sectionA],
          sizeOf: () => ({ width: 100, height: 80 }),
          deck: {},
          page: 'p2',
          active: true,
          ready: true,
          stageRef: { current: null },
          viewportRef: { current: { x: 0, y: 0, zoom: 1 } },
          camera: { fly: () => {}, cancelFlight: () => {} },
          minZoom: 0.1,
          doc,
          live: { selfId, name, enabled: true },
          onStart: () => {},
          onTakenOver,
        }),
      );
    const taken = vi.fn();
    const first = presenter('host', 'Ada', taken);
    act(() => first.result.current.start());
    expect(readLive(doc)?.by).toBe('host');

    const second = presenter('guest', 'Bo');
    act(() => second.result.current.start());
    expect(readLive(doc)?.by).toBe('guest');
    expect(taken).toHaveBeenCalledWith('Bo');

    // The first presenter keeps going on its own screen: the room stays on the second's show.
    act(() => first.result.current.zoomInto('open'));
    expect(readLive(doc)).toMatchObject({ by: 'guest', zoomed: false });
    act(() => first.result.current.exit());
    expect(readLive(doc)?.by).toBe('guest');
    act(() => second.result.current.exit());
    expect(readLive(doc)).toBeNull();
  });
});

describe('isPrivateSlide', () => {
  const notes = [
    { id: 'n1', visibility: undefined },
    { id: 'n2', visibility: 'private' as const },
  ];
  const sections = [
    { id: 's1', visibility: 'host' as const },
    { id: 's2', visibility: undefined },
  ];

  it('flags slides of private or host-only cards and sections only', () => {
    expect(isPrivateSlide({ id: 'card:n2' }, notes, sections)).toBe(true);
    expect(isPrivateSlide({ id: 'section:s1' }, notes, sections)).toBe(true);
    expect(isPrivateSlide({ id: 'card:n1' }, notes, sections)).toBe(false);
    expect(isPrivateSlide({ id: 'section:s2' }, notes, sections)).toBe(false);
    expect(isPrivateSlide({ id: 'overview' }, notes, sections)).toBe(false);
    expect(isPrivateSlide({ id: 'view:v1' }, notes, sections)).toBe(false);
  });
});

describe('roomEyebrow', () => {
  it('drops counted captions only while this screen has private cards', () => {
    const overview = { kind: 'overview' as const, eyebrow: '3 sections · 15 cards' };
    expect(roomEyebrow(overview, false)).toBe('3 sections · 15 cards');
    expect(roomEyebrow(overview, true)).toBe('');
    expect(roomEyebrow({ kind: 'section', eyebrow: '4 cards' }, true)).toBe('');
    expect(roomEyebrow({ kind: 'section', eyebrow: 'Warm-up' }, true)).toBe('Warm-up');
    expect(roomEyebrow({ kind: 'card', eyebrow: 'Question' }, true)).toBe('Question');
  });
});
