/**
 * @vitest-environment happy-dom
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InterviewConsoleBar } from './InterviewConsoleBar';

const mocks = vi.hoisted(() => ({
  goHome: vi.fn(),
  collab: {
    isCollaborating: false,
    isHost: true,
    room: null as string | null,
    session: { sessionId: null as string | null },
  },
  start: vi.fn(),
  requestPrepSectionFocus: vi.fn(),
  starting: false,
  error: null as string | null,
  signInRequired: false,
  readiness: [
    { id: 'problem', label: 'Problem selected', done: true, panelKind: 'brief', detail: 'Two Sum' },
    {
      id: 'rubric',
      label: 'Rubric configured',
      done: false,
      panelKind: 'rubric',
      detail: 'Missing scoring',
    },
  ],
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ goHome: mocks.goHome }),
}));

vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => mocks.collab,
}));

vi.mock('./StudioSessionProvider', () => ({
  useStudioSessionData: () => ({
    brief: { candidate: 'Alice', role: 'Staff Eng', company: 'Linear' },
  }),
}));

vi.mock('@/store/session/guestSessionStore', () => ({
  useGuestSessionContext: () => ({ title: 'Interview', roomCode: null }),
}));

vi.mock('./studioStore', () => ({
  useStudioField: () => false,
  setStudioOverlay: vi.fn(),
  toggleStudioOverlay: vi.fn(),
}));

vi.mock('@/store/interview/prepDraftStore', () => ({
  usePrepDraft: () => ({
    problemId: 'two-sum',
    candidate: 'Alice',
    role: 'Staff Eng',
    company: 'Linear',
    rubricTemplateId: 'standard',
  }),
  usePrepConfig: () => ({}),
  usePrepDraftField: (field: string) => (field === 'candidate' ? 'Alice' : ''),
  computePrepReadiness: () => mocks.readiness,
}));

vi.mock('./panels/prep/PrepLaunchPanel', () => ({
  usePrepStart: () => ({
    starting: mocks.starting,
    error: mocks.error,
    signInRequired: mocks.signInRequired,
    start: mocks.start,
  }),
  requestPrepSectionFocus: mocks.requestPrepSectionFocus,
}));

vi.mock('./TransportClock', () => ({ TransportClock: () => <div data-testid="clock" /> }));
vi.mock('./RoomRoster', () => ({ RoomRoster: () => null }));
vi.mock('./AdmissionRoster', () => ({
  AdmissionRoster: () => <span data-testid="admission-control" />,
}));
vi.mock('./SessionActions', () => ({ SessionActions: () => null }));
vi.mock('./ConsoleMoreMenu', () => ({ ConsoleMoreMenu: () => null }));
vi.mock('./SessionHealthStrip', () => ({ SessionHealthStrip: () => null }));
vi.mock('./QuestionCueChip', () => ({ QuestionCueChip: () => null }));
vi.mock('./QuickNotePopover', () => ({ QuickNotePopover: () => null }));
vi.mock('./RecordMenu', () => ({ RecordMenu: () => null }));
vi.mock('./ConsoleSettingsSheet', () => ({ ConsoleSettingsSheet: () => null }));
vi.mock('./ShortcutsSheet', () => ({ ShortcutsSheet: () => null }));
vi.mock('../CandidateSessionSummary', () => ({ CandidateSessionSummary: () => null }));
vi.mock('../board/BoardViewSwitch', () => ({ BoardViewSwitch: () => null }));
vi.mock('../board/PinMenu', () => ({ PinMenu: () => null }));

describe('InterviewConsoleBar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.starting = false;
    mocks.error = null;
    mocks.signInRequired = false;
    mocks.collab = {
      isCollaborating: false,
      isHost: true,
      room: null,
      session: { sessionId: null },
    };
    mocks.readiness = [
      {
        id: 'problem',
        label: 'Problem selected',
        done: true,
        panelKind: 'brief',
        detail: 'Two Sum',
      },
      {
        id: 'rubric',
        label: 'Rubric configured',
        done: false,
        panelKind: 'rubric',
        detail: 'Missing scoring',
      },
    ];
  });

  it('renders interview title and identity', () => {
    render(<InterviewConsoleBar />);
    expect(screen.getByText('Alice')).toBeTruthy();
    expect(screen.getByText(/Staff Eng · Linear/)).toBeTruthy();
  });

  it('keeps the host admission control mounted even when the Room panel is closed', () => {
    mocks.collab = {
      isCollaborating: true,
      isHost: true,
      room: 'ROOM1',
      session: { sessionId: 'session-1' },
    };
    render(<InterviewConsoleBar />);
    expect(screen.getByTestId('admission-control')).toBeTruthy();
  });

  it('marks the bar for an edge fade when its controls scroll past the edge', async () => {
    render(<InterviewConsoleBar />);
    await act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
    // happy-dom lays nothing out, so nothing overflows: the cue is measured, and off.
    expect(screen.getByTestId('studio-transport').dataset.scrollCueX).toBe('none');
  });

  it('triggers home navigation when clicking the home button', () => {
    render(<InterviewConsoleBar />);
    const homeBtn = screen.getByRole('button', { name: 'Back to home' });
    fireEvent.click(homeBtn);
    expect(mocks.goHome).toHaveBeenCalledTimes(1);
  });

  it('shows readiness score pill and toggles the readiness checklist popover', () => {
    render(<InterviewConsoleBar />);
    const pill = screen.getByTestId('prep-readiness-pill');
    expect(pill.textContent).toContain('1/2');

    // Open readiness popover
    fireEvent.click(pill);
    expect(screen.getByTestId('prep-readiness-popover')).toBeTruthy();
    expect(screen.getByText('Room Readiness')).toBeTruthy();
    expect(screen.getByText('Problem selected')).toBeTruthy();
    expect(screen.getByText('Rubric configured')).toBeTruthy();

    // Clicking readiness item deep links to section and closes popover
    fireEvent.click(screen.getByText('Rubric configured'));
    expect(mocks.requestPrepSectionFocus).toHaveBeenCalledWith('rubric');
    expect(screen.queryByTestId('prep-readiness-popover')).toBeNull();
  });

  it('opens readiness popover when clicking start with gaps', () => {
    render(<InterviewConsoleBar />);
    const startBtn = screen.getByTestId('prep-header-start');
    fireEvent.click(startBtn);

    // Because there are gaps, it opens the popover instead of blindly starting
    expect(screen.getByTestId('prep-readiness-popover')).toBeTruthy();
    expect(mocks.start).not.toHaveBeenCalled();

    // Starting anyway calls start
    const startAnyway = screen.getByRole('button', { name: /Start anyway/i });
    fireEvent.click(startAnyway);
    expect(mocks.start).toHaveBeenCalledTimes(1);
  });

  it('starts on the second press of Start while the readiness checklist is open', () => {
    render(<InterviewConsoleBar />);
    const startBtn = screen.getByTestId('prep-header-start');
    fireEvent.click(startBtn);
    expect(screen.getByTestId('prep-readiness-popover')).toBeTruthy();

    // A real press: pointerdown reaches the outside-click guard before click.
    fireEvent.pointerDown(startBtn);
    fireEvent.click(startBtn);
    expect(mocks.start).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('prep-readiness-popover')).toBeNull();
  });

  it('opens sign-in, not the readiness gaps, when the host has no account', () => {
    mocks.signInRequired = true;
    render(<InterviewConsoleBar />);
    const startBtn = screen.getByTestId('prep-header-start');
    expect(startBtn.textContent).toContain('Sign in free to go live');

    fireEvent.click(startBtn);
    // `start()` is the sign-in control for an anonymous host; the gaps popover
    // would send them to fill prep cards for a room they cannot open yet.
    expect(mocks.start).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('prep-readiness-popover')).toBeNull();
  });

  it('displays start error, allows dismiss and retry when all ready', () => {
    mocks.readiness = [
      {
        id: 'problem',
        label: 'Problem selected',
        done: true,
        panelKind: 'brief',
        detail: 'Two Sum',
      },
    ];
    mocks.error = 'Failed to create room';
    render(<InterviewConsoleBar />);

    expect(screen.getByTestId('prep-start-error')).toBeTruthy();
    expect(screen.getByText(/Failed to create room/)).toBeTruthy();

    const retryBtn = screen.getByRole('button', { name: 'Try again' });
    fireEvent.click(retryBtn);
    expect(mocks.start).toHaveBeenCalledTimes(1);

    const dismissBtn = screen.getByRole('button', { name: 'Dismiss start error' });
    fireEvent.click(dismissBtn);
    expect(screen.queryByTestId('prep-start-error')).toBeNull();
  });
});
