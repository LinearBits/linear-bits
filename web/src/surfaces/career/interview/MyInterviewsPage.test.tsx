/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { pushAppUrl } from '@/lib/navigation/appRoute';
import { IDLE_COLLAB_SUMMARY, useCollabBridgeStore } from '@/store/collab';

const { mockEnterCanvas, mockEnterLearn } = vi.hoisted(() => ({
  mockEnterCanvas: vi.fn(),
  mockEnterLearn: vi.fn(),
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({
    enterCanvas: mockEnterCanvas,
    enterLearn: mockEnterLearn,
  }),
}));

vi.mock('./hub/CollabBoardsPanel', () => ({
  CollabBoardsPanel: () => <div data-testid="embedded-boards-stub" />,
}));

import { MyInterviewsPage } from './MyInterviewsPage';

describe('MyInterviewsPage unified route shell', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState(null, '', '/interviews');
    useCollabBridgeStore.setState({
      runtimeRequested: false,
      runtimeReady: false,
      hubOpen: false,
      hubTab: 'overview',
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

  it('opens the unified Collaboration Hub on overview when visiting /interviews', () => {
    render(<MyInterviewsPage />);
    expect(useCollabBridgeStore.getState().hubOpen).toBe(true);
    expect(useCollabBridgeStore.getState().hubTab).toBe('overview');
    expect(screen.getByRole('heading', { name: 'Collaboration Hub' })).toBeTruthy();
  });

  it('opens the unified Collaboration Hub on scheduling when visiting /interviews/scheduling', () => {
    window.history.replaceState(null, '', '/interviews/scheduling');
    render(<MyInterviewsPage />);
    expect(useCollabBridgeStore.getState().hubOpen).toBe(true);
    expect(useCollabBridgeStore.getState().hubTab).toBe('scheduling');
  });

  it('opens the unified Collaboration Hub on boards when visiting /interviews?tab=boards', () => {
    window.history.replaceState(null, '', '/interviews?tab=boards');
    render(<MyInterviewsPage />);
    expect(useCollabBridgeStore.getState().hubOpen).toBe(true);
    expect(useCollabBridgeStore.getState().hubTab).toBe('boards');
  });

  it('reopens the hub, opens the live board, or navigates back to Learn from the backdrop', () => {
    render(<MyInterviewsPage />);
    act(() => {
      useCollabBridgeStore.getState().closeHub();
    });

    fireEvent.click(screen.getByRole('button', { name: /Open Collaboration Hub/ }));
    expect(useCollabBridgeStore.getState().hubOpen).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /Open live board/ }));
    expect(mockEnterCanvas).toHaveBeenCalledWith({ view: 'ideas' });

    fireEvent.click(screen.getByRole('button', { name: /Back to Learn/ }));
    expect(mockEnterLearn).toHaveBeenCalledTimes(1);
  });

  it('leaves the hub closed when the address moves to an interview board', () => {
    render(<MyInterviewsPage />);
    act(() => useCollabBridgeStore.setState({ hubOpen: false }));
    act(() => pushAppUrl('/interview?mode=visualize&focus=canvas&variant=interview'));
    expect(useCollabBridgeStore.getState().hubOpen).toBe(false);
  });

  it('renders embedded boards panel when embedded=true', () => {
    render(<MyInterviewsPage embedded />);
    expect(screen.getByTestId('embedded-boards-stub')).toBeTruthy();
    expect(useCollabBridgeStore.getState().hubOpen).toBe(false);
  });
});
