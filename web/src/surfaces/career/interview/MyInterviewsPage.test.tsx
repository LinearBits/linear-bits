/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

const {
  mockList,
  mockDelete,
  mockArchive,
  mockEnsureSignedInAccount,
  mockEnterCanvas,
  mockEnterCalendly,
  mockResume,
  mockIsPlatformConfigured,
  mockRequestStudyBoard,
  mockUpgradeOpen,
  mockEntitlements,
  authState,
  personalRoom,
} = vi.hoisted(() => ({
  personalRoom: { code: '' },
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
  mockEnterCalendly: vi.fn(),
  mockResume: vi.fn(),
  mockIsPlatformConfigured: vi.fn(),
  mockRequestStudyBoard: vi.fn(),
  mockUpgradeOpen: vi.fn(),
  mockEntitlements: {
    effectivePlanId: 'free',
    isAdmin: false,
    // The standing board allowance from /api/billing/me (migration 305).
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
vi.mock('./study/studyBoardHandoff', () => ({ requestStudyBoard: mockRequestStudyBoard }));
vi.mock('@/store/workspace', () => {
  const workspace = {
    goHome: vi.fn(),
    enterCanvas: mockEnterCanvas,
    enterCalendly: mockEnterCalendly,
  };
  return {
    useWorkspace: () => workspace,
    useWorkspaceNavigation: () => workspace,
    useWorkspaceChrome: () => workspace,
    useWorkspaceAppearance: () => workspace,
  };
});
const openAuthDialog = vi.hoisted(() => vi.fn());
vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => ({
    ensureSignedInAccount: mockEnsureSignedInAccount,
    userId: authState.userId,
    isAnonymous: authState.isAnonymous,
    loading: authState.loading,
    profile: authState.userId
      ? {
          id: authState.userId,
          plan_id: authState.planId,
          is_admin: authState.isAdmin,
          personal_room_code: personalRoom.code,
        }
      : null,
  }),
  useAuthOptional: () => ({
    ensureSignedInAccount: mockEnsureSignedInAccount,
    userId: authState.userId,
    isAnonymous: authState.isAnonymous,
    loading: authState.loading,
    profile: authState.userId
      ? {
          id: authState.userId,
          plan_id: authState.planId,
          is_admin: authState.isAdmin,
          personal_room_code: personalRoom.code,
        }
      : null,
  }),
}));
vi.mock('@/platform/session/authDialogStore', () => ({
  openAuthDialog: (...args: unknown[]) => openAuthDialog(...args),
}));
vi.mock('@/platform', () => ({ isPlatformConfigured: mockIsPlatformConfigured }));
vi.mock('@/platform/api/interviewApi', () => ({
  // The real client always reports `total`; specs that stub a bare item list
  // get it filled in, the way an unpaged response would.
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
const featureState = vi.hoisted(() => ({ practiceMode: false }));
vi.mock('./console/consoleConfig', () => ({
  useFeatureEnabled: (key: string) => key === 'practiceMode' && featureState.practiceMode,
}));
// A stale deploy: the board chunks the Practice button imports are gone.
vi.mock('@/store/interview/prepDraftStore', () => {
  throw new TypeError('Failed to fetch dynamically imported module');
});
const mockReloadOnceForStaleChunk = vi.hoisted(() => vi.fn(() => false));
vi.mock('@/lib/runtime/staleChunkRecovery', () => ({
  reloadOnceForStaleChunk: mockReloadOnceForStaleChunk,
}));
const prefetchInterviewBoard = vi.hoisted(() => vi.fn());
vi.mock('@/shell/prefetchInterviewBoard', () => ({ prefetchInterviewBoard }));
vi.mock('@/shell/AppHeaderContext', () => ({
  useAppHeader: () => undefined,
  AppHeaderActions: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

import { MyInterviewsPage } from './MyInterviewsPage';

beforeEach(() => {
  mockIsPlatformConfigured.mockReturnValue(true);
  authState.userId = null;
  authState.isAnonymous = true;
  authState.loading = false;
  authState.planId = 'free';
  authState.isAdmin = false;
  mockEntitlements.effectivePlanId = 'free';
  mockEntitlements.isAdmin = false;
  mockUpgradeOpen.mockReset();
});

function session(index: number) {
  return {
    id: `session-${index}`,
    title: `Interview ${index}`,
    brief: { candidate: `Candidate ${index}`, role: 'Engineer', company: 'Linear' },
    status: 'ended',
    roomCode: `room-${index}`,
    guestLinkEnabled: true,
    canvasLocked: false,
    updatedAt: `2026-07-${String(index).padStart(2, '0')}T12:00:00.000Z`,
  };
}

describe('MyInterviewsPage pagination', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockEnsureSignedInAccount.mockResolvedValue('profile-1');
    authState.isAnonymous = false;
    mockList.mockResolvedValue({
      ok: true as const,
      items: Array.from({ length: 18 }, (_, index) => session(index + 1)),
    });
  });

  it('keeps first, previous, next, and last controls in sync', async () => {
    render(<MyInterviewsPage />);

    expect(await screen.findByText('Candidate 1')).toBeTruthy();
    expect(screen.queryByText('Candidate 9')).toBeNull();
    expect(screen.getByText('Page 1 of 3')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Previous page' }).hasAttribute('disabled')).toBe(
      true,
    );
    // Previous / next only — a first/last pair costs width an 8-row page never earns back.
    expect(screen.queryByRole('button', { name: 'First page' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Last page' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByText('Candidate 9')).toBeTruthy();
    expect(screen.getByText('Page 2 of 3')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByText('Candidate 17')).toBeTruthy();
    expect(screen.getByText('Page 3 of 3')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Next page' }).hasAttribute('disabled')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Previous page' }));
    expect(await screen.findByText('Candidate 9')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Previous page' }));
    expect(await screen.findByText('Candidate 1')).toBeTruthy();
    expect(screen.getByText('Page 1 of 3')).toBeTruthy();
  });

  // The page used to fetch the first 100 rows once and page through those in
  // memory; everything past row 100 was unreachable. Pages are cut from server
  // windows now, and stepping past the window fetches the next one.
  it('walks server windows past the first fetch', async () => {
    const all = Array.from({ length: 410 }, (_, index) => session(index + 1));
    mockList.mockImplementation(({ limit, offset }: { limit: number; offset: number }) => ({
      ok: true as const,
      items: all.slice(offset, offset + limit),
      total: all.length,
    }));
    render(<MyInterviewsPage />);

    expect(await screen.findByText('Candidate 1')).toBeTruthy();
    expect(screen.getByText('Page 1 of 52')).toBeTruthy();
    expect(screen.getByText(/410 rooms/)).toBeTruthy();
    expect(mockList).toHaveBeenLastCalledWith({ limit: 200, offset: 0 });

    // 24 clicks land on page 25 (rows 193–200): still the first window.
    const next = () => fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    for (let i = 0; i < 24; i += 1) next();
    expect(await screen.findByText('Candidate 200')).toBeTruthy();
    expect(mockList).toHaveBeenCalledTimes(1);

    // Page 26 (rows 201–208) lives in the second window.
    next();
    expect(await screen.findByText('Candidate 201')).toBeTruthy();
    expect(screen.getByText('Page 26 of 52')).toBeTruthy();
    expect(mockList).toHaveBeenLastCalledWith({ limit: 200, offset: 200 });
    expect(screen.queryByText('Candidate 200')).toBeNull();

    // Filtering runs over the first window and says so.
    fireEvent.click(screen.getByRole('button', { name: /^Completed/ }));
    expect(await screen.findByText('Candidate 1')).toBeTruthy();
    expect(
      screen.getByText('Filters and search cover your 200 most recently updated rooms.'),
    ).toBeTruthy();
    expect(mockList).toHaveBeenLastCalledWith({ limit: 200, offset: 0 });
  });

  it('keeps the pager, and its focus, while the next window loads', async () => {
    const all = Array.from({ length: 410 }, (_, index) => session(index + 1));
    let release: () => void = () => undefined;
    mockList.mockImplementation(({ limit, offset }: { limit: number; offset: number }) => {
      const result = { ok: true as const, items: all.slice(offset, offset + limit), total: 410 };
      return offset === 0 ? result : new Promise((resolve) => (release = () => resolve(result)));
    });
    render(<MyInterviewsPage />);
    expect(await screen.findByText('Candidate 1')).toBeTruthy();
    const next = screen.getByRole('button', { name: 'Next page' });
    for (let i = 0; i < 25; i += 1) fireEvent.click(next);
    next.focus();
    await waitFor(() => expect(mockList).toHaveBeenLastCalledWith({ limit: 200, offset: 200 }));

    // The 201–400 window is still loading: the button the user pressed stays.
    expect(next.isConnected).toBe(true);
    expect(document.activeElement).toBe(next);
    await act(async () => release());
    expect(await screen.findByText('Candidate 201')).toBeTruthy();
  });

  it('resets to the first page when search narrows the result set', async () => {
    render(<MyInterviewsPage />);
    await screen.findByText('Candidate 1');
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    await screen.findByText('Candidate 17');

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search boards and interviews' }), {
      target: { value: 'Candidate 2' },
    });

    await waitFor(() => expect(screen.getByText('Candidate 2')).toBeTruthy());
    expect(screen.queryByLabelText('Board pages')).toBeNull();
  });

  it('refetches the page you moved to when a delete started on another page', async () => {
    const all = Array.from({ length: 410 }, (_, index) => session(index + 1));
    mockList.mockImplementation(({ limit, offset }: { limit: number; offset: number }) => ({
      ok: true as const,
      items: all.slice(offset, offset + limit),
      total: all.length,
    }));
    let release: (value: unknown) => void = () => {};
    mockDelete.mockReturnValue(new Promise((resolve) => (release = resolve)));
    render(<MyInterviewsPage />);
    await screen.findByText('Candidate 1');

    fireEvent.click(screen.getByRole('button', { name: 'Delete Candidate 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete Candidate 1' }));
    const next = () => fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    for (let i = 0; i < 25; i += 1) next();
    expect(await screen.findByText('Candidate 201')).toBeTruthy();

    const callsBefore = mockList.mock.calls.length;
    release({ ok: true, status: 200, data: { id: 'session-1', deleted: true } });
    await waitFor(() => expect(mockList.mock.calls.length).toBeGreaterThan(callsBefore));
    const last = mockList.mock.calls.at(-1)?.[0] as { offset: number };
    expect(last.offset).toBe(200);
    expect(screen.getByText('Candidate 201')).toBeTruthy();
    expect(screen.queryByText(/No rooms match/)).toBeNull();
  });
});

describe('MyInterviewsPage guest wall', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockEnsureSignedInAccount.mockResolvedValue(null);
  });

  it('opens signup instead of a dead Sign in button and renders the studio feature showcase', async () => {
    render(<MyInterviewsPage />);

    expect(await screen.findByText('Your interviews live on the account')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Interview studio features' })).toBeTruthy();
    expect(screen.getByText('Live code & architecture canvas')).toBeTruthy();
    expect(screen.getByText('Zero-friction candidate links')).toBeTruthy();
    expect(screen.getByText('Structured rubrics & timeline')).toBeTruthy();
    expect(screen.getByText('Scheduling & auto-linked rooms')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'New interview' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Schedule' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in free' }));
    expect(openAuthDialog).toHaveBeenCalledWith({ tab: 'signup', source: 'my-interviews' });
    expect(mockList).not.toHaveBeenCalled();
  });

  it('warms the board chunks when the pointer reaches a control that opens it', async () => {
    render(<MyInterviewsPage />);
    await screen.findByText('Your interviews live on the account');
    prefetchInterviewBoard.mockClear();

    fireEvent.pointerOver(screen.getByRole('button', { name: /Open collaboration board/ }));
    expect(prefetchInterviewBoard).toHaveBeenCalled();
    prefetchInterviewBoard.mockClear();
    fireEvent.focus(screen.getByRole('button', { name: /Your board on this device/ }));
    expect(prefetchInterviewBoard).toHaveBeenCalled();
  });

  it('opens the board on this device and the Session Toolkit without an account', async () => {
    render(<MyInterviewsPage />);
    await screen.findByText('Your interviews live on the account');

    const cards = screen.getByRole('region', { name: 'Open without an account' });
    expect(
      cards.compareDocumentPosition(screen.getByText('Your interviews live on the account')),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

    fireEvent.click(screen.getByRole('button', { name: /Your board on this device/ }));
    expect(mockEnterCanvas).toHaveBeenLastCalledWith({ view: 'ideas' });
    fireEvent.click(screen.getByRole('button', { name: /Session Toolkit/ }));
    expect(mockEnterCanvas).toHaveBeenLastCalledWith({ view: 'tools' });
    expect(openAuthDialog).not.toHaveBeenCalled();
    expect(mockRequestStudyBoard).not.toHaveBeenCalled();
  });

  it('says a study board needs an account instead of opening one', async () => {
    render(<MyInterviewsPage />);
    await screen.findByText('Your interviews live on the account');

    // One call to action: no title field and no topic chips to fill a form
    // that can only end in the sign-in dialog.
    expect(screen.queryByRole('button', { name: /^Create board/ })).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Board title' })).toBeNull();
    expect(screen.queryByLabelText('Suggested board topics')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Sign in to create a study board/ }));
    expect(openAuthDialog).toHaveBeenCalledWith({ tab: 'signup', source: 'my-interviews' });
    expect(mockRequestStudyBoard).not.toHaveBeenCalled();
    expect(mockEnterCanvas).not.toHaveBeenCalled();
    // The free, on-device surfaces stay offered.
    expect(screen.getByRole('button', { name: /Open collaboration board/ })).toBeTruthy();
  });

  it('keeps the create form while identity is still loading so a signed-in learner never sees the sign-in call', async () => {
    authState.loading = true;
    render(<MyInterviewsPage />);
    await screen.findByText('Your interviews live on the account');

    expect(screen.queryByRole('button', { name: /Sign in to create a study board/ })).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Board title' })).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: /^Create board/ }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('does not offer interview actions while the server is unavailable', async () => {
    mockIsPlatformConfigured.mockReturnValue(false);
    render(<MyInterviewsPage />);

    expect(await screen.findByText('Shared rooms are unavailable')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Schedule' }).hasAttribute('disabled')).toBe(true);
    expect(
      screen
        .getByRole('button', { name: /Sign in to create a study board/ })
        .hasAttribute('disabled'),
    ).toBe(true);
    expect(
      screen.getByRole('button', { name: /Open collaboration board/ }).hasAttribute('disabled'),
    ).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: /Open collaboration board/ }));
    expect(mockEnterCanvas).toHaveBeenCalled();
    expect(mockList).not.toHaveBeenCalled();
  });
});

function liveSession(index: number, overrides: Record<string, unknown> = {}) {
  return { ...session(index), status: 'active', ...overrides };
}

describe('MyInterviewsPage rows and toolbar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockEnsureSignedInAccount.mockResolvedValue('profile-1');
    authState.isAnonymous = false;
  });

  it('opens a live room from its row and resumes that session', async () => {
    const live = liveSession(1);
    mockList.mockResolvedValue({ ok: true as const, items: [live] });
    render(<MyInterviewsPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Open room for Candidate 1' }));
    expect(mockResume).toHaveBeenCalledWith(expect.objectContaining({ id: 'session-1' }));
    expect(mockEnterCanvas).toHaveBeenCalledTimes(1);
  });

  it('reviews a completed interview instead of offering to open a room', async () => {
    mockList.mockResolvedValue({ ok: true as const, items: [session(1)] });
    render(<MyInterviewsPage />);

    expect(await screen.findByRole('button', { name: 'Review Candidate 1' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Open room/ })).toBeNull();
  });

  it('shows a draft without a dead open action and says what is missing', async () => {
    mockList.mockResolvedValue({
      ok: true as const,
      items: [liveSession(1, { roomCode: '', brief: { candidate: 'Draft Dan' } })],
    });
    render(<MyInterviewsPage />);

    expect(await screen.findByText('Draft Dan')).toBeTruthy();
    expect(screen.getByText('Draft')).toBeTruthy();
    expect(screen.getByText(/Not started/)).toBeTruthy();
    expect(screen.queryByText(/finish setup/)).toBeNull();
    expect(screen.queryByRole('button', { name: /Open room for Draft Dan/ })).toBeNull();
  });

  it("opens a draft's prep, which launches that draft board", async () => {
    mockList.mockResolvedValue({
      ok: true as const,
      items: [
        liveSession(1, {
          roomCode: '',
          brief: { candidate: 'Draft Dan', role: 'Backend engineer', company: 'Acme' },
        }),
      ],
    });
    render(<MyInterviewsPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Open prep for Draft Dan' }));
    expect(mockResume).not.toHaveBeenCalled();
    expect(mockEnterCanvas).toHaveBeenCalledTimes(1);
    expect(JSON.parse(localStorage.getItem('interview-studio-prep-v2') ?? '{}')).toMatchObject({
      sessionId: 'session-1',
      candidate: 'Draft Dan',
      role: 'Backend engineer',
      company: 'Acme',
    });
    localStorage.removeItem('interview-studio-prep-v2');
  });

  it("asks before a draft's prep replaces a prep the host is drafting for a new board", async () => {
    const unsaved = { candidate: 'Xia', role: 'Software Engineer', objective: 'Probe caching' };
    localStorage.setItem('interview-studio-prep-v2', JSON.stringify(unsaved));
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    mockList.mockResolvedValue({
      ok: true as const,
      items: [liveSession(1, { roomCode: '', brief: { candidate: 'Draft Dan' } })],
    });
    render(<MyInterviewsPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Open prep for Draft Dan' }));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(mockEnterCanvas).not.toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem('interview-studio-prep-v2') ?? '{}')).toEqual(unsaved);
    vi.unstubAllGlobals();
    localStorage.removeItem('interview-studio-prep-v2');
  });

  // A draft could neither be opened nor removed, so it sat in the list for
  // good. Delete is two-step and only offered where the server allows it.
  it('deletes a draft after an inline confirm and leaves live rooms alone', async () => {
    mockList.mockResolvedValue({
      ok: true as const,
      items: [
        liveSession(1, { roomCode: '', brief: { candidate: 'Draft Dan' } }),
        liveSession(2),
        session(3),
      ],
    });
    mockDelete.mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 'session-1', deleted: true },
    });
    render(<MyInterviewsPage />);
    await screen.findByText('Draft Dan');

    expect(screen.getByRole('button', { name: 'Delete Draft Dan' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Delete Candidate 3' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Delete Candidate 2' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Delete Draft Dan' }));
    expect(mockDelete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Keep Draft Dan' }));
    expect(screen.queryByRole('button', { name: 'Confirm delete Draft Dan' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Delete Draft Dan' }));
    // The list is re-read after the delete; the server no longer has the row.
    mockList.mockResolvedValue({ ok: true as const, items: [liveSession(2), session(3)] });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete Draft Dan' }));
    await waitFor(() => expect(mockDelete).toHaveBeenCalledWith('session-1'));
    await waitFor(() => expect(screen.queryByText('Draft Dan')).toBeNull());
    expect(screen.getByText('Candidate 2')).toBeTruthy();
  });

  it('explains a delete the server refused', async () => {
    mockList.mockResolvedValue({ ok: true as const, items: [session(3)] });
    mockDelete.mockResolvedValue({ ok: false, status: 409, error: 'live' });
    render(<MyInterviewsPage />);
    await screen.findByText('Candidate 3');

    fireEvent.click(screen.getByRole('button', { name: 'Delete Candidate 3' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete Candidate 3' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText('End this room before deleting it.')).toBeTruthy();
    expect(screen.getByText('Candidate 3')).toBeTruthy();
  });

  it('groups the filter controls for assistive tech', async () => {
    mockList.mockResolvedValue({ ok: true as const, items: [session(1)] });
    render(<MyInterviewsPage />);
    await screen.findByText('Candidate 1');
    expect(screen.getByRole('group', { name: 'Board type' })).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Status' })).toBeTruthy();
  });

  it('filters by status and only offers filters that have interviews', async () => {
    mockList.mockResolvedValue({
      ok: true as const,
      items: [liveSession(1), session(2), session(3)],
    });
    render(<MyInterviewsPage />);

    await screen.findByText('Candidate 1');
    expect(screen.getByRole('button', { name: /^Live/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Completed/ })).toBeTruthy();
    // No drafts exist, so there is no empty "Drafts 0" filter to click.
    expect(screen.queryByRole('button', { name: /^Drafts/ })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /^Live/ }));
    expect(screen.getByText('Candidate 1')).toBeTruthy();
    expect(screen.queryByText('Candidate 2')).toBeNull();
    expect(screen.getByRole('button', { name: /^Live/ }).getAttribute('aria-pressed')).toBe('true');
  });

  it('summarises the account in one line', async () => {
    mockList.mockResolvedValue({ ok: true as const, items: [liveSession(1), session(2)] });
    render(<MyInterviewsPage />);

    expect(await screen.findByText(/2 rooms/)).toBeTruthy();
    expect(screen.getByText(/1 live now/)).toBeTruthy();
  });

  it('says why Practice did not open when its board chunks fail to load', async () => {
    featureState.practiceMode = true;
    try {
      mockList.mockResolvedValue({ ok: true as const, items: [session(1)] });
      render(<MyInterviewsPage />);

      fireEvent.click(await screen.findByRole('button', { name: 'Practice' }));
      expect((await screen.findByRole('alert')).textContent).toMatch(/Practice could not open/);
      expect(mockReloadOnceForStaleChunk).toHaveBeenCalledTimes(1);
      expect(mockEnterCanvas).not.toHaveBeenCalled();
    } finally {
      featureState.practiceMode = false;
    }
  });

  it('connects to Scheduling from the page bar', async () => {
    mockList.mockResolvedValue({ ok: true as const, items: [session(1)] });
    render(<MyInterviewsPage />);

    fireEvent.click(await screen.findByRole('button', { name: /Schedule/ }));
    expect(mockEnterCalendly).toHaveBeenCalledTimes(1);
  });

  it('shows a loading state — not the empty state — until the list arrives', async () => {
    let release: (value: unknown) => void = () => {};
    mockList.mockReturnValue(new Promise((resolve) => (release = resolve)));
    render(<MyInterviewsPage />);

    // Before the first fetch resolves there is nothing to claim about an empty account.
    expect(screen.queryByText('Your rooms will appear here')).toBeNull();
    expect(await screen.findByText('Loading boards…')).toBeTruthy();

    release({ ok: true as const, items: [] });
    expect(await screen.findByText('Your rooms will appear here')).toBeTruthy();
    expect(screen.queryByText('Loading boards…')).toBeNull();
  });

  it("never lets the previous account's slower list overwrite the current one", async () => {
    let releaseFirst: (value: unknown) => void = () => {};
    mockList
      .mockReturnValueOnce(new Promise((resolve) => (releaseFirst = resolve)))
      .mockResolvedValueOnce({ ok: true as const, items: [session(2)] });
    authState.userId = 'user-a';
    const view = render(<MyInterviewsPage />);
    await waitFor(() => expect(mockList).toHaveBeenCalledTimes(1));

    authState.userId = 'user-b';
    view.rerender(<MyInterviewsPage />);
    expect(await screen.findByText('Candidate 2')).toBeTruthy();

    releaseFirst({ ok: true as const, items: [session(1)] });
    await act(async () => undefined);
    expect(screen.queryByText('Candidate 1')).toBeNull();
    expect(screen.getByText('Candidate 2')).toBeTruthy();
  });

  it('creates a collaboration board from the library hero', async () => {
    mockList.mockResolvedValue({ ok: true as const, items: [] });
    render(<MyInterviewsPage />);

    expect(await screen.findByText('Your rooms will appear here')).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: 'Board title' }), {
      target: { value: 'Graph study group' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Create board/ }));
    expect(mockRequestStudyBoard).toHaveBeenCalledWith('Graph study group');
    expect(mockEnterCanvas).toHaveBeenCalledTimes(1);
  });

  it('separates study boards from interview rooms and opens their shared board', async () => {
    mockList.mockResolvedValue({
      ok: true as const,
      items: [
        liveSession(1),
        liveSession(2, {
          purpose: 'study',
          title: 'Graph study group',
          brief: null,
        }),
      ],
    });
    render(<MyInterviewsPage />);
    await screen.findByText('Graph study group');

    fireEvent.click(screen.getByRole('button', { name: 'Study boards' }));
    expect(screen.getByText('Graph study group')).toBeTruthy();
    expect(screen.queryByText('Candidate 1')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open study board Graph study group' }));
    expect(mockResume).toHaveBeenCalledWith(expect.objectContaining({ purpose: 'study' }));
  });

  it('labels closed study boards and their filter by the board lifecycle', async () => {
    mockList.mockResolvedValue({
      ok: true as const,
      items: [
        session(1),
        { ...session(2), purpose: 'study', title: 'Graph study group', brief: null },
      ],
    });
    render(<MyInterviewsPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Study boards' }));
    expect(screen.getByRole('button', { name: /^Closed 1$/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^All 1$/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reopen study board Graph study group' }));
    expect(mockResume).toHaveBeenCalledWith(expect.objectContaining({ id: 'session-2' }));
  });

  it('counts status chips from the search and names an empty search', async () => {
    mockList.mockResolvedValue({
      ok: true as const,
      items: [liveSession(1), session(2)],
      total: 8,
    });
    render(<MyInterviewsPage />);
    await screen.findByText('Candidate 1');
    expect(screen.getByRole('button', { name: /^All 8$/ })).toBeTruthy();

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search boards and interviews' }), {
      target: { value: 'Candidate 1' },
    });
    expect(screen.getByRole('button', { name: /^All 1$/ })).toBeTruthy();

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search boards and interviews' }), {
      target: { value: 'nobody-home' },
    });
    expect(await screen.findByText('No rooms match “nobody-home”.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByText('Candidate 1')).toBeTruthy();
    expect(document.activeElement).toBe(
      screen.getByRole('searchbox', { name: 'Search boards and interviews' }),
    );
  });

  it('cancels delete on Escape and focuses confirm', async () => {
    mockList.mockResolvedValue({ ok: true as const, items: [session(1)] });
    render(<MyInterviewsPage />);
    await screen.findByText('Candidate 1');
    fireEvent.click(screen.getByRole('button', { name: 'Delete Candidate 1' }));
    const confirm = screen.getByRole('button', { name: 'Confirm delete Candidate 1' });
    expect(document.activeElement).toBe(confirm);
    fireEvent.keyDown(confirm, { key: 'Escape' });
    expect(screen.queryByRole('button', { name: 'Confirm delete Candidate 1' })).toBeNull();
  });

  it('refuses a mock when Resume Studio has no saved resume', async () => {
    authState.userId = 'user-1';
    authState.isAdmin = true;
    mockList.mockResolvedValue({ ok: true as const, items: [session(1)] });
    render(<MyInterviewsPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Mock from resume/ }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Save a resume/);
    expect(mockEnterCanvas).not.toHaveBeenCalled();
  });
});

describe('MyInterviewsPage tiered collaboration boards', () => {
  /** An open board: the allowance counts these, never ended ones. */
  const open = (index: number) => ({ ...session(index), status: 'active' });

  beforeEach(() => {
    authState.userId = 'user-1';
    authState.isAnonymous = false;
    authState.planId = 'free';
    mockEntitlements.effectivePlanId = 'free';
  });

  it('shows 0 of 1 active board used for a signed-in Free account with 0 boards', async () => {
    mockList.mockResolvedValue({ ok: true as const, items: [] });
    render(<MyInterviewsPage />);

    expect(await screen.findByText('0 of 1 active board used')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Upgrade' })).toBeNull();
  });

  it('shows 1 of 1 active board used with Upgrade button for a Free account with 1 board', async () => {
    mockList.mockResolvedValue({ ok: true as const, items: [open(1)] });
    render(<MyInterviewsPage />);

    expect(await screen.findByText('1 of 1 active board used')).toBeTruthy();
    const upgradeBtn = screen.getByRole('button', { name: 'Upgrade' });
    expect(upgradeBtn).toBeTruthy();

    fireEvent.click(upgradeBtn);
    expect(mockUpgradeOpen).toHaveBeenCalledWith(
      expect.objectContaining({
        source: 'collaboration-boards-badge',
        planId: 'pro',
      }),
    );
  });

  it('blocks creating a second board on Free and opens the upgrade dialog', async () => {
    mockList.mockResolvedValue({ ok: true as const, items: [open(1)] });
    render(<MyInterviewsPage />);
    await screen.findByText('1 of 1 active board used');

    fireEvent.change(screen.getByRole('textbox', { name: 'Board title' }), {
      target: { value: 'Second Board' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Create board/ }));

    expect(mockRequestStudyBoard).not.toHaveBeenCalled();
    expect(mockEnterCanvas).not.toHaveBeenCalled();
    expect(mockUpgradeOpen).toHaveBeenCalledWith(
      expect.objectContaining({
        source: 'collaboration-boards-limit',
        planId: 'pro',
        title: 'Upgrade to Pro for more boards',
        lede: expect.stringContaining('Free accounts include 1 active collaboration board'),
      }),
    );
  });

  it('preserves existing boards for grandfathered Free accounts and indicates the limit', async () => {
    mockList.mockResolvedValue({ ok: true as const, items: [open(1), open(2)] });
    render(<MyInterviewsPage />);

    expect(await screen.findByText('2 active boards (1 allowed on Free)')).toBeTruthy();
  });

  it('keeps the UI clean by default for Pro accounts with < 80% boards used', async () => {
    authState.planId = 'pro';
    mockEntitlements.effectivePlanId = 'pro';
    mockList.mockResolvedValue({
      ok: true as const,
      items: Array.from({ length: 10 }, (_, i) => open(i + 1)),
    });
    render(<MyInterviewsPage />);
    await screen.findByText(/^10 rooms/);

    expect(screen.queryByTestId('board-quota-badge')).toBeNull();
  });

  it('shows board counter for Pro accounts approaching the 50 board limit (>= 80%)', async () => {
    authState.planId = 'pro';
    mockEntitlements.effectivePlanId = 'pro';
    mockList.mockResolvedValue({
      ok: true as const,
      items: Array.from({ length: 45 }, (_, i) => open(i + 1)),
    });
    render(<MyInterviewsPage />);

    expect(await screen.findByText('45 of 50 active boards used')).toBeTruthy();
  });

  it('blocks creating more than 50 boards on Pro with max capacity alert', async () => {
    authState.planId = 'pro';
    mockEntitlements.effectivePlanId = 'pro';
    mockList.mockResolvedValue({
      ok: true as const,
      items: Array.from({ length: 50 }, (_, i) => open(i + 1)),
    });
    render(<MyInterviewsPage />);
    await screen.findByText('50 of 50 active boards used');

    fireEvent.change(screen.getByRole('textbox', { name: 'Board title' }), {
      target: { value: '51st Board' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Create board/ }));

    expect(mockRequestStudyBoard).not.toHaveBeenCalled();
    expect(mockEnterCanvas).not.toHaveBeenCalled();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('limit of 50 active collaboration boards');
  });

  it('does not count ended boards or the personal room against the Free allowance', async () => {
    mockList.mockResolvedValue({
      ok: true as const,
      items: [session(1), session(2), { ...open(3), roomCode: 'personal-room' }],
    });
    personalRoom.code = 'personal-room';
    render(<MyInterviewsPage />);

    expect(await screen.findByText('0 of 1 active board used')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Upgrade' })).toBeNull();
    fireEvent.change(screen.getByRole('textbox', { name: 'Board title' }), {
      target: { value: 'Next board' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Create board/ }));
    expect(mockUpgradeOpen).not.toHaveBeenCalled();
    expect(mockRequestStudyBoard).toHaveBeenCalledWith('Next board');
    personalRoom.code = '';
  });

  it('reads a comped account from its board allowance, not its plan id', async () => {
    // A comp or admin grant can hold the sold plan's 50 boards on a free plan id.
    const meter = mockEntitlements.meter;
    mockEntitlements.meter = (key: string) => ({
      ...meter(key),
      limit: key === 'interview_boards' ? 50 : 0,
    });
    mockList.mockResolvedValue({
      ok: true as const,
      items: Array.from({ length: 45 }, (_, i) => open(i + 1)),
    });
    render(<MyInterviewsPage />);

    expect(await screen.findByText('45 of 50 active boards used')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Upgrade' })).toBeNull();
    mockEntitlements.meter = meter;
  });

  it('shows no allowance badge while the board allowance is unknown', async () => {
    const meter = mockEntitlements.meter;
    mockEntitlements.meter = (key: string) => ({ ...meter(key), limit: 0 });
    mockList.mockResolvedValue({ ok: true as const, items: [open(1)] });
    render(<MyInterviewsPage />);

    await screen.findByText(/^1 room/);
    expect(screen.queryByTestId('board-quota-badge')).toBeNull();
    mockEntitlements.meter = meter;
  });

  it('uses the server active count when the loaded window has no open boards', async () => {
    mockList.mockResolvedValue({
      ok: true as const,
      items: [session(1)],
      total: 1,
      activeCount: 1,
    });
    render(<MyInterviewsPage />);

    expect(await screen.findByText('1 of 1 active board used')).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: 'Board title' }), {
      target: { value: 'Another' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Create board/ }));
    expect(mockRequestStudyBoard).not.toHaveBeenCalled();
    expect(mockUpgradeOpen).toHaveBeenCalled();
  });

  it('keeps the capacity message when a delete is cancelled', async () => {
    authState.planId = 'pro';
    mockEntitlements.effectivePlanId = 'pro';
    mockList.mockResolvedValue({
      ok: true as const,
      items: [session(1)],
      total: 1,
      activeCount: 50,
    });
    render(<MyInterviewsPage />);
    await screen.findByText('50 of 50 active boards used');
    fireEvent.change(screen.getByRole('textbox', { name: 'Board title' }), {
      target: { value: 'One more' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Create board/ }));
    expect(await screen.findByText(/limit of 50 active collaboration boards/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Delete Candidate 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Keep Candidate 1' }));
    expect(screen.getByText(/limit of 50 active collaboration boards/)).toBeTruthy();
  });
});

describe('MyInterviewsPage archive', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockEnsureSignedInAccount.mockResolvedValue('profile-1');
    authState.isAnonymous = false;
  });

  function listByView(working: unknown[], archived: unknown[]) {
    mockList.mockImplementation((opts?: { archived?: boolean }) =>
      opts?.archived
        ? { ok: true, items: archived, total: archived.length, archivedCount: archived.length }
        : { ok: true, items: working, total: working.length, archivedCount: archived.length },
    );
  }

  it('archives a live room without ending it and lists it under Archived', async () => {
    const live = liveSession(1);
    const archivedLive = { ...live, archivedAt: '2026-11-02T12:00:00.000Z' };
    listByView([live, session(2)], []);
    mockArchive.mockImplementation(async () => {
      listByView([session(2)], [archivedLive]);
      return { ok: true, status: 200, data: { id: 'session-1', archived: true } };
    });
    render(<MyInterviewsPage />);
    await screen.findByText('Candidate 1');
    expect(mockList).toHaveBeenCalledWith(expect.not.objectContaining({ archived: true }));

    fireEvent.click(screen.getByRole('button', { name: 'Archive Candidate 1' }));
    // A live room asks first: guests can still join it once archived.
    expect(mockArchive).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm archive Candidate 1' }));
    await waitFor(() => expect(mockArchive).toHaveBeenCalledWith('session-1', true));
    await waitFor(() => expect(screen.queryByText('Candidate 1')).toBeNull());
    expect(screen.getByText('Candidate 2')).toBeTruthy();
    expect(mockDelete).not.toHaveBeenCalled();

    const toggle = await screen.findByRole('button', { name: /Archived\s*1/ });
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(await screen.findByText('Candidate 1')).toBeTruthy();
    expect(screen.queryByText('Candidate 2')).toBeNull();
    expect(mockList).toHaveBeenLastCalledWith(expect.objectContaining({ archived: true }));
    // Still live: archive only filed it away.
    expect(screen.getByRole('button', { name: 'Open room for Candidate 1' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Restore Candidate 1' })).toBeTruthy();
  });

  it('keeps archived live rooms out of the hero live badge', async () => {
    const archivedLive = { ...liveSession(5), archivedAt: '2026-11-02T12:00:00.000Z' };
    listByView([session(2)], [archivedLive]);
    const { container } = render(<MyInterviewsPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Archived\s*1/ }));
    expect(await screen.findByText('Candidate 5')).toBeTruthy();
    expect(container.querySelector('.study-hub-hero__live-badge')).toBeNull();
  });

  it('restores an archived room back to the working list', async () => {
    const archivedRow = { ...session(3), archivedAt: '2026-11-02T12:00:00.000Z' };
    listByView([], [archivedRow]);
    mockArchive.mockImplementation(async () => {
      listByView([session(3)], []);
      return { ok: true, status: 200, data: { id: 'session-3', archived: false } };
    });
    render(<MyInterviewsPage />);
    // The working list is empty, but the archive toggle stays reachable.
    fireEvent.click(await screen.findByRole('button', { name: /Archived\s*1/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Restore Candidate 3' }));
    await waitFor(() => expect(mockArchive).toHaveBeenCalledWith('session-3', false));
    expect(await screen.findByText('No archived rooms')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Archived/ }));
    expect(await screen.findByText('Candidate 3')).toBeTruthy();
  });

  it('explains an archive the server refused and keeps the row', async () => {
    listByView([session(4)], []);
    mockArchive.mockResolvedValue({ ok: false, status: 500, error: 'boom' });
    render(<MyInterviewsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Archive Candidate 4' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText('Candidate 4')).toBeTruthy();
  });
});
