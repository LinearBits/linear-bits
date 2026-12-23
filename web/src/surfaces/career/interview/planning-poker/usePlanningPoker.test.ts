/**
 * @vitest-environment happy-dom
 */
import { createElement, type ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';

type RoomMock = {
  sharedState: unknown;
  publishState: (state: unknown) => boolean;
  role: string | null;
  isSpectator: boolean;
  players: { id: string; name: string; role: string }[];
  spectators: { id: string; name: string; role: string }[];
  self: { id: string; name: string } | null;
  send: () => void;
  subscribe: () => () => void;
  subscribeState: (fn: (next: unknown) => void) => () => void;
  serverClockOffset: () => number | null;
};

const soloRoom = (): RoomMock => ({
  sharedState: null,
  publishState: () => true,
  role: null,
  isSpectator: false,
  players: [],
  spectators: [],
  self: null,
  send: () => {},
  subscribe: () => () => {},
  subscribeState: () => () => {},
  serverClockOffset: () => null,
});

const room = vi.hoisted(() => ({}) as Record<string, unknown>);

vi.mock('@/surfaces/collaboration/realtime', () => ({ useGameRoom: () => room }));

import { writeSignedInHint } from '@/store/auth/signedInHint';
import { resetBoardLocalOwnerForTests, syncBoardLocalOwner } from '../board/boardLocalOwner';
import { initialPokerState, type PokerState } from './logic';
import { usePlanningPoker } from './usePlanningPoker';

function setRoom(overrides: Partial<RoomMock> = {}) {
  for (const key of Object.keys(room)) delete room[key];
  Object.assign(room, soloRoom(), overrides);
}
setRoom();

let runtime: AppRuntime;
const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(RuntimeProvider, { runtime, children });

beforeEach(() => {
  runtime = createTestRuntime();
});

/** A verified sign-in (or out, with null) as AuthProvider records it. */
function signIn(account: string | null) {
  writeSignedInHint(!!account, account ?? undefined);
  syncBoardLocalOwner(runtime);
}

afterEach(() => {
  signIn(null);
  localStorage.clear();
  resetBoardLocalOwnerForTests(runtime);
  setRoom();
  vi.restoreAllMocks();
});

describe('usePlanningPoker revote outliers', () => {
  it('keeps the consensus votes in play through the revote reveal', () => {
    const { result } = renderHook(() => usePlanningPoker());
    act(() => result.current.setRevealFlair(false));
    act(() => result.current.castVote('5'));
    act(() => result.current.reveal());
    const self = result.current.selfId!;
    expect(result.current.phase).toBe('revealed');

    act(() => result.current.revoteOutliers(['someone-else']));
    expect(result.current.phase).toBe('voting');
    // The kept card is still this voter's pick, and still counted as voted.
    expect(result.current.myVote).toBe('5');
    expect(result.current.votedCount).toBe(1);

    act(() => result.current.reveal());
    expect(result.current.phase).toBe('revealed');
    expect(result.current.participants.find((p) => p.id === self)?.vote).toBe('5');
  });
});

describe('usePlanningPoker solo session on a shared browser', () => {
  const titles = (stories: { title: string }[]) => stories.map((story) => story.title);

  it("keeps each account's backlog to itself and brings it back on sign-in", () => {
    signIn('alice');
    const { result } = renderHook(() => usePlanningPoker(), { wrapper });
    act(() => result.current.addStory('Checkout flow'));
    expect(titles(result.current.stories)).toContain('Checkout flow');
    expect(localStorage.getItem('linear-pad:poker-solo@alice')).toContain('Checkout flow');
    expect(localStorage.getItem('linear-pad:poker-solo')).toBeNull();

    act(() => signIn('bob'));
    expect(titles(result.current.stories)).not.toContain('Checkout flow');
    act(() => result.current.addStory('Bob story'));
    expect(localStorage.getItem('linear-pad:poker-solo@alice')).not.toContain('Bob story');

    act(() => signIn('alice'));
    expect(titles(result.current.stories)).toContain('Checkout flow');
    expect(titles(result.current.stories)).not.toContain('Bob story');
  });
});

describe('usePlanningPoker in a live room', () => {
  const players = [
    { id: 'h', name: 'Host', role: 'host' },
    { id: 'g', name: 'Guest', role: 'player' },
  ];
  const poker = (overrides: Partial<PokerState> = {}): PokerState => ({
    ...initialPokerState(),
    ...overrides,
  });

  it('publishes on the newest envelope, not the one this render saw', () => {
    const published: unknown[] = [];
    let listener: (next: unknown) => void = () => {};
    const base = { tool: 'planning-poker', poker: poker(), tk: { poll: 'old' } };
    setRoom({
      sharedState: base,
      role: 'host',
      self: { id: 'h', name: 'Host' },
      players,
      publishState: (state) => {
        published.push(state);
        return true;
      },
      subscribeState: (fn) => {
        listener = fn;
        return () => {};
      },
    });
    const { result } = renderHook(() => usePlanningPoker());
    // A toolkit frame lands before React re-renders this hook.
    listener({ ...base, tk: { poll: 'new' } });
    act(() => result.current.addStory('Checkout'));
    expect(published.at(-1)).toMatchObject({ tk: { poll: 'new' } });
  });

  it("stamps the host's timer on the server clock and shows it on the guest's own clock", () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const published: { poker: PokerState }[] = [];
    setRoom({
      sharedState: { tool: 'planning-poker', poker: poker() },
      role: 'host',
      self: { id: 'h', name: 'Host' },
      players,
      publishState: (state) => {
        published.push(state as { poker: PokerState });
        return true;
      },
      serverClockOffset: () => 5_000,
    });
    const host = renderHook(() => usePlanningPoker());
    act(() => host.result.current.startTimer(120));
    const sent = published.at(-1)!.poker;
    expect(sent.timerEndsAt).toBe(1_120_000);
    expect(sent.serverTimerEndsAt).toBe(1_125_000);
    expect(sent.timerDurationMs).toBe(120_000);
    host.unmount();

    // This guest's clock runs 20s ahead of the server: offset −20s.
    setRoom({
      sharedState: { tool: 'planning-poker', poker: sent },
      role: 'player',
      self: { id: 'g', name: 'Guest' },
      players,
      serverClockOffset: () => -20_000,
    });
    const guest = renderHook(() => usePlanningPoker());
    expect(guest.result.current.timerEndsAt).toBe(1_145_000);
    expect(guest.result.current.timerDurationMs).toBe(120_000);
  });

  it("a guest promoted to host runs the last host's timer on its own clock", () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    // Published by a host whose clock ran 5s behind the server.
    const live = poker({
      timerEndsAt: 1_120_000,
      serverTimerEndsAt: 1_125_000,
      timerDurationMs: 120_000,
    });
    const published: { poker: PokerState }[] = [];
    // That host left: the hub handed its seat to this guest, whose clock runs 20s ahead.
    setRoom({
      sharedState: { tool: 'planning-poker', poker: live },
      role: 'host',
      self: { id: 'g', name: 'Guest' },
      players: [{ id: 'g', name: 'Guest', role: 'host' }],
      publishState: (state) => {
        published.push(state as { poker: PokerState });
        return true;
      },
      serverClockOffset: () => -20_000,
    });
    const { result } = renderHook(() => usePlanningPoker());
    // The countdown (and the auto-reveal it drives) lands with the room's.
    expect(result.current.timerEndsAt).toBe(1_145_000);
    act(() => result.current.setAutoReveal(true));
    const sent = published.at(-1)!.poker;
    expect(sent.timerEndsAt).toBe(1_145_000);
    expect(sent.serverTimerEndsAt).toBe(1_125_000);
  });

  it('a host demoted in place and promoted again runs the room timer on its own clock', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const host = { id: 'g', name: 'Guest' };
    setRoom({
      sharedState: { tool: 'planning-poker', poker: poker({}) },
      role: 'host',
      self: host,
      players: [{ ...host, role: 'host' }],
      serverClockOffset: () => -20_000,
    });
    const { result, rerender } = renderHook(() => usePlanningPoker());
    // This seat writes the room, so it owns it.
    act(() => result.current.setAutoReveal(true));

    // A relay blip: the hub seats another host, whose clock ran 5s behind the server.
    const live = poker({
      timerEndsAt: 1_120_000,
      serverTimerEndsAt: 1_125_000,
      timerDurationMs: 120_000,
    });
    setRoom({
      sharedState: { tool: 'planning-poker', poker: live },
      role: 'player',
      self: host,
      players: [
        { id: 'h', name: 'Other', role: 'host' },
        { ...host, role: 'player' },
      ],
      serverClockOffset: () => -20_000,
    });
    rerender();
    expect(result.current.timerEndsAt).toBe(1_145_000);

    // That host leaves and this seat hosts again: the countdown stays on this clock.
    setRoom({
      sharedState: { tool: 'planning-poker', poker: live },
      role: 'host',
      self: host,
      players: [{ ...host, role: 'host' }],
      serverClockOffset: () => -20_000,
    });
    rerender();
    expect(result.current.timerEndsAt).toBe(1_145_000);
  });

  it("keeps a guest's locked card while the reveal is collecting", () => {
    const live = poker({ stories: [], revealAt: 1 });
    setRoom({
      sharedState: { tool: 'planning-poker', poker: live },
      role: 'player',
      self: { id: 'g', name: 'Guest' },
      players,
    });
    const { result } = renderHook(() => usePlanningPoker());
    act(() => result.current.castVote('5'));
    expect(result.current.myVote).toBe('5');
    act(() => result.current.castVote('8'));
    expect(result.current.myVote).toBe('5');
  });
});
