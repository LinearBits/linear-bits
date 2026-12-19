/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act } from '@testing-library/react';
import { useCollabBridgeStore, IDLE_COLLAB_SUMMARY } from './collabBridgeStore';

describe('collabBridgeStore', () => {
  beforeEach(() => {
    useCollabBridgeStore.setState({
      runtimeRequested: false,
      runtimeReady: false,
      hubOpen: false,
      hubTab: 'room',
      commentsDrawerOpen: false,
      readMessageCount: 0,
      surface: null,
      summary: IDLE_COLLAB_SUMMARY,
      liveActions: null,
      pendingCommands: [],
      toolkitPanelLoader: null,
      quickActionError: null,
    });
  });

  it('activates runtime lazily and queues async startSession until live actions mount', async () => {
    const startSession = vi.fn(async () => 'ROOM-1234');
    let pendingPromise!: Promise<string | null>;

    act(() => {
      pendingPromise = useCollabBridgeStore.getState().startSession('Ada');
    });

    expect(useCollabBridgeStore.getState().runtimeRequested).toBe(true);
    expect(useCollabBridgeStore.getState().pendingCommands).toHaveLength(1);

    const queued = useCollabBridgeStore.getState().consumePendingCommands();
    expect(queued).toHaveLength(1);
    const cmd = queued[0]!;
    if (cmd.type === 'startSession') {
      startSession().then(cmd.resolve, cmd.reject);
    }

    await expect(pendingPromise).resolves.toBe('ROOM-1234');
  });

  it('defaults to overview when idle and room when collaborating', () => {
    act(() => {
      useCollabBridgeStore.getState().openHub();
    });
    expect(useCollabBridgeStore.getState().hubOpen).toBe(true);
    expect(useCollabBridgeStore.getState().hubTab).toBe('overview');

    act(() => {
      useCollabBridgeStore.getState().setRuntimeSummary({
        ...IDLE_COLLAB_SUMMARY,
        isCollaborating: true,
        room: 'LIVE-4242',
      });
      useCollabBridgeStore.getState().openHub();
    });
    expect(useCollabBridgeStore.getState().hubTab).toBe('room');
  });

  it('opens hub on the requested tab and clears unread count when viewing chat', () => {
    act(() => {
      useCollabBridgeStore.getState().setRuntimeSummary({
        ...IDLE_COLLAB_SUMMARY,
        isCollaborating: true,
        room: 'ABCD-1234',
        messageCount: 5,
      });
    });

    act(() => {
      useCollabBridgeStore.getState().openHub('chat');
    });

    const s = useCollabBridgeStore.getState();
    expect(s.hubOpen).toBe(true);
    expect(s.hubTab).toBe('chat');
    expect(s.runtimeRequested).toBe(true);
    expect(s.readMessageCount).toBe(5);
  });
});
