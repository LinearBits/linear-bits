/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { IDLE_COLLAB_SUMMARY, useCollabBridgeStore } from '@/store/collab';
import { CollabHeaderCapsule } from './CollabHeaderCapsule';

describe('CollabHeaderCapsule', () => {
  beforeEach(() => {
    useCollabBridgeStore.setState({
      runtimeRequested: false,
      runtimeReady: false,
      hubOpen: false,
      hubTab: 'room',
      commentsDrawerOpen: false,
      readMessageCount: 0,
      surface: { surface: 'problem', title: 'Two Sum', url: '/learn/problems/two-sum' },
      summary: IDLE_COLLAB_SUMMARY,
      liveActions: null,
      pendingCommands: [],
      toolkitPanelLoader: null,
      quickActionError: null,
    });
  });

  it('renders compact idle capsule and opens Collaboration Hub on click', () => {
    render(<CollabHeaderCapsule />);
    const btn = screen.getByTestId('collab-capsule-idle');
    fireEvent.click(btn);
    expect(useCollabBridgeStore.getState().hubOpen).toBe(true);
    expect(useCollabBridgeStore.getState().hubTab).toBe('overview');
  });

  it('renders live status, peer avatar stack, unread count, and follow/jump actions when live', () => {
    const setFollowId = vi.fn();
    useCollabBridgeStore.setState({
      summary: {
        ...IDLE_COLLAB_SUMMARY,
        isCollaborating: true,
        room: 'ROOM-7777',
        messageCount: 3,
        peers: [
          { id: 'me', name: 'Host', color: '#111111', role: 'host', isSelf: true },
          {
            id: 'p2',
            name: 'Ada Lovelace',
            color: '#2563eb',
            role: 'guest',
            location: {
              url: '/articles/sliding-window',
              title: 'Sliding Window',
              surface: 'article',
              at: Date.now(),
            },
          },
        ],
      },
      liveActions: {
        startSession: vi.fn(async () => null),
        startInterviewSession: vi.fn(async () => null),
        joinSession: vi.fn(),
        leaveSession: vi.fn(),
        setFollowId,
        setHostFollow: vi.fn(),
        setHostFrameFollow: vi.fn(),
        setLocked: vi.fn(),
        broadcastSummon: vi.fn(),
        broadcastChat: vi.fn(),
        sendRoomChat: vi.fn(),
        sendRoomReaction: vi.fn(),
      },
    });

    render(<CollabHeaderCapsule />);
    expect(screen.getByTestId('collab-capsule-live')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Follow Ada Lovelace' }));
    expect(setFollowId).toHaveBeenCalledWith('p2');

    fireEvent.click(screen.getByRole('button', { name: '3 unread messages' }));
    expect(useCollabBridgeStore.getState().hubOpen).toBe(true);
    expect(useCollabBridgeStore.getState().hubTab).toBe('chat');
  });
});
