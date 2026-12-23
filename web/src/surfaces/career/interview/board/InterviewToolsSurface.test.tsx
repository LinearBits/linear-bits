/** @vitest-environment happy-dom */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { setToolsOnBoard } from './ideaToolCards';
import {
  EMPTY_SHARED_RAIL,
  OPEN_TOOL_PANEL_EVENT,
  isToolPinned,
  openToolPanel,
  pinTool,
  publishRailSnapshot,
  unpinTool,
} from './boardToolRail';
import { REVEAL_INTERVIEW_PANEL_EVENT, publishDockPanels } from './ideaInterviewPanels';
import { InterviewToolsSurface } from './InterviewToolsSurface';
import { writeInterviewToolQuery } from './interviewToolQuery';

const NO_RAIL = { tools: new Set<never>(), shared: EMPTY_SHARED_RAIL, sharedLayer: false };
/** The stage's board (and its rail) is mounted beside the Tools view. */
const BOARD_RAIL = { ...NO_RAIL, present: true, canEdit: true, available: true };

afterEach(() => {
  // Unmount first: the toolkit store writes its last state to storage as it goes.
  cleanup();
  localStorage.clear();
  writeInterviewToolQuery(null);
  act(() => setToolsOnBoard([]));
  act(() => publishRailSnapshot(NO_RAIL));
});

describe('InterviewToolsSurface', () => {
  it('opens Planning Poker from Tools and returns to the gallery', async () => {
    render(<InterviewToolsSurface active />);
    fireEvent.click(screen.getByRole('button', { name: 'Open Planning poker' }));
    expect(await screen.findByRole('group', { name: 'Team' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'All tools' }));
    expect(screen.queryByRole('group', { name: 'Team' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Open Planning poker' })).toBeTruthy();
  });

  it('opens a shared code directly in Tools', async () => {
    render(<InterviewToolsSurface active initialPokerCode="WXYZ" />);
    expect(await screen.findByRole('group', { name: 'Team' })).toBeTruthy();
    expect((screen.getByLabelText('ROOM CODE') as HTMLInputElement).value).toBe('WXYZ');
  });

  it('keeps an estimate draft while another board view is shown', async () => {
    const { container, rerender } = render(<InterviewToolsSurface active />);
    fireEvent.click(screen.getByRole('button', { name: 'Open Planning poker' }));
    await screen.findByRole('group', { name: 'Team' });
    fireEvent.click(screen.getByRole('button', { name: 'Backlog' }));
    fireEvent.change(screen.getByPlaceholderText('Story title or ticket #…'), {
      target: { value: 'Login' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add story' }));

    rerender(<InterviewToolsSurface active={false} />);
    expect((container.querySelector('.interview-tools-surface') as HTMLElement).style.display).toBe(
      'none',
    );
    rerender(<InterviewToolsSurface active />);
    expect(screen.getAllByText(/Now estimating/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Login').length).toBeGreaterThan(0);
  });

  it('opens and interacts with the Interview Stage Timer', async () => {
    render(<InterviewToolsSurface active />);
    fireEvent.click(screen.getByRole('button', { name: 'Open Stage timer' }));

    // Each tool is its own chunk: the first open waits for it.
    expect(await screen.findByRole('region', { name: 'Stage timer' })).toBeTruthy();
    expect(screen.getAllByText('Introduction & Warmup').length).toBeGreaterThan(0);

    const playBtn = screen.getByRole('button', { name: 'Start timer' });
    fireEvent.click(playBtn);
    expect(screen.getByRole('button', { name: 'Pause timer' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'All tools' }));
    expect(screen.queryByRole('region', { name: 'Stage timer' })).toBeNull();
  });

  it('opens and interacts with the Candidate Scorecard', async () => {
    render(<InterviewToolsSurface active />);
    fireEvent.click(screen.getByRole('button', { name: 'Open Scorecard' }));

    expect(await screen.findByRole('region', { name: 'Scorecard' })).toBeTruthy();
    expect(screen.getByText('Structured candidate evaluation')).toBeTruthy();

    // Rate a criterion
    const solidButtons = screen.getAllByRole('radio', { name: /3 Solid/i });
    expect(solidButtons.length).toBeGreaterThan(0);
    fireEvent.click(solidButtons[0]!);

    // Check score calculation updated
    expect(screen.queryByText('—')).toBeNull();

    // Back to gallery
    fireEvent.click(screen.getByRole('button', { name: 'All tools' }));
    expect(screen.queryByRole('region', { name: 'Scorecard' })).toBeNull();
  });

  it('opens and searches the Question Bank', async () => {
    render(<InterviewToolsSurface active />);
    fireEvent.click(screen.getByRole('button', { name: 'Open Question bank' }));

    expect(await screen.findByRole('region', { name: 'Question bank' })).toBeTruthy();
    const searchInput = screen.getByLabelText('Search questions');
    fireEvent.change(searchInput, { target: { value: 'cache' } });

    expect(screen.getByText(/LRU cache/i)).toBeTruthy();

    // Switch tool via top tabs directly to timer
    const timerTab = screen.getByRole('tab', { name: /Stage timer/ });
    fireEvent.click(timerTab);
    expect(await screen.findByRole('region', { name: 'Stage timer' })).toBeTruthy();
  });

  it('lists nine tools in three sections with a session control', () => {
    render(<InterviewToolsSurface active />);
    expect(screen.getByText('Estimate & decide')).toBeTruthy();
    expect(screen.getByText('Run the session')).toBeTruthy();
    expect(screen.getByText('Evaluate & reflect')).toBeTruthy();
    for (const name of [
      'Planning poker',
      'Live polls',
      'Random picker',
      'Stage timer',
      'Session notes',
      'Icebreakers & pulse',
      'Scorecard',
      'Question bank',
      'Retro board',
    ]) {
      expect(screen.getByRole('button', { name: `Open ${name}` })).toBeTruthy();
    }
    expect(screen.getByRole('button', { name: 'Go live' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /People and chat \(1 in session\)/ })).toBeTruthy();
  });

  it('runs a live poll end to end in solo mode', async () => {
    render(<InterviewToolsSurface active />);
    fireEvent.click(screen.getByRole('button', { name: 'Open Live polls' }));
    const region = await screen.findByRole('region', { name: 'Live polls' });
    fireEvent.click(within(region).getByRole('radio', { name: 'Hire call' }));
    fireEvent.click(within(region).getByRole('button', { name: 'Launch poll' }));
    const poll = within(region).getByRole('region', {
      name: 'Initial hire call for this candidate?',
    });
    fireEvent.click(within(poll).getByRole('radio', { name: /Strong hire/ }));
    expect(
      within(poll)
        .getByRole('radio', { name: /Strong hire/ })
        .getAttribute('aria-checked'),
    ).toBe('true');
    expect(within(poll).getByText('1 · 100%')).toBeTruthy();
    fireEvent.click(within(poll).getByRole('button', { name: 'Close' }));
    expect(within(poll).getByRole('button', { name: 'Reopen' })).toBeTruthy();
  });

  it('adds retro cards, votes in the vote phase, and logs an action item', async () => {
    render(<InterviewToolsSurface active />);
    fireEvent.click(screen.getByRole('button', { name: 'Open Retro board' }));
    const region = await screen.findByRole('region', { name: 'Retro board' });
    fireEvent.change(within(region).getByRole('textbox', { name: 'Add card to Start' }), {
      target: { value: 'Pair on reviews' },
    });
    fireEvent.click(within(region).getByRole('button', { name: 'Add card to Start' }));
    expect(within(region).getByText('Pair on reviews')).toBeTruthy();
    fireEvent.click(within(region).getByRole('tab', { name: 'Vote' }));
    fireEvent.click(within(region).getByRole('button', { name: /0 votes, add a vote/ }));
    expect(within(region).getByText(/2 of 3 votes left/)).toBeTruthy();
    fireEvent.change(within(region).getByLabelText('New action item'), {
      target: { value: 'Book the pairing slot' },
    });
    fireEvent.click(within(region).getByRole('button', { name: 'Add' }));
    expect(within(region).getByText('Book the pairing slot')).toBeTruthy();
  });

  it('logs a bank question into the shared session notes', async () => {
    render(<InterviewToolsSurface active />);
    fireEvent.click(screen.getByRole('button', { name: 'Open Question bank' }));
    fireEvent.change(await screen.findByLabelText('Search questions'), {
      target: { value: 'LRU' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Ask in session: lru-cache/ }));
    expect(screen.getByText('Asked')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Session notes' }));
    const notes = await screen.findByRole('region', { name: 'Session notes' });
    expect(within(notes).getByText(/LRU cache/i)).toBeTruthy();
    fireEvent.change(within(notes).getByRole('textbox', { name: 'Add to Decisions' }), {
      target: { value: 'Advance to onsite' },
    });
    fireEvent.click(within(notes).getByRole('button', { name: 'Add to Decisions' }));
    expect(within(notes).getByText('Advance to onsite')).toBeTruthy();
  });

  it('checks in on the pulse and picks a name', async () => {
    render(<InterviewToolsSurface active />);
    fireEvent.click(screen.getByRole('button', { name: 'Open Icebreakers & pulse' }));
    const pulse = await screen.findByRole('region', { name: 'Icebreakers & pulse' });
    fireEvent.click(within(pulse).getByRole('button', { name: 'Pick a prompt' }));
    expect(within(pulse).getByRole('button', { name: 'Another one' })).toBeTruthy();
    fireEvent.click(within(pulse).getByRole('radio', { name: /Good/ }));
    expect(within(pulse).getByText('4.0')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Random picker' }));
    const picker = await screen.findByRole('region', { name: 'Random picker' });
    fireEvent.change(within(picker).getByLabelText('Add a name'), { target: { value: 'Zed' } });
    fireEvent.click(within(picker).getByRole('button', { name: 'Add name' }));
    expect(within(picker).getByText('2 in the hat')).toBeTruthy();
    fireEvent.click(within(picker).getByRole('button', { name: 'Pick someone' }));
    expect(within(picker).getByText('Drawing…')).toBeTruthy();
    expect(within(picker).getByRole('region', { name: 'Already picked' })).toBeTruthy();
  });

  it('shows the stage timer template picker and editor for the facilitator', async () => {
    render(<InterviewToolsSurface active />);
    fireEvent.click(screen.getByRole('button', { name: 'Open Stage timer' }));
    fireEvent.change(screen.getByLabelText('Schedule template'), {
      target: { value: 'behavioral-30' },
    });
    expect(screen.getAllByText('Ownership Story').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Edit stages' }));
    fireEvent.change(screen.getByLabelText('New stage name'), { target: { value: 'Pairing' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect((screen.getByLabelText('Stage 6 name') as HTMLInputElement).value).toBe('Pairing');
  });

  it('keeps the scorecard draft across a remount and offers panel calibration', () => {
    const { unmount } = render(<InterviewToolsSurface active />);
    fireEvent.click(screen.getByRole('button', { name: 'Open Scorecard' }));
    fireEvent.change(screen.getByLabelText('Candidate Name'), { target: { value: 'Alex' } });
    expect(screen.getByRole('region', { name: 'Panel calibration' })).toBeTruthy();
    unmount();
    render(<InterviewToolsSurface active />);
    expect(screen.getByRole('region', { name: 'Scorecard' })).toBeTruthy();
    expect((screen.getByLabelText('Candidate Name') as HTMLInputElement).value).toBe('Alex');
  });

  it('sends the Scorecard and Question bank to the dock while it serves them', () => {
    const runtime = createTestRuntime();
    const asked: unknown[] = [];
    const listener = (event: Event) => asked.push((event as CustomEvent).detail);
    window.addEventListener(REVEAL_INTERVIEW_PANEL_EVENT, listener);
    act(() => publishDockPanels(['scorecard', 'questions'], runtime));
    try {
      render(
        <RuntimeProvider runtime={runtime}>
          <InterviewToolsSurface active requestedTool={{ tool: 'rubric' }} />
        </RuntimeProvider>,
      );
      expect(screen.queryByRole('region', { name: 'Scorecard' })).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Open Question bank' }));
      expect(screen.getByRole('button', { name: 'Open Scorecard' })).toBeTruthy();
      expect(asked).toEqual([
        { panel: 'scorecard', add: false },
        { panel: 'questions', add: false },
      ]);
      // Tools the dock does not serve still open here.
      fireEvent.click(screen.getByRole('button', { name: 'Open Stage timer' }));
      expect(screen.getByRole('region', { name: 'Stage timer' })).toBeTruthy();
    } finally {
      window.removeEventListener(REVEAL_INTERVIEW_PANEL_EVENT, listener);
      act(() => publishDockPanels([], runtime));
    }
  });

  it('opens the tool the pinned HUD asks for, again after leaving it', () => {
    const { rerender } = render(<InterviewToolsSurface active requestedTool={{ tool: 'timer' }} />);
    expect(screen.getByRole('region', { name: 'Stage timer' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'All tools' }));
    expect(screen.queryByRole('region', { name: 'Stage timer' })).toBeNull();

    rerender(<InterviewToolsSurface active requestedTool={{ tool: 'timer' }} />);
    expect(screen.getByRole('region', { name: 'Stage timer' })).toBeTruthy();
  });

  it('pins a tool to the rail from the gallery and from the open tool', () => {
    const runtime = createTestRuntime();
    const requests: unknown[] = [];
    const listener = (event: Event) => requests.push((event as CustomEvent).detail);
    window.addEventListener(OPEN_TOOL_PANEL_EVENT, listener);
    act(() => publishRailSnapshot(BOARD_RAIL, runtime));
    render(
      <RuntimeProvider runtime={runtime}>
        <InterviewToolsSurface active />
      </RuntimeProvider>,
    );
    // Every tool pins to the board's rail.
    expect(screen.getAllByRole('button', { name: /^Pin .* to the rail$/ })).toHaveLength(9);
    const polls = screen.getByRole('button', { name: 'Open Live polls' }).parentElement!;
    fireEvent.click(within(polls).getByRole('button', { name: 'Pin Live polls to the rail' }));
    expect(requests).toEqual([{ tool: 'polls', pin: true }]);
    expect(isToolPinned('polls', runtime)).toBe(true);

    act(() => pinTool('retro'));
    unpinTool('polls');
    fireEvent.click(screen.getByRole('button', { name: 'Open Retro board' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open Retro board beside the board' }));
    // Already on the rail: it opens there, and stays pinned as it was.
    expect(requests.at(-1)).toEqual({ tool: 'retro', pin: false });
    window.removeEventListener(OPEN_TOOL_PANEL_EVENT, listener);
    unpinTool('polls');
    unpinTool('retro');
    openToolPanel(null, runtime);
  });

  it('opens a tool the host pinned for everyone without pinning it again for this person', () => {
    const runtime = createTestRuntime();
    const requests: unknown[] = [];
    const listener = (event: Event) => requests.push((event as CustomEvent).detail);
    window.addEventListener(OPEN_TOOL_PANEL_EVENT, listener);
    act(() =>
      publishRailSnapshot(
        {
          ...BOARD_RAIL,
          tools: new Set(['polls'] as const),
          shared: { ...EMPTY_SHARED_RAIL, pins: ['polls'] },
          sharedLayer: true,
        },
        runtime,
      ),
    );
    render(
      <RuntimeProvider runtime={runtime}>
        <InterviewToolsSurface active />
      </RuntimeProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open Live polls' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open Live polls beside the board' }));
    expect(requests).toEqual([{ tool: 'polls', pin: false }]);
    window.removeEventListener(OPEN_TOOL_PANEL_EVENT, listener);
    // Once the host unpins it for everyone it leaves this person's rail too.
    act(() => publishRailSnapshot(BOARD_RAIL, runtime));
    expect(isToolPinned('polls', runtime)).toBe(false);
    openToolPanel(null, runtime);
  });

  it('offers no pinning where there is no board rail', () => {
    render(<InterviewToolsSurface active />);
    expect(screen.queryAllByRole('button', { name: /^Pin .* to the rail$/ })).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Open Live polls' }));
    expect(screen.queryByRole('button', { name: 'Put results on the board' })).toBeNull();
  });

  it('says how many result cards the board added, or why none', async () => {
    const added: unknown[] = [];
    const board = (event: Event) => {
      const detail = (event as CustomEvent<{ notes: unknown[]; added?: number }>).detail;
      added.push(detail.notes.length);
      detail.added = detail.notes.length;
    };
    const runtime = createTestRuntime();
    act(() => publishRailSnapshot(BOARD_RAIL, runtime));
    render(
      <RuntimeProvider runtime={runtime}>
        <InterviewToolsSurface active requestedTool={{ tool: 'notes' }} />
      </RuntimeProvider>,
    );
    const notes = await screen.findByRole('region', { name: 'Session notes' });
    fireEvent.change(within(notes).getByRole('textbox', { name: 'Add to Decisions' }), {
      target: { value: 'Advance to onsite' },
    });
    fireEvent.click(within(notes).getByRole('button', { name: 'Add to Decisions' }));

    // No board takes them: nothing claims they landed.
    const results = () => screen.getByRole('button', { name: 'Put results on the board' });
    fireEvent.click(results());
    expect(results().textContent).toMatch(/^Open the board to add th(is|ese)$/);

    window.addEventListener('linear-pad:push-notes-to-board', board);
    try {
      fireEvent.click(results());
    } finally {
      window.removeEventListener('linear-pad:push-notes-to-board', board);
    }
    // One push for every card: one undo step on the board.
    expect(added).toHaveLength(1);
    expect(results().textContent).toMatch(/^Added \d+ cards?$/);
  });

  it('previews a tool’s live state on hover', () => {
    vi.useFakeTimers();
    try {
      render(<InterviewToolsSurface active />);
      fireEvent.pointerEnter(screen.getByRole('button', { name: 'Open Session notes' }), {
        pointerType: 'mouse',
      });
      act(() => vi.advanceTimersByTime(500));
      expect(screen.getByRole('tooltip').textContent).toContain('0 agenda items · 0 decisions');
    } finally {
      vi.useRealTimers();
    }
  });
});
