/** @vitest-environment happy-dom */
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useHostActivityState } from './useHostActivityState';

describe('useHostActivityState', () => {
  afterEach(() => vi.restoreAllMocks());

  it('coalesces recent activity without retaining every node key', () => {
    const send = vi.fn();
    const options = {
      isHost: false,
      isCollaborating: true,
      role: 'guest',
      rosterRef: { current: { playerById: new Map() } },
      sessionMetaRef: { current: { kind: 'interview' } },
      send,
    } as unknown as Parameters<typeof useHostActivityState>[0];
    vi.spyOn(Date, 'now').mockReturnValue(10_000);
    const { result } = renderHook(() => useHostActivityState(options));

    act(() => {
      result.current.broadcastCandidateActivity('board', 'node-0');
      result.current.broadcastCandidateActivity('board', 'node-0');
      for (let index = 1; index <= 256; index += 1) {
        result.current.broadcastCandidateActivity('board', `node-${index}`);
      }
    });
    expect(send).toHaveBeenCalledTimes(257);

    act(() => result.current.broadcastCandidateActivity('board', 'node-256'));
    expect(send).toHaveBeenCalledTimes(257);
    act(() => result.current.broadcastCandidateActivity('board', 'node-0'));
    expect(send).toHaveBeenCalledTimes(258);

    act(() => result.current.resetHostActivity());
    act(() => result.current.broadcastCandidateActivity('board', 'node-256'));
    expect(send).toHaveBeenCalledTimes(259);
  });

  it('addresses activity beats to the host alone, not every peer', () => {
    const send = vi.fn();
    const options = {
      isHost: false,
      isCollaborating: true,
      role: 'guest',
      rosterRef: { current: { playerById: new Map() } },
      sessionMetaRef: { current: { kind: 'interview' } },
      send,
    } as unknown as Parameters<typeof useHostActivityState>[0];
    const { result } = renderHook(() => useHostActivityState(options));
    act(() => result.current.broadcastCandidateActivity('canvas', 'node-1'));
    expect(send).toHaveBeenCalledWith(expect.anything(), { to: 'host' });
  });
});
