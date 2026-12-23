/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { IDLE_COLLAB_SUMMARY, useCollabBridgeStore } from '@/store/collab';
import { CanvasCollabContext } from '@/surfaces/collaboration/collab/canvasCollabContext';
import type { CanvasCollabApi } from '@/surfaces/collaboration/collab/state/collabTypes';

const {
  mockList,
  mockDelete,
  mockArchive,
  mockEnsureSignedInAccount,
  mockEnterCanvas,
  mockNavigateToAppUrl,
  mockResume,
  mockIsPlatformConfigured,
  mockRequestStudyBoard,
  mockUpgradeOpen,
  mockEntitlements,
  authState,
  openAuthDialog,
  featureState,
  mockCloseHub,
} = vi.hoisted(() => ({
  authState: {
    userId: null as string | null,
    isAnonymous: true as boolean,
    loading: false as boolean,
    planId: 'free' as string,
    isAdmin: false as boolean,
  },
  mockList: vi.fn(),
  mockDelete: vi.fn(),
  mockArchive: vi.fn(),
  mockEnsureSignedInAccount: vi.fn(),
  mockEnterCanvas: vi.fn(),
  mockNavigateToAppUrl: vi.fn(),
  mockResume: vi.fn(),
  mockIsPlatformConfigured: vi.fn(),
  mockRequestStudyBoard: vi.fn(),
  mockUpgradeOpen: vi.fn(),
  openAuthDialog: vi.fn(),
  mockCloseHub: vi.fn(),
  featureState: { practiceMode: false },
  mockEntitlements: {
    effectivePlanId: 'free',
    isAdmin: false,
    meter: (key: string) => ({
      key,
      limit:
        key === 'interview_boards' ? (mockEntitlements.effectivePlanId === 'free' ? 1 : 50) : 0,
      unlimited: false,
      balance: 0,
      used: 0,
      exhausted: false,
    }),
  },
}));

vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => mockEntitlements,
}));
vi.mock('@/store/billing/premiumUpgradeContext', () => ({
  useOptionalPremiumUpgrade: () => ({ open: mockUpgradeOpen }),
}));
vi.mock('@/store/navigation/resumeHandoff', () => ({ requestResume: mockResume }));
vi.mock('../study/studyBoardHandoff', () => ({ requestStudyBoard: mockRequestStudyBoard }));
vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({
    enterCanvas: mockEnterCanvas,
    navigateToAppUrl: mockNavigateToAppUrl,
    activeItemId: 'two-sum',
  }),
}));
vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => ({
    ensureSignedInAccount: mockEnsureSignedInAccount,
    userId: authState.userId,
    isAnonymous: authState.isAnonymous,
    loading: authState.loading,
    profile: authState.userId
      ? { id: authState.userId, plan_id: authState.planId, is_admin: authState.isAdmin }
      : null,
  }),
  useAuthOptional: () => ({
    ensureSignedInAccount: mockEnsureSignedInAccount,
    userId: authState.userId,
    isAnonymous: authState.isAnonymous,
    loading: authState.loading,
    profile: authState.userId
      ? { id: authState.userId, plan_id: authState.planId, is_admin: authState.isAdmin }
      : null,
  }),
}));
vi.mock('@/platform/session/authDialogStore', () => ({
  openAuthDialog: (...args: unknown[]) => openAuthDialog(...args),
}));
vi.mock('@/platform', () => ({ isPlatformConfigured: mockIsPlatformConfigured }));
vi.mock('@/platform/api/interviewApi', () => ({
  listInterviewSessionsResult: (...args: unknown[]) =>
    Promise.resolve(mockList(...args)).then(
      (result: { ok: boolean; items?: unknown[]; total?: number }) =>
        result && result.ok && result.total == null
          ? { ...result, total: result.items?.length ?? 0 }
          : result,
    ),
  deleteInterviewSession: (...args: unknown[]) => mockDelete(...args),
  setInterviewSessionArchived: (...args: unknown[]) => mockArchive(...args),
}));
vi.mock('@/platform/config/useSiteConfigFeatures', () => ({
  useFeatureFlag: () => true,
}));
vi.mock('../console/consoleConfig', () => ({
  useFeatureEnabled: (key: string) => key === 'practiceMode' && featureState.practiceMode,
}));
vi.mock('@/shell/prefetchInterviewBoard', () => ({ prefetchInterviewBoard: vi.fn() }));
vi.mock('@/lib/runtime/staleChunkRecovery', () => ({
  reloadOnceForStaleChunk: () => false,
}));
vi.mock('@/store/interview/prepDraftStore', () => {
  throw new TypeError('Failed to fetch dynamically imported module');
});

import { CollabBoardsPanel } from './CollabBoardsPanel';
import { CollabOverviewPanel } from './CollabOverviewPanel';

function session(index: number, overrides: Record<string, unknown> = {}) {
  return {
    id: `session-${index}`,
    title: `Interview ${index}`,
    brief: { candidate: `Candidate ${index}`, role: 'Engineer', company: 'Linear' },
    status: 'active',
    roomCode: `room-${index}`,
    guestLinkEnabled: true,
    canvasLocked: false,
    updatedAt: `2026-07-${String(Math.min(index, 28)).padStart(2, '0')}T12:00:00.000Z`,
    ...overrides,
  };
}

function makeCollab(overrides: Partial<CanvasCollabApi> = {}): CanvasCollabApi {
  return {
    status: 'idle',
    room: null,
    role: null,
    self: null,
    players: [],
    spectators: [],
    error: null,
    seatReplaced: false,
    signInRefused: false,
    ended: false,
    isCollaborating: false,
    isHost: false,
    session: { kind: 'solo' },
    getSessionMeta: () => ({ kind: 'solo' }),
    getPlayback: () => undefined,
    subscribePlayback: () => () => {},
    getRoomState: () => null,
    subscribeRoomState: () => () => {},
    publishRoomState: () => false,
    startSession: vi.fn(async () => 'ROOM-NEW'),
    startInterviewSession: vi.fn(async () => 'INT-NEW'),
    joinSession: vi.fn(),
    leaveSession: vi.fn(),
    updateInterviewSettings: vi.fn(),
    resumeInterviewSession: vi.fn(),
    startTimer: vi.fn(),
    pauseTimer: vi.fn(),
    resumeTimer: vi.fn(),
    resetTimer: vi.fn(),
    setLocked: vi.fn(),
    publishInterviewEnded: () => false,
    setHostFollow: vi.fn(),
    setHostFrameFollow: vi.fn(),
    patchInterviewRuntime: vi.fn(),
    setSessionIdentity: vi.fn(),
    retry: vi.fn(),
    backendDegraded: false,
    dismissBackendBanner: vi.fn(),
    broadcastCursor: vi.fn(),
    broadcastSelection: vi.fn(),
    broadcastViewport: vi.fn(),
    broadcastDrag: vi.fn(),
    broadcastPing: vi.fn(),
    comments: [],
    addComment: vi.fn(),
    replyComment: vi.fn(),
    resolveComment: vi.fn(),
    removeComment: vi.fn(),
    broadcastCandidateActivity: vi.fn(),
    subDocs: {},
    updateSubDocPayload: vi.fn(),
    emit: vi.fn(),
    setComments: vi.fn(),
    ...overrides,
  };
}

describe('CollabOverviewPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsPlatformConfigured.mockReturnValue(true);
    mockEnsureSignedInAccount.mockResolvedValue(null);
    authState.userId = null;
    authState.isAnonymous = true;
    authState.loading = false;
    authState.planId = 'free';
    authState.isAdmin = false;
    mockEntitlements.effectivePlanId = 'free';
    featureState.practiceMode = false;
    useCollabBridgeStore.setState({
      hubOpen: true,
      hubTab: 'overview',
      summary: IDLE_COLLAB_SUMMARY,
      surface: null,
    });
  });

  it('renders the merged guest showcase, opens local board, switches to toolkit, and validates join codes', async () => {
    const collab = makeCollab();
    render(
      <CanvasCollabContext.Provider value={collab}>
        <CollabOverviewPanel onCloseHub={mockCloseHub} />
      </CanvasCollabContext.Provider>,
    );

    expect(screen.getByText('Collaborate on one shared canvas')).toBeTruthy();
    const disclosure = screen.getByText('What’s included').closest('details');
    expect(disclosure?.hasAttribute('open')).toBe(false);
    fireEvent.click(screen.getByText('What’s included'));
    expect(await screen.findByText('Your interviews live on the account')).toBeTruthy();

    fireEvent.click(screen.getByTestId('collab-open-board-tile'));
    expect(mockCloseHub).toHaveBeenCalled();
    expect(mockEnterCanvas).toHaveBeenCalledWith({ view: 'ideas' });

    fireEvent.click(screen.getByTestId('collab-open-tools-tile'));
    expect(useCollabBridgeStore.getState().hubTab).toBe('tools');

    const codeInput = screen.getByLabelText('Room code');
    fireEvent.change(codeInput, { target: { value: 'ab' } });
    fireEvent.click(screen.getByRole('button', { name: 'Join' }));
    expect(screen.getByRole('alert').textContent).toMatch(/at least 4/);

    fireEvent.change(codeInput, { target: { value: 'lb-429' } });
    fireEvent.click(screen.getByRole('button', { name: 'Join' }));
    expect(collab.joinSession).toHaveBeenCalledWith('LB429');
    expect(useCollabBridgeStore.getState().hubTab).toBe('room');
  });

  it('lets signed-in users create a board, launch quick topics, and see recent sessions', async () => {
    authState.userId = 'u1';
    authState.isAnonymous = false;
    mockEnsureSignedInAccount.mockResolvedValue('u1');
    mockList.mockResolvedValue({ ok: true, items: [session(1, { status: 'ended' })] });

    render(
      <CanvasCollabContext.Provider value={makeCollab()}>
        <CollabOverviewPanel onCloseHub={mockCloseHub} />
      </CanvasCollabContext.Provider>,
    );

    expect(await screen.findByText('Candidate 1')).toBeTruthy();

    fireEvent.change(screen.getByRole('textbox', { name: 'Board title' }), {
      target: { value: 'Graphs Sprint' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Create board/ }));
    expect(mockRequestStudyBoard).toHaveBeenCalledWith('Graphs Sprint', expect.anything());
    expect(mockEnterCanvas).toHaveBeenCalledTimes(1);
    expect(mockCloseHub).toHaveBeenCalledTimes(1);
  });

  it('refuses Mock from resume when no resume is saved', async () => {
    authState.userId = 'u1';
    authState.isAnonymous = false;
    authState.isAdmin = true;
    mockEnsureSignedInAccount.mockResolvedValue('u1');
    mockList.mockResolvedValue({ ok: true, items: [] });

    render(
      <CanvasCollabContext.Provider value={makeCollab()}>
        <CollabOverviewPanel onCloseHub={mockCloseHub} />
      </CanvasCollabContext.Provider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: /Mock from resume/ }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Save a resume/);
    expect(mockEnterCanvas).not.toHaveBeenCalled();
  });
});

describe('CollabBoardsPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsPlatformConfigured.mockReturnValue(true);
    authState.userId = 'u1';
    authState.isAnonymous = false;
    authState.loading = false;
    authState.planId = 'free';
    mockEntitlements.effectivePlanId = 'free';
    mockEnsureSignedInAccount.mockResolvedValue('u1');
    featureState.practiceMode = true;
  });

  it('lists, filters, archives, deletes, and enforces Free board quota with Upgrade CTA', async () => {
    mockList.mockResolvedValue({
      ok: true,
      items: [
        session(1, { status: 'ended' }),
        session(2, { purpose: 'study', title: 'Graph study group', brief: null }),
      ],
    });
    mockDelete.mockResolvedValue({ ok: true });
    mockArchive.mockResolvedValue({ ok: true, data: { archivedAt: '2026-07-10T00:00:00.000Z' } });

    render(<CollabBoardsPanel onCloseHub={mockCloseHub} />);

    expect(await screen.findByText('Graph study group')).toBeTruthy();
    expect(screen.getByText('1 of 1 active board used')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Upgrade' }));
    expect(mockUpgradeOpen).toHaveBeenCalledWith(
      expect.objectContaining({ source: 'collaboration-boards-badge', planId: 'pro' }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Study boards' }));
    expect(screen.queryByText('Candidate 1')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open study board Graph study group' }));
    expect(mockResume).toHaveBeenCalledWith(
      expect.objectContaining({ purpose: 'study' }),
      expect.anything(),
    );
    expect(mockCloseHub).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'All rooms' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete Candidate 1' }));
    const confirm = screen.getByRole('button', { name: 'Confirm delete Candidate 1' });
    expect(document.activeElement).toBe(confirm);
    fireEvent.keyDown(confirm, { key: 'Escape' });
    expect(screen.queryByRole('button', { name: 'Confirm delete Candidate 1' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Archive Candidate 1' }));
    await waitFor(() => expect(mockArchive).toHaveBeenCalledWith('session-1', true));
  });

  it('paginates across rooms and keeps controls in sync', async () => {
    mockList.mockResolvedValue({
      ok: true,
      items: Array.from({ length: 18 }, (_, i) => session(i + 1, { status: 'ended' })),
    });
    render(<CollabBoardsPanel onCloseHub={mockCloseHub} />);

    expect(await screen.findByText('Candidate 1')).toBeTruthy();
    expect(screen.queryByText('Candidate 9')).toBeNull();
    expect(screen.getByText('Page 1 of 3')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByText('Candidate 9')).toBeTruthy();
  });

  it('shows why Practice did not open when board chunks fail to load', async () => {
    mockList.mockResolvedValue({ ok: true, items: [] });
    render(<CollabBoardsPanel onCloseHub={mockCloseHub} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Practice' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Practice could not open/);
  });

  it('opens Scheduling tab inside the unified hub from Schedule action', async () => {
    mockList.mockResolvedValue({ ok: true, items: [] });
    useCollabBridgeStore.setState({ hubTab: 'boards' });
    render(<CollabBoardsPanel onCloseHub={mockCloseHub} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Schedule' }));
    expect(useCollabBridgeStore.getState().hubTab).toBe('scheduling');
  });
});
