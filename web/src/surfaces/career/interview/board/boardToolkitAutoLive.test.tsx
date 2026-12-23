/** @vitest-environment happy-dom */
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import {
  CanvasCollabContext,
  type CanvasCollabApi,
} from '@/surfaces/collaboration/collab/canvasCollabContext';
import { BoardToolkitAutoLive } from './boardToolkitAutoLive';
import { pinTool, unpinTool } from './boardToolRail';
import { setToolsOnBoard } from './ideaToolCards';

const room = vi.hoisted(() => ({
  status: 'idle' as string,
  room: null as string | null,
  connect: vi.fn(),
  fetchNewRoomCode: vi.fn(async () => 'NEWC'),
}));

vi.mock('@/surfaces/collaboration/realtime', () => ({
  useGameRoom: () => ({ status: room.status, room: room.room, connect: room.connect }),
  fetchNewRoomCode: room.fetchNewRoomCode,
}));

const HOST = { id: 'host-1', name: 'Hana', role: 'host' as const };
const GUEST = { id: 'guest-1', name: 'Gus', role: 'player' as const };

function collab(self: typeof HOST | typeof GUEST): CanvasCollabApi {
  return {
    isCollaborating: true,
    isHost: self.role === 'host',
    room: 'BOARD1',
    self,
    players: [HOST, GUEST],
    spectators: [],
  } as unknown as CanvasCollabApi;
}

let runtime: AppRuntime;

beforeEach(() => {
  runtime = createTestRuntime();
});

function mount(self: typeof HOST | typeof GUEST, enabled = true, followBoard = false) {
  return render(
    <RuntimeProvider runtime={runtime}>
      <CanvasCollabContext.Provider value={collab(self)}>
        <BoardToolkitAutoLive enabled={enabled} followBoard={followBoard} />
      </CanvasCollabContext.Provider>
    </RuntimeProvider>,
  );
}

const toolCard = (meta: Record<string, unknown> = {}) => ({
  kind: 'tool' as const,
  meta: { tool: 'polls', ...meta },
});

afterEach(() => {
  setToolsOnBoard([], runtime);
  unpinTool('timer');
  room.connect.mockClear();
  room.fetchNewRoomCode.mockClear();
  room.status = 'idle';
  room.room = null;
  sessionStorage.clear();
});

describe('BoardToolkitAutoLive', () => {
  it('the board host starts a toolkit session once the board has a tool card', async () => {
    act(() => setToolsOnBoard([toolCard()], runtime));
    mount(HOST);
    await act(async () => {});
    expect(room.fetchNewRoomCode).toHaveBeenCalledTimes(1);
    expect(room.connect).toHaveBeenCalledWith('NEWC', expect.any(String), { capacity: 8 });
  });

  it('on a board whose tools follow it live (a study canvas), the host starts one at once', async () => {
    mount(HOST, true, true);
    await act(async () => {});
    expect(room.fetchNewRoomCode).toHaveBeenCalledTimes(1);
    expect(room.connect).toHaveBeenCalledWith('NEWC', expect.any(String), { capacity: 8 });
  });

  it('a tool on someone’s own rail is personal: it starts no session', async () => {
    act(() => pinTool('timer'));
    const view = mount(HOST);
    await act(async () => {});
    expect(room.fetchNewRoomCode).not.toHaveBeenCalled();
    view.unmount();
    mount(GUEST);
    await act(async () => {});
    expect(room.fetchNewRoomCode).not.toHaveBeenCalled();
  });

  it('a teammate joins the session a card advertises', () => {
    act(() => setToolsOnBoard([toolCard({ session: 'TXQL', sessionBy: 'host-1' })], runtime));
    mount(GUEST);
    expect(room.connect).toHaveBeenCalledWith('TXQL', expect.any(String), { capacity: 8 });
    expect(room.fetchNewRoomCode).not.toHaveBeenCalled();
  });

  it('a host back from a reload rejoins its own session', () => {
    sessionStorage.setItem('lp-toolkit-room', 'MXNE');
    act(() => setToolsOnBoard([toolCard({ session: 'MXNE', sessionBy: 'host-1' })], runtime));
    mount(HOST);
    expect(room.connect).toHaveBeenCalledWith('MXNE', expect.any(String), { capacity: 8 });
  });

  it('never follows a code in the host’s name that this tab was not live in', async () => {
    sessionStorage.setItem('lp-toolkit-room', 'MXNE');
    act(() => setToolsOnBoard([toolCard({ session: 'GSTR', sessionBy: 'host-1' })], runtime));
    mount(HOST);
    await act(async () => {});
    expect(room.connect).not.toHaveBeenCalledWith('GSTR', expect.anything(), expect.anything());
    expect(room.connect).toHaveBeenCalledWith('NEWC', expect.any(String), { capacity: 8 });
  });

  it('does not pull anyone into a session a teammate who is not the host put up', () => {
    act(() => setToolsOnBoard([toolCard({ session: 'TXQL', sessionBy: 'guest-1' })], runtime));
    mount({ id: 'guest-2', name: 'Gia', role: 'player' as const });
    expect(room.connect).not.toHaveBeenCalled();
  });

  it('ignores a card session code the realtime server could not have minted', () => {
    act(() => setToolsOnBoard([toolCard({ session: 'OOPS', sessionBy: 'host-1' })], runtime));
    mount(GUEST);
    expect(room.connect).not.toHaveBeenCalled();
  });

  it('ignores a stale code put up by someone no longer on the board', () => {
    act(() => setToolsOnBoard([toolCard({ session: 'XLD2', sessionBy: 'gone' })], runtime));
    mount(GUEST);
    expect(room.connect).not.toHaveBeenCalled();
  });

  it('the board host starts a fresh session over a stale code left by a closed tab', async () => {
    act(() => setToolsOnBoard([toolCard({ session: 'XLD2', sessionBy: 'gone' })], runtime));
    mount(HOST);
    await act(async () => {});
    expect(room.connect).not.toHaveBeenCalledWith('XLD2', expect.anything(), expect.anything());
    expect(room.fetchNewRoomCode).toHaveBeenCalledTimes(1);
    expect(room.connect).toHaveBeenCalledWith('NEWC', expect.any(String), { capacity: 8 });
  });

  it('does not override a room the tab joined while the new code was on its way', async () => {
    let resolve!: (code: string) => void;
    room.fetchNewRoomCode.mockImplementationOnce(
      () =>
        new Promise<string>((done) => {
          resolve = done;
        }),
    );
    act(() => setToolsOnBoard([toolCard()], runtime));
    const view = mount(HOST);
    expect(room.fetchNewRoomCode).toHaveBeenCalledTimes(1);
    room.status = 'connecting';
    room.room = 'JOIN';
    view.rerender(
      <RuntimeProvider runtime={runtime}>
        <CanvasCollabContext.Provider value={collab(HOST)}>
          <BoardToolkitAutoLive enabled />
        </CanvasCollabContext.Provider>
      </RuntimeProvider>,
    );
    await act(async () => resolve('NEWC'));
    expect(room.connect).not.toHaveBeenCalled();
  });

  it('never brings a candidate in', () => {
    act(() => setToolsOnBoard([toolCard({ session: 'TXQL', sessionBy: 'host-1' })], runtime));
    mount(GUEST, false);
    expect(room.connect).not.toHaveBeenCalled();
  });

  it('does not pull back someone who left the toolkit on purpose', () => {
    act(() => setToolsOnBoard([toolCard({ session: 'TXQL', sessionBy: 'host-1' })], runtime));
    room.status = 'open';
    room.room = 'TXQL';
    const view = mount(GUEST);
    room.status = 'idle';
    room.room = null;
    view.rerender(
      <RuntimeProvider runtime={runtime}>
        <CanvasCollabContext.Provider value={collab(GUEST)}>
          <BoardToolkitAutoLive enabled />
        </CanvasCollabContext.Provider>
      </RuntimeProvider>,
    );
    expect(room.connect).not.toHaveBeenCalled();
  });
});
