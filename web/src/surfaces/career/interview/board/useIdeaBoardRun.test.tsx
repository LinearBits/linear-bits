/** @vitest-environment happy-dom */
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import * as Y from 'yjs';
import { YjsCollabProvider } from '@/surfaces/collaboration/collab/yjs/YjsCollabContext';
import type { BoardToolkitRequest } from './boardToolkitBridge';
import { addIdeaLink, addIdeaNote, readIdeaBoard } from './ideaBoardDocument';
import { resetPrivateLayers } from './ideaBoardPrivateLayer';
import { resetLocalIdeaBoard } from './localIdeaBoardDoc';
import { buildRunOrder, readIdeaBoardRun } from './ideaBoardRun';
import { useIdeaBoardDocument } from './useIdeaBoardDocument';
import { useIdeaBoardRun } from './useIdeaBoardRun';

// The real sort, watched: the idle bar must not pay for it on every render.
vi.mock('./ideaBoardRun', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./ideaBoardRun')>();
  return { ...actual, buildRunOrder: vi.fn(actual.buildRunOrder) };
});

const MINUTE = 60_000;

function mount(doc: Y.Doc, canEdit = true, mode: 'transport' | 'off' = 'transport') {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <YjsCollabProvider
      value={{
        doc,
        synced: true,
        mode,
        status: 'connected',
        retry: vi.fn(),
        mirrorSnapshots: vi.fn(),
        writeGraph: vi.fn(),
      }}
    >
      {children}
    </YjsCollabProvider>
  );
  return renderHook(
    () => {
      const board = useIdeaBoardDocument('Host', canEdit);
      return { board, run: useIdeaBoardRun(board) };
    },
    { wrapper },
  );
}

/** Intro → Problem → Wrap-up, laid out right-to-left so position alone would reverse it. */
function seedChain(doc: Y.Doc) {
  const wrap = addIdeaNote(doc, { x: 0, y: 0 }, 'Host', null, { title: 'Wrap-up' })!;
  const problem = addIdeaNote(doc, { x: 300, y: 0 }, 'Host', null, { title: 'Problem' })!;
  const intro = addIdeaNote(doc, { x: 600, y: 0 }, 'Host', null, { title: 'Intro' })!;
  addIdeaLink(doc, intro, problem);
  addIdeaLink(doc, problem, wrap);
  return { intro, problem, wrap };
}

function pass(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-10-20T10:00:00Z'));
});
afterEach(() => {
  vi.useRealTimers();
  resetPrivateLayers({ clear: true });
  resetLocalIdeaBoard();
});

describe('useIdeaBoardRun', () => {
  it('previews the flow order while idle without card states', () => {
    const doc = new Y.Doc();
    const { intro, problem, wrap } = seedChain(doc);
    const { result } = mount(doc);
    const { run } = result.current;
    expect(run.status).toBe('idle');
    expect(run.order).toEqual([intro, problem, wrap]);
    expect(run.index).toBe(-1);
    expect(run.runState(intro)).toBeNull();
    expect(run.orderOf(wrap)).toBe(3);
    expect(run.planMs).toBe(15 * MINUTE);
  });

  it('answers the idle count and membership without sorting the flow', () => {
    const doc = new Y.Doc();
    const { intro, wrap } = seedChain(doc);
    const { result } = mount(doc);
    const sort = vi.mocked(buildRunOrder);
    sort.mockClear();
    const { run } = result.current;
    expect(run.size).toBe(3);
    expect(run.inOrder(intro)).toBe(true);
    expect(run.inOrder('missing')).toBe(false);
    expect(sort).not.toHaveBeenCalled();
    // The preview order itself is built once, on first read.
    expect(run.order.at(-1)).toBe(wrap);
    expect(run.order).toHaveLength(3);
    expect(sort).toHaveBeenCalledTimes(1);
  });

  it('starts, auto-advances on the wall clock, and finishes', () => {
    const doc = new Y.Doc();
    const { intro, problem, wrap } = seedChain(doc);
    const { result } = mount(doc);
    act(() => result.current.run.start());

    let { run } = result.current;
    expect(run.status).toBe('running');
    expect(run.activeId).toBe(intro);
    expect(run.runState(intro)).toBe('active');
    expect(run.runState(problem)).toBe('queued');
    expect(run.orderOf(problem)).toBe(2);
    expect(run.remainingMs).toBe(5 * MINUTE);
    const introLink = result.current.board.links.find((link) => link.source === intro)!;
    expect([...run.activeLinkIds]).toEqual([introLink.id]);

    // Mid-step the board does not re-render (the run bar keeps its own clock);
    // live time is the measured elapsed plus the wall clock since.
    pass(MINUTE);
    run = result.current.run;
    expect(run.stepElapsedMs + (Date.now() - run.measuredAt)).toBe(MINUTE);

    pass(4 * MINUTE + 1_000);
    run = result.current.run;
    expect(run.activeId).toBe(problem);
    expect(run.index).toBe(1);
    expect([...run.doneIds]).toEqual([intro]);
    expect([...run.queuedIds]).toEqual([wrap]);
    // The editor committed the advance into the shared map.
    expect(readIdeaBoardRun(doc).activeId).toBe(problem);

    pass(10 * MINUTE);
    run = result.current.run;
    expect(run.status).toBe('finished');
    expect(run.activeId).toBeNull();
    expect(run.runState(wrap)).toBe('done');
    expect(readIdeaBoardRun(doc).status).toBe('finished');
  });

  it('keeps playing its own page while this screen shows another one', () => {
    const doc = new Y.Doc();
    const { intro, problem, wrap } = seedChain(doc);
    const { result } = mount(doc);
    act(() => result.current.run.start());
    act(() => {
      result.current.board.addPage();
    });
    act(() => {
      result.current.board.addNote({ x: 0, y: 0 }, null, { title: 'On page two' });
    });
    expect(result.current.board.notes.map((note) => note.title)).toEqual(['On page two']);

    pass(MINUTE);
    expect(readIdeaBoardRun(doc)).toMatchObject({ status: 'running', activeId: intro });
    expect(result.current.run.activeId).toBe(intro);

    pass(4 * MINUTE + 1_000);
    expect(readIdeaBoardRun(doc).activeId).toBe(problem);
    act(() => result.current.run.next());
    expect(readIdeaBoardRun(doc).activeId).toBe(wrap);
    act(() => result.current.run.next());
    expect(readIdeaBoardRun(doc).status).toBe('finished');
  });

  it("reads this page's cards for their minutes and a new run while another page's run plays", () => {
    const doc = new Y.Doc();
    const { intro } = seedChain(doc);
    const { result } = mount(doc);
    act(() => result.current.run.start());
    act(() => {
      result.current.board.addPage();
    });
    let first: string | undefined;
    let second: string | undefined;
    act(() => {
      first = result.current.board.addNote({ x: 0, y: 0 }, null, { title: 'Page two A' });
      second = result.current.board.addNote({ x: 400, y: 0 }, null, { title: 'Page two B' });
    });
    act(() => {
      result.current.board.addLink(first!, second!);
      result.current.run.setMinutes(first!, 7);
    });
    expect(result.current.run.activeId).toBe(intro);
    expect(result.current.run.minutesFor(first!)).toBe(7);

    // "Play from here" on this page starts a run here.
    act(() => result.current.run.start(first));
    expect(readIdeaBoardRun(doc)).toMatchObject({ status: 'running', activeId: first });
    expect(result.current.run.order).toEqual([first, second]);
  });

  it('pauses, resumes, steps and stops', () => {
    const doc = new Y.Doc();
    const { intro, problem, wrap } = seedChain(doc);
    const { result } = mount(doc);
    act(() => result.current.run.start());
    pass(2 * MINUTE);
    act(() => result.current.run.pause());
    expect(result.current.run.status).toBe('paused');
    pass(30 * MINUTE);
    expect(result.current.run.activeId).toBe(intro);
    expect(result.current.run.remainingMs).toBe(3 * MINUTE);

    act(() => result.current.run.toggle());
    expect(result.current.run.status).toBe('running');
    pass(MINUTE);
    const live = result.current.run;
    expect(live.stepMs - live.stepElapsedMs - (Date.now() - live.measuredAt)).toBe(2 * MINUTE);

    act(() => result.current.run.next());
    expect(result.current.run.activeId).toBe(problem);
    expect(result.current.run.remainingMs).toBe(5 * MINUTE);
    act(() => result.current.run.prev());
    expect(result.current.run.activeId).toBe(intro);
    act(() => result.current.run.prev());
    expect(result.current.run.activeId).toBe(intro);

    act(() => result.current.run.jump(wrap));
    expect(result.current.run.activeId).toBe(wrap);
    act(() => result.current.run.next());
    expect(result.current.run.status).toBe('finished');
    act(() => result.current.run.prev());
    expect(result.current.run.status).toBe('paused');
    expect(result.current.run.activeId).toBe(wrap);

    act(() => result.current.run.stop());
    expect(result.current.run.status).toBe('idle');
    expect(result.current.run.runState(intro)).toBeNull();
    expect(readIdeaBoardRun(doc)).toMatchObject({ status: 'idle', order: [], activeId: null });
  });

  it('steps twice when next fires twice before a re-render', () => {
    const doc = new Y.Doc();
    const { wrap } = seedChain(doc);
    const { result } = mount(doc);
    act(() => result.current.run.start());
    const { run } = result.current;
    act(() => {
      run.next();
      run.next();
    });
    expect(result.current.run.activeId).toBe(wrap);
  });

  it('skips muted cards and moves on when the card on stage is muted', () => {
    const doc = new Y.Doc();
    const { intro, problem, wrap } = seedChain(doc);
    const { result } = mount(doc);
    act(() => result.current.run.toggleMute(problem));
    expect(result.current.run.runState(problem)).toBe('muted');
    expect(result.current.run.order).toEqual([intro, wrap]);
    expect(readIdeaBoard(doc).notes.find((note) => note.id === problem)!.meta.muted).toBe(true);

    act(() => result.current.run.start());
    pass(5 * MINUTE + 1_000);
    expect(result.current.run.activeId).toBe(wrap);
    expect(result.current.run.index).toBe(1);

    // Muting the active card advances immediately; un-muting brings it back as done.
    act(() => result.current.run.toggleMute(wrap));
    expect(result.current.run.status).toBe('finished');
    act(() => result.current.run.toggleMute(problem));
    expect(result.current.run.runState(problem)).toBe('done');
    expect(result.current.run.mutedIds.has(wrap)).toBe(true);
  });

  it('uses per-card minutes over the board pace', () => {
    const doc = new Y.Doc();
    const { intro, problem } = seedChain(doc);
    const { result } = mount(doc);
    act(() => {
      result.current.run.setMinutes(intro, 2);
      result.current.run.setPace(3);
    });
    expect(result.current.run.minutesFor(intro)).toBe(2);
    expect(result.current.run.minutesFor(problem)).toBe(3);
    expect(result.current.run.paceMinutes).toBe(3);
    act(() => result.current.run.start());
    pass(2 * MINUTE + 500);
    expect(result.current.run.activeId).toBe(problem);
    act(() => result.current.run.setMinutes(intro, null));
    expect(result.current.run.minutesFor(intro)).toBe(3);
  });

  it('runs from a chosen card', () => {
    const doc = new Y.Doc();
    const { intro, problem, wrap } = seedChain(doc);
    const { result } = mount(doc);
    act(() => result.current.run.start(problem));
    expect(result.current.run.order).toEqual([problem, wrap]);
    expect(result.current.run.runState(intro)).toBeNull();
    // Jumping to a card outside the run restarts the run from it.
    act(() => result.current.run.stop());
    act(() => result.current.run.jump(wrap));
    expect(result.current.run.activeId).toBe(wrap);
    expect(result.current.run.status).toBe('running');
  });

  it('shares the run with read-only viewers, who cannot drive it', () => {
    const hostDoc = new Y.Doc();
    const guestDoc = new Y.Doc();
    hostDoc.on('update', (update: Uint8Array, origin: unknown) => {
      if (origin !== 'remote') Y.applyUpdate(guestDoc, update, 'remote');
    });
    guestDoc.on('update', (update: Uint8Array, origin: unknown) => {
      if (origin !== 'remote') Y.applyUpdate(hostDoc, update, 'remote');
    });
    const { intro, problem } = seedChain(hostDoc);
    const host = mount(hostDoc);
    const guest = mount(guestDoc, false);
    // A remote board is read-only for this viewer.
    expect(guest.result.current.board.canEdit).toBe(false);

    act(() => host.result.current.run.start());
    expect(guest.result.current.run.status).toBe('running');
    expect(guest.result.current.run.activeId).toBe(intro);

    act(() => guest.result.current.run.next());
    act(() => guest.result.current.run.stop());
    expect(host.result.current.run.activeId).toBe(intro);

    pass(5 * MINUTE + 1_000);
    expect(guest.result.current.run.activeId).toBe(problem);
    expect(guest.result.current.run.runState(intro)).toBe('done');
  });

  it('keeps private cards out of a room run and the Session Timer', () => {
    const doc = new Y.Doc();
    const { intro, problem, wrap } = seedChain(doc);
    const { result } = mount(doc);
    expect(result.current.board.isSolo).toBe(false);
    act(() => {
      result.current.board.updateNote(problem, { title: 'Candidate weak on DP' });
      expect(result.current.board.setVisibility({ notes: [problem] }, 'private')).toBe(true);
    });
    // Its links went private with it: the rest play by position.
    expect(result.current.run.order).toEqual([wrap, intro]);

    act(() => result.current.run.start());
    const stored = readIdeaBoardRun(doc);
    expect(stored.order).toEqual([wrap, intro]);
    expect(stored.activeId).toBe(wrap);

    const requests: BoardToolkitRequest[] = [];
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<{ request: BoardToolkitRequest; handled: boolean }>)
        .detail;
      detail.handled = true;
      requests.push(detail.request);
    };
    window.addEventListener('linear-pad:board-to-toolkit', listener);
    try {
      expect(result.current.run.syncToTimer()).toBe(true);
    } finally {
      window.removeEventListener('linear-pad:board-to-toolkit', listener);
    }
    expect(JSON.stringify(requests)).not.toMatch(/weak on DP/);
    expect(requests[0]!.intents[0]).toMatchObject({
      stages: [{ name: 'Wrap-up' }, { name: 'Intro' }],
    });
  });

  it('names a solo board’s private cards "Private step" in the Session Timer', () => {
    const { result } = mount(new Y.Doc(), true, 'off');
    expect(result.current.board.isSolo).toBe(true);
    act(() => {
      const id = result.current.board.addNote({ x: 0, y: 0 }, null, { title: 'Salary 180k' })!;
      result.current.board.addNote({ x: 300, y: 0 }, null, { title: 'Intro' });
      result.current.board.setVisibility({ notes: [id] }, 'private');
    });
    const requests: BoardToolkitRequest[] = [];
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<{ request: BoardToolkitRequest; handled: boolean }>)
        .detail;
      detail.handled = true;
      requests.push(detail.request);
    };
    window.addEventListener('linear-pad:board-to-toolkit', listener);
    try {
      expect(result.current.run.syncToTimer()).toBe(true);
    } finally {
      window.removeEventListener('linear-pad:board-to-toolkit', listener);
    }
    expect(requests[0]!.intents[0]).toMatchObject({
      stages: [{ name: 'Private step' }, { name: 'Intro' }],
    });
  });

  it('syncs the run order to the Session Timer as one stage per card', () => {
    const doc = new Y.Doc();
    const { intro } = seedChain(doc);
    const { result } = mount(doc);
    expect(result.current.run.syncToTimer()).toBe(false);

    const requests: BoardToolkitRequest[] = [];
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<{ request: BoardToolkitRequest; handled: boolean }>)
        .detail;
      detail.handled = true;
      requests.push(detail.request);
    };
    window.addEventListener('linear-pad:board-to-toolkit', listener);
    try {
      act(() => result.current.run.setMinutes(intro, 10));
      expect(result.current.run.syncToTimer()).toBe(true);
    } finally {
      window.removeEventListener('linear-pad:board-to-toolkit', listener);
    }
    expect(requests).toEqual([
      {
        open: 'timer',
        intents: [
          {
            type: 'timer-plan',
            stages: [
              { name: 'Intro', minutes: 10 },
              { name: 'Problem', minutes: 5 },
              { name: 'Wrap-up', minutes: 5 },
            ],
          },
        ],
      },
    ]);
  });
});
