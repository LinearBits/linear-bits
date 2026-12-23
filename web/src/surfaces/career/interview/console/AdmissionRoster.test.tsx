/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { AdmissionRoster } from './AdmissionRoster';

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  approve: vi.fn(),
  kick: vi.fn(),
  collab: { session: { sessionId: 'sess-1' }, isHost: true, isCollaborating: true },
}));

vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => mocks.collab,
}));

vi.mock('@/platform/api/interviewApi', () => ({
  listInterviewParticipants: mocks.list,
  approveInterviewParticipant: mocks.approve,
  kickInterviewParticipant: mocks.kick,
}));

const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

beforeEach(() => {
  vi.useFakeTimers();
  mocks.collab.session.sessionId = 'sess-1';
  mocks.list.mockReset().mockResolvedValue({ ok: true, status: 200, data: [] });
  mocks.approve.mockReset();
  mocks.kick.mockReset();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('AdmissionRoster polling', () => {
  // The relay refuses a guest's WebSocket until the host approves them, so room
  // presence never announces a pending join: this poll is how the host hears of one.
  it('keeps the 3s cadence while nobody is waiting', async () => {
    render(<AdmissionRoster />);
    await advance(0);
    expect(mocks.list).toHaveBeenCalledTimes(1);

    await advance(3_000);
    expect(mocks.list).toHaveBeenCalledTimes(2);
  });

  it('polls once for every copy of the roster on screen, and admits in all of them', async () => {
    mocks.list.mockResolvedValue({
      ok: true,
      status: 200,
      data: [
        { profileId: 'guest-1', role: 'guest', admissionStatus: 'pending', displayName: 'Ada' },
      ],
    });
    mocks.approve.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        profileId: 'guest-1',
        role: 'guest',
        admissionStatus: 'approved',
        displayName: 'Ada',
      },
    });
    // The board's topbar alert and the Shared Desk's full list, side by side.
    const runtime = createTestRuntime();
    render(
      <RuntimeProvider runtime={runtime}>
        <AdmissionRoster compact />
        <AdmissionRoster />
      </RuntimeProvider>,
    );
    await advance(0);
    expect(mocks.list).toHaveBeenCalledTimes(1);
    await advance(3_000);
    expect(mocks.list).toHaveBeenCalledTimes(2);

    // The refill after the admit still says pending: the admit's own answer wins.
    mocks.list.mockReturnValueOnce(new Promise(() => undefined));
    fireEvent.click(within(screen.getByTestId('interview-admission-alert')).getByText('Admit'));
    await advance(0);
    expect(screen.queryByTestId('interview-admission-alert')).toBeNull();
    expect(screen.getByTestId('interview-admission-roster').textContent).toContain('in room');
  });

  it('backs off while the roster endpoint fails', async () => {
    mocks.list.mockResolvedValue({ ok: false, status: 503, error: 'unavailable' });
    render(<AdmissionRoster />);
    await advance(0);
    expect(mocks.list).toHaveBeenCalledTimes(1);

    await advance(3_000);
    expect(mocks.list).toHaveBeenCalledTimes(1);
    await advance(3_000);
    expect(mocks.list).toHaveBeenCalledTimes(2);
  });

  it('exposes an immediate admit action in the always-visible room chrome', async () => {
    mocks.list.mockResolvedValue({
      ok: true,
      status: 200,
      data: [
        { profileId: 'guest-1', role: 'guest', admissionStatus: 'pending', displayName: 'Ada' },
      ],
    });
    mocks.approve.mockResolvedValue({ ok: true, status: 200 });
    render(<AdmissionRoster compact />);
    await advance(0);
    expect(screen.getByTestId('interview-admission-alert').textContent).toContain('Ada waiting');
    fireEvent.click(screen.getByRole('button', { name: 'Admit' }));
    await advance(0);
    expect(mocks.approve).toHaveBeenCalledWith('sess-1', 'guest-1');
  });

  it('an admit that settles after the roster closed leaves nothing for the next one to show', async () => {
    const pending = {
      ok: true,
      status: 200,
      data: [
        { profileId: 'guest-1', role: 'guest', admissionStatus: 'pending', displayName: 'Ada' },
      ],
    };
    mocks.list.mockResolvedValue(pending);
    let settle: (value: unknown) => void = () => {};
    mocks.approve.mockReturnValue(new Promise((resolve) => (settle = resolve)));
    const first = render(<AdmissionRoster compact />);
    await advance(0);
    fireEvent.click(screen.getByRole('button', { name: 'Admit' }));
    first.unmount();
    // The admit lands with the roster gone; its follow-up read must not park rows.
    await act(async () => {
      settle({ ok: true, status: 200 });
      await vi.advanceTimersByTimeAsync(0);
    });
    const calls = mocks.list.mock.calls.length;

    mocks.list.mockReturnValue(new Promise(() => {}));
    render(<AdmissionRoster compact />);
    await advance(0);
    expect(mocks.list).toHaveBeenCalledTimes(calls + 1);
    // Until this copy's own read answers, nobody is shown waiting.
    expect(screen.queryByTestId('interview-admission-alert')).toBeNull();
  });

  it('does not show another session’s pending guest after the host switches rooms', async () => {
    mocks.list.mockImplementation(async (sessionId: string) => ({
      ok: true,
      status: 200,
      data:
        sessionId === 'sess-1'
          ? [
              {
                profileId: 'guest-1',
                role: 'guest',
                admissionStatus: 'pending',
                displayName: 'Ada',
              },
            ]
          : [],
    }));
    const view = render(<AdmissionRoster compact />);
    await advance(0);
    expect(screen.getByText(/Ada waiting/)).toBeTruthy();
    mocks.collab.session.sessionId = 'sess-2';
    view.rerender(<AdmissionRoster compact />);
    expect(screen.queryByText(/Ada waiting/)).toBeNull();
  });

  it('warns the host when roster requests repeatedly throw', async () => {
    mocks.list.mockRejectedValue(new Error('offline'));
    render(<AdmissionRoster compact />);
    await advance(0);
    await advance(6_000);
    expect(screen.getByRole('alert').textContent).toContain('Waiting guests may not be listed');
  });
});

describe('AdmissionRoster guest allowance', () => {
  it('names the plan limit when the host admits one guest too many', async () => {
    mocks.list.mockResolvedValue({
      ok: true,
      status: 200,
      data: [
        { profileId: 'guest-3', role: 'guest', admissionStatus: 'pending', displayName: 'Ada' },
      ],
    });
    mocks.approve.mockResolvedValue({
      ok: false,
      status: 402,
      error: 'usage limit reached',
      usageLimit: { key: 'board_guests', limit: 2, period: 'never', minPlan: 'pro' },
    });
    render(<AdmissionRoster />);
    await advance(0);
    fireEvent.click(screen.getByText('Admit'));
    await advance(0);
    expect(
      screen.getByText('Your plan admits 2 guests per board. Remove one, or upgrade for more.'),
    ).toBeTruthy();
  });

  it('asks before removing a guest who is in the room, and lets a removed one back in', async () => {
    mocks.list.mockResolvedValue({
      ok: true,
      status: 200,
      data: [
        { profileId: 'cand', role: 'guest', admissionStatus: 'approved', displayName: 'Ada' },
        { profileId: 'old', role: 'guest', admissionStatus: 'kicked', displayName: 'Bo' },
      ],
    });
    mocks.kick.mockResolvedValue({ ok: true, status: 200 });
    mocks.approve.mockResolvedValue({ ok: true, status: 200 });
    render(<AdmissionRoster />);
    await advance(0);

    fireEvent.click(screen.getByRole('button', { name: 'Kick' }));
    expect(mocks.kick).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    await advance(0);
    expect(mocks.kick).toHaveBeenCalledWith('sess-1', 'cand');

    fireEvent.click(screen.getByRole('button', { name: 'Admit again' }));
    await advance(0);
    expect(mocks.approve).toHaveBeenCalledWith('sess-1', 'old');
  });
});

describe('AdmissionRoster overflow', () => {
  // The server pages the roster and caps the waiting room, so a leaked invite
  // link cannot bury the host's list: the console must say what it left out
  // and that newcomers are being turned away.
  it('counts guests past the page and says when the waiting room is full', async () => {
    mocks.list.mockResolvedValue({
      ok: true,
      status: 200,
      data: [
        { profileId: 'guest-1', role: 'guest', admissionStatus: 'pending', displayName: 'Ada' },
        { profileId: 'guest-2', role: 'guest', admissionStatus: 'pending', displayName: 'Bo' },
      ],
      counts: { pending: 50, approved: 0, kicked: 0 },
      pendingCap: 50,
    });
    render(
      <>
        <AdmissionRoster compact />
        <AdmissionRoster />
      </>,
    );
    await advance(0);
    expect(screen.getByTestId('roster-more-pending').textContent).toContain('+48 more waiting');
    expect(screen.getByTestId('waiting-room-full').textContent).toContain('Waiting room full');
    const alert = screen.getByTestId('interview-admission-alert');
    expect(alert.textContent).toContain('Ada waiting +49');
    expect(alert.textContent).toContain('room full');
  });

  it('shows no overflow for an older server that sends the whole list', async () => {
    mocks.list.mockResolvedValue({
      ok: true,
      status: 200,
      data: [
        { profileId: 'guest-1', role: 'guest', admissionStatus: 'pending', displayName: 'Ada' },
      ],
    });
    render(<AdmissionRoster />);
    await advance(0);
    expect(screen.queryByTestId('roster-more-pending')).toBeNull();
    expect(screen.queryByTestId('waiting-room-full')).toBeNull();
  });
});
