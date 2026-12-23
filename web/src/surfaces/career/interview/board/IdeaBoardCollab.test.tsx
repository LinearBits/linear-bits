/** @vitest-environment happy-dom */
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { StrictMode, useState, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import * as Y from 'yjs';
import {
  CanvasCollabContext,
  CanvasPresenceContext,
  type CanvasCollabApi,
  type CanvasPresenceApi,
} from '@/surfaces/collaboration/collab/canvasCollabContext';
import type { PeerPresence } from '@/surfaces/collaboration/collab/state/collabTypes';
import { IdeaBoardCollabOverlay, IdeaBoardPeerLayer } from './IdeaBoardCollab';
import { IdeaBoardFollowBridge, setBoardSpotlight, useBoardSpotlight } from './IdeaBoardPresence';
import {
  COMMENTS_FULL_NOTICE,
  REVEAL_CARD_COMMENTS_EVENT,
  addThread,
  commentsMap,
  readAllComments,
  readComments,
  replyThread,
  requestCardComments,
} from './ideaBoardComments';
import { addIdeaNote, ideaBoardMaps } from './ideaBoardDocument';
import { writeLive } from './ideaBoardPresentLive';
import { closeToolPanels, setSessionPanelOpen } from './boardToolRail';

vi.mock('./ideaBoardComments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./ideaBoardComments')>();
  return { ...actual, readAllComments: vi.fn(actual.readAllComments) };
});

const SELF = { id: 'me', name: 'Mo', role: 'host' as const };
const ADA = { id: 'ada', name: 'Ada', role: 'player' as const };

function peer(patch: Partial<PeerPresence> = {}): PeerPresence {
  return {
    id: 'ada',
    name: 'Ada',
    color: '#e5484d',
    selection: [],
    drags: {},
    lastSeen: 1,
    ...patch,
  };
}

function collabApi(patch: Partial<CanvasCollabApi> = {}): CanvasCollabApi {
  return {
    isCollaborating: true,
    isHost: true,
    self: SELF,
    players: [SELF, ADA],
    spectators: [],
    session: {},
    broadcastViewport: vi.fn(),
    broadcastEditing: vi.fn(),
    broadcastChat: vi.fn(),
    broadcastReaction: vi.fn(),
    broadcastSummon: vi.fn(),
    ...patch,
  } as unknown as CanvasCollabApi;
}

function presenceApi(patch: Partial<CanvasPresenceApi> = {}): CanvasPresenceApi {
  return {
    peers: [peer()],
    pings: [],
    followId: null,
    setFollowId: vi.fn(),
    broadcastPing: vi.fn(),
    reactions: [],
    summonedBy: null,
    ...patch,
  };
}

function Providers({
  collab,
  presence,
  children,
}: {
  collab: CanvasCollabApi;
  presence: CanvasPresenceApi;
  children: ReactNode;
}) {
  const [runtime] = useState(() => createTestRuntime());
  return (
    <RuntimeProvider runtime={runtime}>
      <CanvasCollabContext.Provider value={collab}>
        <CanvasPresenceContext.Provider value={presence}>{children}</CanvasPresenceContext.Provider>
      </CanvasCollabContext.Provider>
    </RuntimeProvider>
  );
}

function overlay(
  props: Partial<Parameters<typeof IdeaBoardCollabOverlay>[0]> = {},
  collab = collabApi(),
  presence = presenceApi(),
) {
  const all = {
    active: true,
    presenting: false,
    doc: new Y.Doc(),
    canComment: true,
    pointerWorld: () => ({ x: 40, y: 50 }),
    centerWorld: () => ({ x: 0, y: 0 }),
    editingCard: null,
    onLockedOut: vi.fn(),
    notify: vi.fn(),
    titleOf: (id: string) => `Card ${id}`,
    revealCard: vi.fn(),
    ...props,
  };
  const view = render(
    <Providers collab={collab} presence={presence}>
      <IdeaBoardCollabOverlay {...all} />
    </Providers>,
  );
  return { ...view, props: all, collab, presence };
}

afterEach(() => {
  act(() => {
    setBoardSpotlight(false);
    closeToolPanels();
  });
});

describe('IdeaBoardCollabOverlay', () => {
  it('follows a teammate from their avatar and shows who is followed', () => {
    const presence = presenceApi();
    overlay({}, collabApi(), presence);
    fireEvent.click(screen.getByRole('button', { name: /Follow Ada/ }));
    expect(presence.setFollowId).toHaveBeenCalledWith('ada');
  });

  it('frames the screen and offers Stop while following', () => {
    const presence = presenceApi({ followId: 'ada' });
    overlay({}, collabApi(), presence);
    expect(screen.getByRole('status').textContent).toContain('Following Ada');
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(presence.setFollowId).toHaveBeenCalledWith(null);
  });

  it('keeps a guest on the host while the host leads, with no Stop', () => {
    const HOST = { id: 'ada', name: 'Ada', role: 'host' as const };
    const GUEST = { id: 'me', name: 'Mo', role: 'player' as const };
    const presence = presenceApi({ followId: 'ada' });
    overlay(
      {},
      collabApi({
        isHost: false,
        self: GUEST,
        players: [HOST, GUEST],
        session: { kind: 'interview', interviewRuntime: { hostFollow: true } } as never,
      }),
      presence,
    );
    expect(screen.getByRole('status').textContent).toContain('Ada is leading');
    expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Ada \(host\) is leading/ }));
    expect(presence.setFollowId).not.toHaveBeenCalled();
  });

  it('steps the follow banner aside while someone else presents', () => {
    const doc = new Y.Doc();
    writeLive(doc, {
      by: 'ada',
      name: 'Ada',
      show: 's1',
      slideId: 'overview',
      index: 0,
      total: 3,
      title: 'Plan',
      eyebrow: '',
      frame: { x: 0, y: 0, width: 400, height: 300 },
      spot: null,
      zoomed: false,
      blank: false,
    });
    overlay({ doc }, collabApi(), presenceApi({ followId: 'ada' }));
    expect(screen.queryByText('Following Ada')).toBeNull();
  });

  it('points to Comment only for someone who may comment', () => {
    overlay({ canComment: false });
    fireEvent.click(screen.getByRole('button', { name: /^Comments, 0 open/ }));
    expect(screen.getByText('No open comments.')).toBeTruthy();
    expect(screen.queryByText(/Right-click a card/)).toBeNull();
  });

  it('says when a follow comes from a spotlight', () => {
    overlay({}, collabApi(), presenceApi({ followId: 'ada', summonedBy: 'ada' }));
    expect(screen.getByRole('status').textContent).toContain('Ada is spotlighting');
  });

  it('turns the spotlight on and off', () => {
    overlay();
    fireEvent.click(screen.getByRole('button', { name: 'Spotlight me' }));
    expect(screen.getByRole('status').textContent).toContain('Spotlight on');
    fireEvent.click(screen.getByRole('button', { name: 'Stop spotlight' }));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('keeps extra teammates reachable from the compact roster', () => {
    const collab = collabApi({
      players: [
        SELF,
        ADA,
        { id: 'bo', name: 'Bo', role: 'player' },
        { id: 'cy', name: 'Cy', role: 'player' },
      ],
    });
    const presence = presenceApi();
    overlay({}, collab, presence);
    expect(screen.getByRole('button', { name: /Follow Ada/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Follow Bo/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Follow Cy/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '1 more people' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Follow Cy' }));
    expect(presence.setFollowId).toHaveBeenCalledWith('cy');
    expect(screen.queryByRole('menu', { name: 'More people' })).toBeNull();
  });

  it('closes the people menu and reactions tray on Escape or an outside press', () => {
    const collab = collabApi({
      players: [
        SELF,
        ADA,
        { id: 'bo', name: 'Bo', role: 'player' },
        { id: 'cy', name: 'Cy', role: 'player' },
      ],
    });
    overlay({}, collab);
    const more = screen.getByRole('button', { name: '1 more people' });
    fireEvent.click(more);
    const menu = screen.getByRole('menu', { name: 'More people' });
    expect(document.activeElement).toBe(within(menu).getByRole('menuitem', { name: 'Follow Cy' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('menu', { name: 'More people' })).toBeNull();
    expect(document.activeElement).toBe(more);

    fireEvent.click(screen.getByRole('button', { name: 'Reactions' }));
    const tray = screen.getByRole('menu', { name: 'Reactions and tools' });
    fireEvent.keyDown(tray, { key: '2' });
    expect(collab.broadcastReaction).toHaveBeenCalledWith('🎉', 40, 50);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('menu', { name: 'Reactions and tools' })).toBeNull();
  });

  it('announces the card being typed in and leaves it when a teammate already holds it', () => {
    const collab = collabApi();
    const notify = vi.fn();
    const onLockedOut = vi.fn();
    overlay(
      { editingCard: 'n1', notify, onLockedOut },
      collab,
      presenceApi({ peers: [peer({ editing: { id: 'n1', at: Date.now() } })] }),
    );
    expect(onLockedOut).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith(expect.stringContaining('Ada is editing “Card n1”'));
  });

  it('keeps editing a free card and tells the room', () => {
    const collab = collabApi();
    const onLockedOut = vi.fn();
    overlay({ editingCard: 'n2', onLockedOut }, collab);
    expect(onLockedOut).not.toHaveBeenCalled();
    expect(collab.broadcastEditing).toHaveBeenCalledWith('n2');
  });

  it('opens cursor chat with T and sends what is typed', () => {
    const collab = collabApi();
    overlay({}, collab);
    fireEvent.keyDown(window, { key: 't' });
    const input = screen.getByRole('textbox', { name: 'Cursor chat' });
    // Pinned to the pointer's world point through the stage's camera variables.
    expect(input.parentElement!.getAttribute('style')).toContain(
      'calc(40px * var(--view-zoom, 1) + var(--grid-x, 0px))',
    );
    fireEvent.change(input, { target: { value: 'over here' } });
    expect(collab.broadcastChat).toHaveBeenCalledWith('over here');
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(collab.broadcastChat).toHaveBeenLastCalledWith('');
    expect(screen.queryByRole('textbox', { name: 'Cursor chat' })).toBeNull();
  });

  it('sends a closed cursor chat line once and clears it once (StrictMode)', () => {
    vi.useFakeTimers();
    try {
      const collab = collabApi();
      const { props } = overlay({}, collab);
      const view = render(
        <StrictMode>
          <Providers collab={collab} presence={presenceApi()}>
            <IdeaBoardCollabOverlay {...props} />
          </Providers>
        </StrictMode>,
      );
      fireEvent.click(within(view.container).getByRole('button', { name: 'Cursor chat' }));
      const input = within(view.container).getByRole('textbox', { name: 'Cursor chat' });
      fireEvent.change(input, { target: { value: 'hi' } });
      const send = collab.broadcastChat as ReturnType<typeof vi.fn>;
      send.mockClear();
      fireEvent.keyDown(input, { key: 'Enter' });
      expect(send.mock.calls).toEqual([['hi']]);
      act(() => {
        vi.advanceTimersByTime(10_000);
      });
      expect(send.mock.calls).toEqual([['hi'], ['']]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('cancels cursor chat from the toolbar without sending the draft again', () => {
    const collab = collabApi();
    overlay({}, collab);
    fireEvent.click(screen.getByRole('button', { name: 'Cursor chat' }));
    const input = screen.getByRole('textbox', { name: 'Cursor chat' });
    fireEvent.change(input, { target: { value: 'draft' } });
    const toggle = screen.getByRole('button', { name: 'Cursor chat' });
    fireEvent.mouseDown(toggle);
    fireEvent.blur(input);
    fireEvent.click(toggle);
    expect(screen.queryByRole('textbox', { name: 'Cursor chat' })).toBeNull();
    expect(collab.broadcastChat).toHaveBeenLastCalledWith('');
  });

  it('keeps the comments panel open when a tool panel was already open', () => {
    act(() => setSessionPanelOpen(true));
    overlay();
    fireEvent.click(screen.getByRole('button', { name: /^Comments, 0 open/ }));
    expect(screen.getByRole('region', { name: 'Comments' })).toBeTruthy();
  });

  it('closes comments when the session panel opens afterward', () => {
    overlay();
    fireEvent.click(screen.getByRole('button', { name: /^Comments, 0 open/ }));
    expect(screen.getByRole('region', { name: 'Comments' })).toBeTruthy();
    act(() => setSessionPanelOpen(true));
    expect(screen.queryByRole('region', { name: 'Comments' })).toBeNull();
  });

  it('keeps cursor chat off while the host hides cursors', () => {
    const collab = collabApi({
      session: { interviewRuntime: { boardShare: { presence: false } } },
    } as unknown as Partial<CanvasCollabApi>);
    overlay({}, collab);
    fireEvent.keyDown(window, { key: 't' });
    expect(screen.queryByRole('textbox', { name: 'Cursor chat' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Cursor chat' })).toHaveProperty('disabled', true);
    expect(collab.broadcastChat).not.toHaveBeenCalled();
  });

  it('sends a reaction at the pointer', () => {
    const collab = collabApi();
    overlay({}, collab);
    fireEvent.click(screen.getByRole('button', { name: 'Reactions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'React 🎉' }));
    expect(collab.broadcastReaction).toHaveBeenCalledWith('🎉', 40, 50);
  });

  it('comments on a card with an @mention picked from the roster', () => {
    const doc = new Y.Doc();
    overlay({ doc });
    act(() => requestCardComments('n1'));
    const panel = screen.getByRole('region', { name: 'Comments' });
    const box = within(panel).getByRole('textbox', { name: 'Comment on this card' });
    fireEvent.change(box, { target: { value: 'Can @A', selectionStart: 6 } });
    fireEvent.click(within(panel).getByRole('button', { name: /Ada/ }));
    expect((box as HTMLTextAreaElement).value).toBe('Can @Ada ');
    fireEvent.change(box, { target: { value: 'Can @Ada check this?', selectionStart: 20 } });
    fireEvent.keyDown(box, { key: 'Enter' });
    const [thread] = readComments(doc);
    expect(thread).toMatchObject({ noteId: 'n1', authorId: 'me', mentions: ['ada'] });
    expect(within(panel).getByText('@Ada').tagName).toBe('MARK');
  });

  it('a comment on a private card stays in the local layer', () => {
    const doc = new Y.Doc();
    const localDoc = new Y.Doc();
    addIdeaNote(localDoc, { x: 0, y: 0 }, 'Mo', null, { title: 'Mine' });
    const [privateId] = [...ideaBoardMaps(localDoc).notes.keys()];
    const notify = vi.fn();
    overlay({ doc, localDoc, notify });
    act(() => requestCardComments(privateId!));
    const panel = screen.getByRole('region', { name: 'Comments' });
    const box = within(panel).getByRole('textbox', { name: 'Comment on this card' });
    fireEvent.change(box, { target: { value: 'only for me', selectionStart: 11 } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(readComments(doc)).toEqual([]);
    expect(readComments(localDoc)).toMatchObject([{ noteId: privateId, text: 'only for me' }]);
    expect(notify).toHaveBeenCalledWith('Private comment added');
  });

  it('makes room from deleted cards’ threads at the cap, and says so when there is none', () => {
    const doc = new Y.Doc();
    const card = addIdeaNote(doc, { x: 0, y: 0 }, 'Mo', null, { title: 'Live' })!;
    for (let i = 0; i < 399; i++) addThread(doc, `gone-${i}`, 'old', { id: 'ada', name: 'Ada' });
    addThread(doc, card, 'first', { id: 'ada', name: 'Ada' });
    const notify = vi.fn();
    overlay({ doc, notify });
    act(() => requestCardComments(card));
    const panel = screen.getByRole('region', { name: 'Comments' });
    const post = (text: string) => {
      const box = within(panel).getByRole('textbox', { name: 'Comment on this card' });
      fireEvent.change(box, { target: { value: text, selectionStart: text.length } });
      fireEvent.keyDown(box, { key: 'Enter' });
    };
    post('lands after pruning');
    expect(notify).toHaveBeenLastCalledWith('Comment added');
    expect(readComments(doc).map((thread) => thread.text)).toEqual([
      'first',
      'lands after pruning',
    ]);
    // A board full of live threads refuses, out loud.
    act(() => {
      for (let i = 0; i < 398; i++) addThread(doc, card, `live ${i}`, { id: 'ada', name: 'Ada' });
    });
    post('one too many');
    expect(notify).toHaveBeenLastCalledWith(COMMENTS_FULL_NOTICE);
  });

  it('shows a thread with a peer’s out-of-range timestamp instead of crashing', () => {
    const doc = new Y.Doc();
    const id = addThread(doc, 'n1', 'from the future', { id: 'ada', name: 'Ada' })!;
    (commentsMap(doc).get(id) as Y.Map<unknown>).set('at', 1e20);
    overlay({ doc });
    act(() => requestCardComments('n1'));
    const panel = screen.getByRole('region', { name: 'Comments' });
    expect(within(panel).getByText('from the future')).toBeTruthy();
  });

  it('leaves out threads on cards this screen does not show', () => {
    const doc = new Y.Doc();
    addThread(doc, 'shown', 'visible remark', { id: 'ada', name: 'Ada' });
    addThread(doc, 'hidden', 'interviewer remark', { id: 'ada', name: 'Ada' });
    overlay({ doc, cardIds: new Set(['shown']) });
    act(() => {
      window.dispatchEvent(new CustomEvent(REVEAL_CARD_COMMENTS_EVENT, { detail: {} }));
    });
    const panel = screen.getByRole('region', { name: 'Comments' });
    expect(within(panel).getByText('visible remark')).toBeTruthy();
    expect(within(panel).queryByText('interviewer remark')).toBeNull();
  });

  it('an open comments panel does not re-render on a teammate’s cursor frame', () => {
    const doc = new Y.Doc();
    addThread(doc, 'n1', 'first remark', { id: 'ada', name: 'Ada' });
    const titleOf = vi.fn((id: string) => `Card ${id}`);
    const collab = collabApi();
    const all = {
      active: true,
      presenting: false,
      doc,
      canComment: true,
      pointerWorld: () => ({ x: 40, y: 50 }),
      centerWorld: () => ({ x: 0, y: 0 }),
      editingCard: null,
      onLockedOut: vi.fn(),
      notify: vi.fn(),
      titleOf,
      revealCard: vi.fn(),
    };
    const view = render(
      <Providers collab={collab} presence={presenceApi()}>
        <IdeaBoardCollabOverlay {...all} />
      </Providers>,
    );
    act(() => {
      window.dispatchEvent(new CustomEvent(REVEAL_CARD_COMMENTS_EVENT, { detail: {} }));
    });
    expect(screen.getByText('first remark')).toBeTruthy();
    const calls = titleOf.mock.calls.length;
    // A presence flush: same roster, the peer's cursor moved.
    view.rerender(
      <Providers
        collab={collab}
        presence={presenceApi({ peers: [peer({ cursor: { x: 9, y: 9 } })] })}
      >
        <IdeaBoardCollabOverlay {...all} />
      </Providers>,
    );
    expect(titleOf.mock.calls.length).toBe(calls);
    // A rename does reach the panel.
    view.rerender(
      <Providers collab={collab} presence={presenceApi({ peers: [peer({ name: 'Ada L' })] })}>
        <IdeaBoardCollabOverlay {...all} />
      </Providers>,
    );
    expect(screen.getByText('first remark')).toBeTruthy();
  });

  it('tells me when someone mentions me', () => {
    const doc = new Y.Doc();
    const notify = vi.fn();
    overlay({ doc, notify });
    act(() => {
      addThread(doc, 'n1', 'hey @Mo', { id: 'ada', name: 'Ada' }, [{ id: 'me', name: 'Mo' }]);
    });
    expect(notify).toHaveBeenCalledWith('Ada mentioned you on “Card n1”');
  });

  it('asks twice before deleting a thread others replied to', () => {
    const doc = new Y.Doc();
    const id = addThread(doc, 'n1', 'mine', { id: 'me', name: 'Mo' })!;
    replyThread(doc, id, 'their reply', { id: 'ada', name: 'Ada' });
    overlay({ doc });
    act(() => {
      window.dispatchEvent(new CustomEvent(REVEAL_CARD_COMMENTS_EVENT, { detail: {} }));
    });
    fireEvent.click(screen.getByRole('button', { name: 'Delete thread' }));
    expect(readComments(doc)).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /Delete thread and 1 replies/ }));
    expect(readComments(doc)).toHaveLength(0);
  });

  it('does not replay old mentions when I join the room or the board changes', () => {
    const doc = new Y.Doc();
    addThread(doc, 'n1', 'hey @Mo', { id: 'ada', name: 'Ada' }, [{ id: 'me', name: 'Mo' }]);
    const notify = vi.fn();
    const view = overlay({ doc, notify }, collabApi({ self: { ...SELF, id: '' } }));
    const rerender = (props: Record<string, unknown>) =>
      view.rerender(
        <Providers collab={collabApi()} presence={presenceApi()}>
          <IdeaBoardCollabOverlay {...view.props} {...props} />
        </Providers>,
      );
    rerender({});
    const next = new Y.Doc();
    addThread(next, 'n2', 'see @Mo', { id: 'ada', name: 'Ada' }, [{ id: 'me', name: 'Mo' }]);
    rerender({ doc: next });
    expect(notify).not.toHaveBeenCalled();
    act(() => {
      addThread(next, 'n3', 'and @Mo', { id: 'ada', name: 'Ada' }, [{ id: 'me', name: 'Mo' }]);
    });
    expect(notify).toHaveBeenCalledWith('Ada mentioned you on “Card n3”');
  });
});

describe('IdeaBoardPeerLayer', () => {
  it('draws cursor chat, typing marks and comment pins', () => {
    const doc = new Y.Doc();
    addThread(doc, 'n1', 'Open question', { id: 'me', name: 'Mo' });
    const rects = new Map([['n1', { x: 10, y: 20, width: 200, height: 100 }]]);
    const { container } = render(
      <Providers
        collab={collabApi()}
        presence={presenceApi({
          peers: [
            peer({
              cursor: { x: 5, y: 5 },
              chat: { text: 'look', at: 1 },
              editing: { id: 'n1', at: 1 },
            }),
          ],
        })}
      >
        <IdeaBoardPeerLayer rects={rects} doc={doc} live />
      </Providers>,
    );
    expect(container.querySelector('.idea-collab__chat-bubble')?.textContent).toBe('look');
    expect(container.querySelector('.idea-collab__mark')?.textContent).toBe('Ada is typing…');
    const pin = screen.getByRole('button', { name: '1 open comment on this card' });
    // The offset rides `translate`, so the counter-zoom `scale` cannot scale it.
    expect(pin.style.translate).toBe('210px 20px');
    expect(pin.style.transform).toBe('');
  });

  it('reads the threads once per change for the pins and the comments panel together', () => {
    const doc = new Y.Doc();
    addThread(doc, 'n1', 'First', { id: 'me', name: 'Mo' });
    const rects = new Map([['n1', { x: 10, y: 20, width: 200, height: 100 }]]);
    render(
      <Providers collab={collabApi()} presence={presenceApi({ peers: [] })}>
        <IdeaBoardPeerLayer rects={rects} doc={doc} live />
        <IdeaBoardCollabOverlay
          active
          presenting={false}
          doc={doc}
          canComment
          pointerWorld={() => ({ x: 0, y: 0 })}
          centerWorld={() => ({ x: 0, y: 0 })}
          editingCard={null}
          onLockedOut={vi.fn()}
          notify={vi.fn()}
          titleOf={(id) => `Card ${id}`}
          revealCard={vi.fn()}
        />
      </Providers>,
    );
    vi.mocked(readAllComments).mockClear();
    act(() => {
      addThread(doc, 'n1', 'Second', { id: 'me', name: 'Mo' });
    });
    expect(readAllComments).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: '2 open comments on this card' })).toBeTruthy();
  });

  it('times a peer’s laser by when it arrived, not the sender’s clock, and fades it', () => {
    vi.useFakeTimers();
    const received = Date.now();
    // The sender's clock runs an hour behind this browser's.
    const sent = received - 3_600_000;
    const laser = {
      points: [
        { x: 0, y: 0, t: sent - 100 },
        { x: 20, y: 10, t: sent },
      ],
      at: received,
    };
    const { container } = render(
      <Providers collab={collabApi()} presence={presenceApi({ peers: [peer({ laser })] })}>
        <IdeaBoardPeerLayer rects={new Map()} doc={new Y.Doc()} live />
      </Providers>,
    );
    expect(container.querySelector('.idea-collab__laser-beam')).not.toBeNull();
    act(() => vi.advanceTimersByTime(1500));
    expect(container.querySelector('.idea-collab__laser-beam')).toBeNull();
    vi.useRealTimers();
  });
});

describe('IdeaBoardFollowBridge', () => {
  it('a wheel on the board ends a follow; scrolling inside a tool does not', () => {
    const stage = document.createElement('div');
    const tool = document.createElement('div');
    tool.className = 'idea-tool';
    stage.appendChild(tool);
    document.body.appendChild(stage);
    stage.getBoundingClientRect = () => ({ width: 800, height: 600 }) as DOMRect;
    const presence = presenceApi({
      followId: 'ada',
      peers: [peer({ viewport: { x: 0, y: 0, zoom: 1 } })],
    });
    const setViewport = vi.fn();
    render(
      <Providers collab={collabApi({ isHost: true })} presence={presence}>
        <IdeaBoardFollowBridge
          active
          viewport={{ x: 0, y: 0, zoom: 1 }}
          stageRef={{ current: stage }}
          setViewport={setViewport}
        />
      </Providers>,
    );
    expect(setViewport).toHaveBeenCalledWith({ zoom: 1, x: 400, y: 300 });
    fireEvent.wheel(tool);
    expect(presence.setFollowId).not.toHaveBeenCalledWith(null);
    fireEvent.wheel(stage);
    expect(presence.setFollowId).toHaveBeenCalledWith(null);
    stage.remove();
  });

  it('a camera key (next card, a pinned card, fit) ends a follow', () => {
    const stage = document.createElement('div');
    document.body.appendChild(stage);
    stage.getBoundingClientRect = () => ({ width: 800, height: 600 }) as DOMRect;
    for (const key of [{ key: '.' }, { key: '3' }, { key: '0', metaKey: true }]) {
      const presence = presenceApi({
        followId: 'ada',
        peers: [peer({ viewport: { x: 0, y: 0, zoom: 1 } })],
      });
      const view = render(
        <Providers collab={collabApi({ isHost: true })} presence={presence}>
          <IdeaBoardFollowBridge
            active
            viewport={{ x: 0, y: 0, zoom: 1 }}
            stageRef={{ current: stage }}
            setViewport={vi.fn()}
          />
        </Providers>,
      );
      fireEvent.keyDown(document.body, key);
      expect(presence.setFollowId).toHaveBeenCalledWith(null);
      view.unmount();
    }
    stage.remove();
  });

  it('brings a guest back to the host while the host leads', () => {
    const stage = document.createElement('div');
    stage.getBoundingClientRect = () => ({ width: 800, height: 600 }) as DOMRect;
    const HOST = { id: 'ada', name: 'Ada', role: 'host' as const };
    const GUEST = { id: 'me', name: 'Mo', role: 'player' as const };
    const presence = presenceApi({ followId: 'grace' });
    render(
      <Providers
        collab={collabApi({
          isHost: false,
          self: GUEST,
          players: [HOST, GUEST],
          session: { kind: 'interview', interviewRuntime: { hostFollow: true } } as never,
        })}
        presence={presence}
      >
        <IdeaBoardFollowBridge
          active
          viewport={{ x: 0, y: 0, zoom: 1 }}
          stageRef={{ current: stage }}
          setViewport={vi.fn()}
        />
      </Providers>,
    );
    expect(presence.setFollowId).toHaveBeenCalledWith('ada');
  });

  it('shares the visible world size with the viewport', () => {
    const stage = document.createElement('div');
    stage.getBoundingClientRect = () => ({ width: 800, height: 600 }) as DOMRect;
    const collab = collabApi();
    render(
      <Providers collab={collab} presence={presenceApi()}>
        <IdeaBoardFollowBridge
          active
          viewport={{ x: 0, y: 0, zoom: 2 }}
          stageRef={{ current: stage }}
          setViewport={vi.fn()}
        />
      </Providers>,
    );
    expect(collab.broadcastViewport).toHaveBeenCalledWith({
      x: 200,
      y: 150,
      zoom: 2,
      w: 400,
      h: 300,
    });
  });

  it('with cursors hidden, shares this view only while spotlighting', () => {
    const stage = document.createElement('div');
    stage.getBoundingClientRect = () => ({ width: 800, height: 600 }) as DOMRect;
    const collab = collabApi({
      isHost: false,
      session: { interviewRuntime: { boardShare: { presence: false } } },
    } as unknown as Partial<CanvasCollabApi>);
    const runtime = createTestRuntime();
    render(
      <RuntimeProvider runtime={runtime}>
        <CanvasCollabContext.Provider value={collab}>
          <CanvasPresenceContext.Provider value={presenceApi()}>
            <IdeaBoardFollowBridge
              active
              viewport={{ x: 0, y: 0, zoom: 1 }}
              stageRef={{ current: stage }}
              setViewport={vi.fn()}
            />
          </CanvasPresenceContext.Provider>
        </CanvasCollabContext.Provider>
      </RuntimeProvider>,
    );
    expect(collab.broadcastViewport).not.toHaveBeenCalled();
    act(() => setBoardSpotlight(true, runtime));
    expect(collab.broadcastViewport).toHaveBeenCalled();
  });

  it('tells the room when this screen spotlights', () => {
    const runtime = createTestRuntime();
    const collab = collabApi();
    render(
      <RuntimeProvider runtime={runtime}>
        <CanvasCollabContext.Provider value={collab}>
          <CanvasPresenceContext.Provider value={presenceApi()}>
            <IdeaBoardFollowBridge
              active
              viewport={{ x: 0, y: 0, zoom: 1 }}
              stageRef={{ current: null }}
              setViewport={vi.fn()}
            />
          </CanvasPresenceContext.Provider>
        </CanvasCollabContext.Provider>
      </RuntimeProvider>,
    );
    act(() => setBoardSpotlight(true, runtime));
    expect(collab.broadcastSummon).toHaveBeenCalledWith(true);
    act(() => setBoardSpotlight(false, runtime));
    expect(collab.broadcastSummon).toHaveBeenLastCalledWith(false);
  });

  it('leaves the spotlight with the board, so the next board starts without it', () => {
    const view = render(
      <Providers collab={collabApi()} presence={presenceApi()}>
        <IdeaBoardFollowBridge
          active
          viewport={{ x: 0, y: 0, zoom: 1 }}
          stageRef={{ current: null }}
          setViewport={vi.fn()}
        />
      </Providers>,
    );
    act(() => setBoardSpotlight(true));
    view.unmount();
    let on = true;
    function Probe() {
      on = useBoardSpotlight();
      return null;
    }
    render(<Probe />);
    expect(on).toBe(false);
  });

  it('hides Spotlight me from non-host guests and clears any lingering spotlight', () => {
    const doc = new Y.Doc();
    act(() => setBoardSpotlight(true));
    const guestCollab = collabApi({
      isHost: false,
      self: { id: 'c2', pid: 'p_ada', name: 'Ada', role: 'player' },
      players: [
        { id: 'c1', pid: 'p_mo', name: 'Mo', role: 'host' },
        { id: 'c2', pid: 'p_ada', name: 'Ada', role: 'player' },
      ],
    });
    overlay({ doc }, guestCollab, presenceApi({ peers: [peer({ id: 'c1', name: 'Mo' })] }));
    expect(screen.queryByRole('button', { name: /Spotlight me/i })).toBeNull();
    let on = true;
    function Probe() {
      on = useBoardSpotlight();
      return null;
    }
    render(<Probe />);
    expect(on).toBe(false);
    doc.destroy();
  });

  it('keys comment authorship by durable pid so reconnecting with a new socket id preserves edit/delete rights', () => {
    const doc = new Y.Doc();
    const noteId = addIdeaNote(doc, { x: 0, y: 0 }, 'Ada', null, { title: 'Card' })!;
    addThread(doc, noteId, 'Durable comment', { id: 'p_ada', name: 'Ada' });

    const reconnectedGuest = collabApi({
      isHost: false,
      self: { id: 'socket-99', pid: 'p_ada', name: 'Ada', role: 'player' },
      players: [
        { id: 'c1', pid: 'p_mo', name: 'Mo', role: 'host' },
        { id: 'socket-99', pid: 'p_ada', name: 'Ada', role: 'player' },
      ],
    });
    overlay({ doc }, reconnectedGuest);
    act(() => {
      window.dispatchEvent(new CustomEvent(REVEAL_CARD_COMMENTS_EVENT, { detail: {} }));
    });
    expect(screen.getByText('Durable comment')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Delete thread' }));
    expect(readComments(doc)).toEqual([]);
    doc.destroy();
  });

  it('highlights @mentions whose names contain regex metacharacters cleanly', () => {
    const doc = new Y.Doc();
    const noteId = addIdeaNote(doc, { x: 0, y: 0 }, 'Ada', null, { title: 'Card' })!;
    addThread(doc, noteId, 'cc @A.B+C please check', { id: 'p_ada', name: 'Ada' });
    const collab = collabApi({
      isHost: true,
      self: { id: 'c1', pid: 'p_ada', name: 'Ada', role: 'host' },
      players: [
        { id: 'c1', pid: 'p_ada', name: 'Ada', role: 'host' },
        { id: 'c2', pid: 'p_abc', name: 'A.B+C', role: 'player' },
      ],
    });
    overlay({ doc }, collab);
    act(() => {
      window.dispatchEvent(new CustomEvent(REVEAL_CARD_COMMENTS_EVENT, { detail: {} }));
    });
    const mark = document.querySelector('mark.idea-collab__mention');
    expect(mark?.textContent).toBe('@A.B+C');
    doc.destroy();
  });
});
