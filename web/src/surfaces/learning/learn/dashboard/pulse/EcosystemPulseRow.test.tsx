// @vitest-environment happy-dom

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CalendlyEventType } from '@/platform/api/calendlyApi';

const calendly = vi.hoisted(() => ({
  eventTypes: [] as Partial<CalendlyEventType>[] | null,
}));
const auth = vi.hoisted(() => ({
  loading: false,
  userId: 'member' as string | null,
  isAnonymous: false,
}));
vi.mock('@/platform/session/authContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/session/authContext')>()),
  useAuthOptional: () => auth,
}));
const listEventTypes = vi.hoisted(() => vi.fn(async () => calendly.eventTypes));
const copyText = vi.hoisted(() => vi.fn(async () => true));
vi.mock('@/platform/api/calendlyApi', () => ({
  listEventTypes,
}));
vi.mock('@/platform/clipboard', () => ({ copyText }));

const planLocks = vi.hoisted(() => new Set<string>());
const planPrompt = vi.hoisted(() => vi.fn());
vi.mock('@/surfaces/learning/learn/premium/featurePlanAccess', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/surfaces/learning/learn/premium/featurePlanAccess')>()),
  useFeaturePlanPrompt: (feature: string) => ({
    locked: planLocks.has(feature),
    prompt: () => planPrompt(feature),
    planName: 'Pro',
  }),
}));

import { EcosystemPulseRow } from './EcosystemPulseRow';

describe('EcosystemPulseRow', () => {
  beforeEach(() => {
    Object.assign(auth, { loading: false, userId: 'member', isAnonymous: false });
    listEventTypes.mockClear();
  });

  it.each([null, 'anonymous-id'])('skips private scheduling reads for guest %s', (userId) => {
    Object.assign(auth, { userId, isAnonymous: !!userId });
    const onSelectTab = vi.fn();
    render(<EcosystemPulseRow onSelectTab={onSelectTab} />);
    expect(listEventTypes).not.toHaveBeenCalled();
    expect(screen.getByText('Sign in required')).toBeTruthy();
    expect(screen.queryByText('Availability active')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Set Up Booking Link' }));
    expect(onSelectTab).toHaveBeenCalledWith('scheduling');
  });

  it('waits for identity and reports a failed scheduling read without claiming availability', async () => {
    auth.loading = true;
    listEventTypes.mockResolvedValueOnce(null);
    const view = render(<EcosystemPulseRow onSelectTab={vi.fn()} />);
    expect(listEventTypes).not.toHaveBeenCalled();
    auth.loading = false;
    view.rerender(<EcosystemPulseRow onSelectTab={vi.fn()} />);
    expect(await screen.findByText('Availability unknown')).toBeTruthy();
    expect(listEventTypes).toHaveBeenCalledTimes(1);
  });

  it('copies the live booking link page, never the bare /book route', async () => {
    calendly.eventTypes = [
      { publicToken: 'off-token', linkEnabled: false, status: 'active' },
      { publicToken: 'live-token', linkEnabled: true, status: 'active' },
    ];
    render(<EcosystemPulseRow onSelectTab={vi.fn()} />);
    const copyButton = screen.getByRole('button', { name: /Copy Booking Link/i });
    await waitFor(() => expect((copyButton as HTMLButtonElement).disabled).toBe(false));
    expect(screen.getByText('Booking link active')).toBeTruthy();
    fireEvent.click(copyButton);
    await waitFor(() => expect(copyText).toHaveBeenCalled());
    expect(copyText).toHaveBeenCalledWith(`${window.location.origin}/book/live-token`);
    calendly.eventTypes = [];
  });

  it('sends a learner with no live booking link to scheduling instead of copying', async () => {
    calendly.eventTypes = [{ publicToken: 'archived', linkEnabled: true, status: 'archived' }];
    copyText.mockClear();
    const onSelectTab = vi.fn();
    render(<EcosystemPulseRow onSelectTab={onSelectTab} />);
    fireEvent.click(await screen.findByRole('button', { name: /Set Up Booking Link/i }));
    expect(screen.getByText('No active link')).toBeTruthy();
    expect(onSelectTab).toHaveBeenCalledWith('scheduling');
    expect(copyText).not.toHaveBeenCalled();
    calendly.eventTypes = [];
  });

  it('renders the 3 ecosystem pulse cards', () => {
    render(<EcosystemPulseRow onSelectTab={vi.fn()} onCreateStudyBoard={vi.fn()} />);

    const region = screen.getByRole('region', {
      name: /Integrated workspace pulse: Collaboration, Scheduling, and Certifications/i,
    });
    expect(region).toBeTruthy();

    expect(screen.getByText('Collaboration')).toBeTruthy();
    expect(screen.getByText('Scheduling')).toBeTruthy();
    expect(screen.getByText('Certifications')).toBeTruthy();
  });

  it('displays metrics in pulse cards', () => {
    render(
      <EcosystemPulseRow
        onSelectTab={vi.fn()}
        onCreateStudyBoard={vi.fn()}
        liveRoomCount={3}
        roomCount={8}
        upcomingBookingCount={2}
        eligibleCertCount={1}
        claimedCertCount={4}
      />,
    );

    expect(screen.getByText(/3\s*live now/i)).toBeTruthy();
    expect(screen.getByText(/2\s*booked/i)).toBeTruthy();
    expect(screen.getByText(/1\s*ready/i)).toBeTruthy();
  });

  it('clicking tab buttons triggers onSelectTab with appropriate tab', () => {
    const onSelectTab = vi.fn();
    render(<EcosystemPulseRow onSelectTab={onSelectTab} onCreateStudyBoard={vi.fn()} />);

    const collabViewAll = screen.getByRole('button', { name: /View all/i });
    fireEvent.click(collabViewAll);
    expect(onSelectTab).toHaveBeenCalledWith('collaboration');

    const manageBtn = screen.getByRole('button', { name: /Manage/i });
    fireEvent.click(manageBtn);
    expect(onSelectTab).toHaveBeenCalledWith('scheduling');

    const tracksBtn = screen.getByRole('button', { name: /View Tracks/i });
    fireEvent.click(tracksBtn);
    expect(onSelectTab).toHaveBeenCalledWith('certifications');
  });

  it('offers no board creator when nothing can create the board', () => {
    render(<EcosystemPulseRow onSelectTab={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /New Board/i })).toBeNull();
  });

  it('primary action on collaboration card opens inline board creator and submits', () => {
    const onCreateStudyBoard = vi.fn(() => true);
    render(<EcosystemPulseRow onSelectTab={vi.fn()} onCreateStudyBoard={onCreateStudyBoard} />);

    // Click "New Board" to reveal title prompt
    const newBoardBtn = screen.getByRole('button', { name: /New Board/i });
    fireEvent.click(newBoardBtn);

    // Type title and click Create
    const input = screen.getByPlaceholderText(/Board title/i);
    fireEvent.change(input, { target: { value: 'System Design Mock' } });

    const createBtn = screen.getByRole('button', { name: /^Create$/i });
    fireEvent.click(createBtn);

    expect(onCreateStudyBoard).toHaveBeenCalledWith('System Design Mock');
  });

  it('gives focus back to New Board when Escape closes the title prompt', () => {
    render(<EcosystemPulseRow onSelectTab={vi.fn()} onCreateStudyBoard={vi.fn(() => true)} />);
    fireEvent.click(screen.getByRole('button', { name: /New Board/i }));
    const input = screen.getByRole('textbox', { name: 'Board title' });
    input.focus();
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('textbox', { name: 'Board title' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /New Board/i }));
  });

  it('leaves the Escape that ends an IME composition to the IME', () => {
    render(<EcosystemPulseRow onSelectTab={vi.fn()} onCreateStudyBoard={vi.fn(() => true)} />);
    fireEvent.click(screen.getByRole('button', { name: /New Board/i }));
    const input = screen.getByRole('textbox', { name: 'Board title' });
    fireEvent.change(input, { target: { value: 'ぐらふ' } });
    fireEvent.keyDown(input, { key: 'Escape', keyCode: 229 });
    expect(screen.getByRole('textbox', { name: 'Board title' })).toHaveProperty('value', 'ぐらふ');
  });

  it('keeps the title prompt open when creating the board is refused', () => {
    const onCreateStudyBoard = vi.fn(() => false);
    render(<EcosystemPulseRow onSelectTab={vi.fn()} onCreateStudyBoard={onCreateStudyBoard} />);
    fireEvent.click(screen.getByRole('button', { name: /New Board/i }));
    const input = screen.getByRole('textbox', { name: 'Board title' });
    fireEvent.change(input, { target: { value: 'Blocked board' } });
    fireEvent.click(screen.getByRole('button', { name: /^Create$/i }));
    expect(onCreateStudyBoard).toHaveBeenCalledWith('Blocked board');
    expect(screen.getByRole('textbox', { name: 'Board title' })).toBeTruthy();
    expect((screen.getByRole('textbox', { name: 'Board title' }) as HTMLInputElement).value).toBe(
      'Blocked board',
    );
  });

  it('shows why a board could not be created', () => {
    render(
      <EcosystemPulseRow
        onSelectTab={vi.fn()}
        onCreateStudyBoard={vi.fn()}
        createError="You have reached the limit of 50 active collaboration boards."
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /New Board/i }));
    expect(screen.getByRole('alert').textContent).toMatch(/limit of 50/);
  });

  it('pins the Pro lock to New Board and the booking link, and asks instead of acting', async () => {
    planLocks.add('canvas');
    planLocks.add('scheduling');
    planPrompt.mockClear();
    copyText.mockClear();
    calendly.eventTypes = [{ publicToken: 'live-token', linkEnabled: true, status: 'active' }];
    try {
      render(<EcosystemPulseRow onSelectTab={vi.fn()} onCreateStudyBoard={vi.fn()} />);
      const board = screen.getByRole('button', { name: 'New Board (locked)' });
      expect(board.querySelector('.lucide-plus')).toBeTruthy();
      expect(board.querySelector('[data-pro-lock]')).toBeTruthy();
      fireEvent.click(board);
      expect(planPrompt).toHaveBeenCalledWith('canvas');
      expect(screen.queryByPlaceholderText(/Board title/)).toBeNull();
      const booking = await screen.findByRole('button', { name: 'Copy Booking Link (locked)' });
      expect(booking.querySelector('.lucide-copy')).toBeTruthy();
      expect(booking.querySelector('[data-pro-lock]')).toBeTruthy();
      await waitFor(() => expect((booking as HTMLButtonElement).disabled).toBe(false));
      fireEvent.click(booking);
      expect(planPrompt).toHaveBeenCalledWith('scheduling');
      expect(copyText).not.toHaveBeenCalled();
    } finally {
      planLocks.clear();
      calendly.eventTypes = [];
    }
  });

  it('shows no lock on New Board or the booking link when both are open', () => {
    render(<EcosystemPulseRow onSelectTab={vi.fn()} onCreateStudyBoard={vi.fn()} />);
    expect(
      screen.getByRole('button', { name: 'New Board' }).querySelector('[data-pro-lock]'),
    ).toBeNull();
    expect(
      screen.getByRole('button', { name: /Booking Link$/ }).querySelector('[data-pro-lock]'),
    ).toBeNull();
  });
});
