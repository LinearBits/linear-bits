/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { useCollabBridgeStore, IDLE_COLLAB_SUMMARY } from '@/store/collab';
import { RootCollabBridgeProvider } from './RootCollabBridgeProvider';
import { useCanvasCollab } from './canvasCollabContext';

const mountSpy = vi.fn();

vi.mock('./GlobalCollabRuntime', () => ({
  default: function MockGlobalCollabRuntime({
    syncSlot,
    resetAll,
  }: {
    syncSlot: (slot: 'collab' | 'presence' | 'commentDrafts', value: unknown) => void;
    resetAll: () => void;
  }) {
    mountSpy();
    useEffect(() => {
      useCollabBridgeStore.getState().setRuntimeReady(true);
      syncSlot('presence', {
        peers: [
          {
            id: 'p2',
            name: 'Grace',
            color: '#10b981',
            selection: [],
            drags: {},
            lastSeen: Date.now(),
          },
        ],
        pings: [],
        followId: null,
        setFollowId: vi.fn(),
        broadcastPing: vi.fn(),
      });
      return () => resetAll();
    }, [syncSlot, resetAll]);
    return <div data-testid="global-runtime-mounted" />;
  },
}));

function ChildIdentityProbe() {
  const [renders, setRenders] = useState(0);
  const [mountedOnce] = useState(() => Symbol('mount'));
  const collab = useCanvasCollab();
  useEffect(() => {
    setRenders((n) => n + 1);
  }, []);
  return (
    <div
      data-testid="probe"
      data-renders={renders}
      data-bridge={String(Boolean(collab.isGlobalBridge))}
    >
      {mountedOnce.description}
    </div>
  );
}

describe('RootCollabBridgeProvider', () => {
  beforeEach(() => {
    mountSpy.mockClear();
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

  it('keeps GlobalCollabRuntime unmounted until requested and never remounts children when activated', async () => {
    render(
      <RootCollabBridgeProvider>
        <ChildIdentityProbe />
      </RootCollabBridgeProvider>,
    );

    const probeBefore = screen.getByTestId('probe');
    expect(probeBefore.getAttribute('data-bridge')).toBe('true');
    expect(screen.queryByTestId('global-runtime-mounted')).toBeNull();
    expect(mountSpy).not.toHaveBeenCalled();

    act(() => {
      useCollabBridgeStore.getState().openHub('room');
    });

    await waitFor(() => {
      expect(screen.getByTestId('global-runtime-mounted')).toBeTruthy();
    });
    const probeAfter = screen.getByTestId('probe');
    // Same DOM node & initial mount state preserved — never remounted!
    expect(probeAfter).toBe(probeBefore);
    expect(probeAfter.getAttribute('data-renders')).toBe('1');
  });
});
