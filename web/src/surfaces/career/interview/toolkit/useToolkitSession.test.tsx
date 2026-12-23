/** @vitest-environment happy-dom */
import {
  StrictMode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { act, render, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { writePlayerName } from '../planning-poker/playerName';
import { setToolkitGoLiveOverride, startToolkitRoom, useToolkitSession } from './useToolkitSession';

const net = vi.hoisted(() => ({
  fetchNewRoomCode: vi.fn<() => Promise<string>>(),
  /** The room the provider's socket is open to (null: none). */
  socket: null as string | null,
  connects: [] as string[],
  /** The provider's own connect, for a control outside the hook. */
  connect: null as null | ((code: string) => void),
}));

vi.mock('@/surfaces/collaboration/realtime', () => ({
  fetchNewRoomCode: () => net.fetchNewRoomCode(),
  normalizeRoomCode: (raw: string) => raw.trim().toUpperCase(),
  useGameRoomOptional: () => useFakeRoom(),
}));
vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => null }));

interface FakeRoom {
  status: string;
  room: string | null;
  error: string | null;
  connect: (code: string) => void;
  disconnect: () => void;
}

const RoomContext = createContext<FakeRoom | null>(null);

function useFakeRoom(): FakeRoom | null {
  return useContext(RoomContext);
}

/** Like the realtime provider: unmounting it (or React's dev double-mount) drops the socket. */
function FakeRoomProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState('idle');
  const [room, setRoom] = useState<string | null>(null);
  const connect = useCallback((code: string) => {
    net.connects.push(code);
    net.socket = code;
    setStatus('connecting');
    setRoom(code);
  }, []);
  const disconnect = useCallback(() => {
    net.socket = null;
    setStatus('idle');
    setRoom(null);
  }, []);
  net.connect = connect;
  useEffect(
    () => () => {
      net.socket = null;
    },
    [],
  );
  const value = useMemo(
    () => ({ status, room, error: null, connect, disconnect }),
    [status, room, connect, disconnect],
  );
  return <RoomContext.Provider value={value}>{children}</RoomContext.Provider>;
}

function deferredCode() {
  let resolve!: (code: string) => void;
  net.fetchNewRoomCode.mockImplementationOnce(
    () =>
      new Promise<string>((done) => {
        resolve = done;
      }),
  );
  return (code: string) => resolve(code);
}

beforeEach(() => {
  net.socket = null;
  net.connects = [];
  net.fetchNewRoomCode.mockReset();
  writePlayerName('Ada');
});

afterEach(() => {
  sessionStorage.clear();
  localStorage.clear();
});

describe('useToolkitSession', () => {
  it('goes live through the board’s own session when the board carries the tools', async () => {
    const runtime = createTestRuntime();
    const studyTogether = vi.fn(async () => true);
    const release = setToolkitGoLiveOverride(studyTogether, runtime);
    const { result } = renderHook(() => useToolkitSession(), {
      wrapper: ({ children }) => (
        <RuntimeProvider runtime={runtime}>
          <FakeRoomProvider>{children}</FakeRoomProvider>
        </RuntimeProvider>
      ),
    });
    let started = false;
    await act(async () => {
      started = await result.current.start();
    });
    expect(started).toBe(true);
    expect(studyTogether).toHaveBeenCalledTimes(1);
    expect(net.fetchNewRoomCode).not.toHaveBeenCalled();
    release();
    net.fetchNewRoomCode.mockResolvedValueOnce('TOOL');
    await act(async () => {
      await result.current.start();
    });
    expect(net.connects).toEqual(['TOOL']);
  });

  it('rejoins the remembered room under React’s dev double-mount', () => {
    sessionStorage.setItem('lp-toolkit-room', 'ROOM1');
    function Probe() {
      useToolkitSession({ rejoin: 'ROOM1' });
      return null;
    }
    render(
      <StrictMode>
        <FakeRoomProvider>
          <Probe />
        </FakeRoomProvider>
      </StrictMode>,
    );
    // The double-mount dropped the first socket: the second pass connects again.
    expect(net.socket).toBe('ROOM1');
  });

  it('counts a room code on its way as connecting, so Join waits for it', async () => {
    const resolve = deferredCode();
    const { result } = renderHook(() => useToolkitSession(), { wrapper: FakeRoomProvider });
    let started: Promise<boolean> | undefined;
    act(() => {
      started = result.current.start();
    });
    expect(result.current.connecting).toBe(true);
    let joined = true;
    act(() => {
      joined = result.current.join('JOIN1');
    });
    expect(joined).toBe(false);

    let outcome: boolean | undefined;
    await act(async () => {
      resolve('NEW1');
      outcome = await started;
    });
    expect(outcome).toBe(true);
    expect(net.connects).toEqual(['NEW1']);
  });

  it('never pulls the tab out of a room it joined while the new code was on its way', async () => {
    const resolve = deferredCode();
    const { result } = renderHook(() => useToolkitSession(), { wrapper: FakeRoomProvider });
    let started: Promise<boolean> | undefined;
    act(() => {
      started = result.current.start();
    });
    // Another control (the board's auto-live bridge) joins meanwhile.
    act(() => net.connect?.('JOIN1'));

    let outcome: boolean | undefined;
    await act(async () => {
      resolve('NEW1');
      outcome = await started;
    });
    expect(outcome).toBe(false);
    expect(net.connects).toEqual(['JOIN1']);
    expect(net.socket).toBe('JOIN1');
    expect(result.current.connecting).toBe(true);
  });
});

describe('startToolkitRoom', () => {
  it('connects to nothing when told the tab joined a room meanwhile', async () => {
    net.fetchNewRoomCode.mockResolvedValueOnce('NEW2');
    const connect = vi.fn();
    await expect(startToolkitRoom(connect, 'Ada', () => false)).resolves.toBe(false);
    expect(connect).not.toHaveBeenCalled();
    net.fetchNewRoomCode.mockResolvedValueOnce('NEW3');
    await expect(startToolkitRoom(connect, 'Ada', () => true)).resolves.toBe(true);
    expect(connect).toHaveBeenCalledWith('NEW3', 'Ada', { capacity: 8 });
  });
});
