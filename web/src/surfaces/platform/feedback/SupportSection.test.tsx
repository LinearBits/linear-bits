/**
 * @vitest-environment happy-dom
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FeedbackRecord } from '@linearbits/shared/feedback';
import { SupportSection } from './SupportSection';

vi.mock('@linearbits/shared/feedback', async () => {
  // The real bus: the dialog announces through it and this list listens.
  const bus = await vi.importActual<typeof import('@linearbits/shared/feedback/feedbackBus')>(
    '@linearbits/shared/feedback/feedbackBus',
  );
  return {
    listMyFeedback: vi.fn(),
    replyToMyFeedback: vi.fn(),
    rateMyFeedback: vi.fn(),
    openFeedbackDialog: vi.fn(),
    onFeedbackSubmitted: bus.onFeedbackSubmitted,
    feedbackScreenshotUrl: (id: string) => `https://api.test/api/feedback/${id}/screenshot`,
  };
});

const openAuthDialog = vi.hoisted(() => vi.fn());
vi.mock('@/platform/session/authDialogStore', () => ({
  openAuthDialog: (...args: unknown[]) => openAuthDialog(...args),
}));

// `FeatureGate` itself stays real — only the flag values it reads are faked, so
// the "settled first" behaviour it is trusted for is still exercised here.
const flags = vi.hoisted(() => ({ feedback: true as boolean }));

vi.mock('@/platform/config/useSiteConfigFeatures', () => ({
  useFeatureGate:
    () =>
    (keys: readonly (keyof typeof flags)[]): boolean =>
      keys.every((key) => flags[key]),
}));

const auth = vi.hoisted(() => ({
  userId: 'user-1' as string | null,
  isAnonymous: false,
  loading: false,
}));

const prioritySupportState = vi.hoisted(() => ({ enabled: false }));

vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => ({
    can: (feature: string) => feature === 'priority_support' && prioritySupportState.enabled,
  }),
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => auth,
}));

const { listMyFeedback, rateMyFeedback, replyToMyFeedback } =
  await import('@linearbits/shared/feedback');
const { announceFeedbackSubmitted } = await vi.importActual<
  typeof import('@linearbits/shared/feedback/feedbackBus')
>('@linearbits/shared/feedback/feedbackBus');

function ticket(overrides: Partial<FeedbackRecord> = {}): FeedbackRecord {
  return {
    id: 'ticket-1',
    reference: 'FB-ABC234',
    kind: 'bug',
    message: 'the run button does nothing',
    status: 'in_progress',
    app: 'pad',
    createdAt: '2026-08-01T10:00:00Z',
    updatedAt: '2026-08-01T10:00:00Z',
    ...overrides,
  };
}

function listOk(rows: FeedbackRecord[] = []) {
  return { ok: true as const, status: 200, data: { rows } };
}

beforeEach(() => {
  flags.feedback = true;
  prioritySupportState.enabled = false;
  auth.userId = 'user-1';
  auth.isAnonymous = false;
  auth.loading = false;
  vi.mocked(listMyFeedback).mockResolvedValue(listOk());
  vi.mocked(replyToMyFeedback).mockResolvedValue({
    ok: true,
    status: 201,
    data: {
      id: 'r2',
      feedbackId: 'ticket-1',
      authorRole: 'reporter',
      body: 'still broken',
      createdAt: '2026-08-02T10:00:00Z',
    },
  });
});

describe('SupportSection', () => {
  it('shows the reporter the screenshot they attached', async () => {
    vi.mocked(listMyFeedback).mockResolvedValue(listOk([ticket({ hasScreenshot: true })]));
    render(<SupportSection />);

    const shot = (await screen.findByAltText(
      'The screenshot you attached to FB-ABC234',
    )) as HTMLImageElement;
    // The reporter route, not the admin one — this view has no operator rights.
    expect(shot.getAttribute('src')).toBe('https://api.test/api/feedback/ticket-1/screenshot');
    expect(shot.closest('button')).toBeTruthy();
  });

  it('shows nothing about a screenshot on a report that has none', async () => {
    vi.mocked(listMyFeedback).mockResolvedValue(listOk([ticket()]));
    render(<SupportSection />);
    await screen.findByText('the run button does nothing');
    expect(screen.queryByAltText(/screenshot you attached/i)).toBeNull();
  });

  it('says the screenshot could not be loaded rather than showing a broken image', async () => {
    vi.mocked(listMyFeedback).mockResolvedValue(listOk([ticket({ hasScreenshot: true })]));
    render(<SupportSection />);

    fireEvent.error(await screen.findByAltText('The screenshot you attached to FB-ABC234'));
    expect(await screen.findByText('Screenshot could not be loaded')).toBeTruthy();
  });

  it('shows the operator reply alongside the original report', async () => {
    vi.mocked(listMyFeedback).mockResolvedValue(
      listOk([
        ticket({
          replies: [
            {
              id: 'r1',
              feedbackId: 'ticket-1',
              authorRole: 'operator',
              authorName: 'Sam',
              body: 'Fixed in today’s build — thanks for the report.',
              createdAt: '2026-08-01T14:00:00Z',
            },
          ],
        }),
      ]),
    );

    render(<SupportSection />);

    expect(await screen.findByText(/the run button does nothing/)).toBeTruthy();
    expect(screen.getByText(/Fixed in today’s build/)).toBeTruthy();
    expect(screen.getByText(/FB-ABC234/)).toBeTruthy();
  });

  it('appends a sent reply without refetching the list', async () => {
    vi.mocked(listMyFeedback).mockResolvedValue(listOk([ticket()]));
    render(<SupportSection />);
    await screen.findByText(/the run button does nothing/);

    fireEvent.change(screen.getByPlaceholderText(/Add anything else/), {
      target: { value: 'still broken' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Send/ }));

    await waitFor(() => expect(replyToMyFeedback).toHaveBeenCalledWith('ticket-1', 'still broken'));
    // A refetch here would visibly blank the conversation mid-sentence.
    expect(vi.mocked(listMyFeedback)).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('still broken')).toBeTruthy();
  });

  it('surfaces a send failure instead of silently dropping the message', async () => {
    vi.mocked(listMyFeedback).mockResolvedValue(listOk([ticket()]));
    vi.mocked(replyToMyFeedback).mockResolvedValue({
      ok: false,
      status: 500,
      error: 'could not save reply',
    });
    render(<SupportSection />);
    await screen.findByText(/the run button does nothing/);

    fireEvent.change(screen.getByPlaceholderText(/Add anything else/), {
      target: { value: 'hello?' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Send/ }));

    // A 5xx reads as learner copy, not the server's own string.
    expect(await screen.findByText(/went wrong on our side/i)).toBeTruthy();
    expect(screen.getByText(/went wrong on our side/i).getAttribute('role')).toBe('alert');
  });

  it('keeps the reply field focusable while a reply is sending', async () => {
    vi.mocked(listMyFeedback).mockResolvedValue(listOk([ticket()]));
    vi.mocked(replyToMyFeedback).mockReturnValue(new Promise(() => undefined));
    render(<SupportSection />);
    await screen.findByText(/the run button does nothing/);

    const field = screen.getByPlaceholderText(/Add anything else/) as HTMLTextAreaElement;
    fireEvent.change(field, { target: { value: 'hello?' } });
    fireEvent.click(screen.getByRole('button', { name: /Send/ }));

    await waitFor(() => expect(field.readOnly).toBe(true));
    expect(field.disabled).toBe(false);
    expect(field.getAttribute('aria-busy')).toBe('true');
  });

  it('names the silence when a ticket was closed with no written reply', async () => {
    vi.mocked(listMyFeedback).mockResolvedValue(
      listOk([ticket({ status: 'resolved', resolvedAt: '2026-08-02T09:00:00Z' })]),
    );
    render(<SupportSection />);

    expect(await screen.findByText(/Closed without a written reply/)).toBeTruthy();
  });

  it('explains the empty state rather than showing a bare blank panel', async () => {
    render(<SupportSection />);
    expect(await screen.findByText(/You have not sent us anything yet/)).toBeTruthy();
  });

  it('does not pretend the inbox is empty when the list request fails', async () => {
    vi.mocked(listMyFeedback).mockResolvedValue({
      ok: false,
      status: 500,
      error: 'feedback store unavailable',
    });
    render(<SupportSection />);
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText('feedback store unavailable')).toBeTruthy();
    expect(screen.queryByText(/You have not sent us anything yet/)).toBeNull();

    vi.mocked(listMyFeedback).mockResolvedValue(listOk([ticket()]));
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(/the run button does nothing/)).toBeTruthy();
  });

  it('asks a signed-out visitor to sign in instead of showing a blank inbox', async () => {
    auth.userId = null;
    auth.isAnonymous = true;
    render(<SupportSection />);
    expect(await screen.findByText(/Sign in free to see your support requests/)).toBeTruthy();
    expect(listMyFeedback).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in free' }));
    expect(openAuthDialog).toHaveBeenCalledWith({ tab: 'signup', source: 'support' });
  });

  it('offers "New request" while feedback is on', async () => {
    render(<SupportSection />);
    expect(await screen.findByRole('button', { name: /New request/ })).toBeTruthy();
  });

  it('lists a request filed through "New request" without a reload or a blank list', async () => {
    vi.mocked(listMyFeedback).mockResolvedValue(listOk([ticket()]));
    render(<SupportSection />);
    await screen.findByText('the run button does nothing');
    expect(listMyFeedback).toHaveBeenCalledTimes(1);

    let release!: (value: ReturnType<typeof listOk>) => void;
    vi.mocked(listMyFeedback).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );
    act(() => announceFeedbackSubmitted({ reference: 'FB-NEW234' }));
    expect(listMyFeedback).toHaveBeenCalledTimes(2);
    // The refresh happens in place: the list on screen stays while it runs.
    expect(screen.getByText('the run button does nothing')).toBeTruthy();

    await act(async () =>
      release(
        listOk([
          ticket({ id: 'ticket-2', reference: 'FB-NEW234', message: 'how do I reset my streak' }),
          ticket(),
        ]),
      ),
    );
    expect(await screen.findByText('how do I reset my streak')).toBeTruthy();
    expect(screen.getByText('the run button does nothing')).toBeTruthy();
  });

  it('keeps the list when the refresh after a new request fails', async () => {
    vi.mocked(listMyFeedback).mockResolvedValue(listOk([ticket()]));
    render(<SupportSection />);
    await screen.findByText('the run button does nothing');
    vi.mocked(listMyFeedback).mockResolvedValueOnce({ ok: false, status: 503, error: 'down' });
    await act(async () => announceFeedbackSubmitted({ reference: 'FB-NEW234' }));
    expect(listMyFeedback).toHaveBeenCalledTimes(2);
    expect(screen.getByText('the run button does nothing')).toBeTruthy();
    expect(screen.queryByText(/could not load|down/i)).toBeNull();
  });

  it('hides "New request" when feedback is off rather than opening nothing', async () => {
    flags.feedback = false;
    vi.mocked(listMyFeedback).mockResolvedValue(listOk([ticket()]));
    render(<SupportSection />);

    // POST /api/feedback refuses with the flag off and App.tsx unmounts the only
    // FeedbackHost, so this button would push into a bus with zero listeners.
    await screen.findByText('the run button does nothing');
    expect(screen.queryByRole('button', { name: /New request/ })).toBeNull();
    // The history half is deliberately untouched: GET /api/feedback/mine stays
    // open while the flag is off, so an open ticket is still readable and
    // answerable — only filing a new one closes.
    expect(screen.getByPlaceholderText(/Add anything else/)).toBeTruthy();
  });

  it('does not list tickets for a guest session', async () => {
    auth.userId = 'guest-1';
    auth.isAnonymous = true;
    render(<SupportSection />);
    expect(await screen.findByText(/Sign in free to see your support requests/)).toBeTruthy();
    expect(listMyFeedback).not.toHaveBeenCalled();
  });

  it('names what a report is about', async () => {
    vi.mocked(listMyFeedback).mockResolvedValue(
      listOk([ticket({ targetType: 'lesson', targetId: 'arrays-101', targetLabel: 'Arrays 101' })]),
    );
    render(<SupportSection />);
    expect(await screen.findByText('Arrays 101')).toBeTruthy();
    expect(screen.getByText(/About lesson/)).toBeTruthy();
  });

  it('points a merged report at the one it was merged into', async () => {
    vi.mocked(listMyFeedback).mockResolvedValue(
      listOk([ticket({ status: 'duplicate', duplicateOfReference: 'FB-ZZZ999' })]),
    );
    render(<SupportSection />);
    expect(await screen.findByText('FB-ZZZ999')).toBeTruthy();
    expect(screen.getByText(/Merged into/)).toBeTruthy();
  });

  it('marks where a ticket stands on the way to resolved', async () => {
    vi.mocked(listMyFeedback).mockResolvedValue(listOk([ticket({ status: 'planned' })]));
    render(<SupportSection />);
    const progress = await screen.findByRole('list', { name: 'Progress' });
    const current = progress.querySelector('[aria-current="step"]');
    expect(current?.textContent).toContain('Planned');
  });

  it('ends the progress on "Not planned" for a declined ticket', async () => {
    vi.mocked(listMyFeedback).mockResolvedValue(listOk([ticket({ status: 'declined' })]));
    render(<SupportSection />);
    const progress = await screen.findByRole('list', { name: 'Progress' });
    expect(progress.querySelector('[aria-current="step"]')?.textContent).toContain('Not planned');
  });

  it('asks how a closed ticket was handled, and never an open one', async () => {
    vi.mocked(listMyFeedback).mockResolvedValue(
      listOk([
        ticket(),
        ticket({
          id: 'ticket-2',
          reference: 'FB-DONE22',
          status: 'resolved',
          message: 'fixed one',
        }),
      ]),
    );
    render(<SupportSection />);
    await screen.findByText('fixed one');
    expect(screen.getAllByText('How did we handle this?')).toHaveLength(1);
  });

  it('sends a rating with its comment and shows it back, changeable', async () => {
    vi.mocked(listMyFeedback).mockResolvedValue(
      listOk([ticket({ status: 'resolved', resolvedAt: '2026-08-02T09:00:00Z' })]),
    );
    vi.mocked(rateMyFeedback).mockResolvedValue({
      ok: true,
      status: 200,
      data: ticket({
        status: 'resolved',
        csat: 4,
        csatComment: 'quick fix',
        csatAt: '2026-08-03T09:00:00Z',
      }),
    });
    render(<SupportSection />);
    fireEvent.click(await screen.findByRole('radio', { name: /4 out of 5/ }));
    fireEvent.change(screen.getByLabelText(/could have done better/), {
      target: { value: 'quick fix' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send rating' }));

    await waitFor(() => expect(rateMyFeedback).toHaveBeenCalledWith('ticket-1', 4, 'quick fix'));
    expect(await screen.findByText('You rated this')).toBeTruthy();
    expect(screen.getByRole('img', { name: /4 out of 5/ })).toBeTruthy();
    expect(screen.getByText(/quick fix/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Change rating' }));
    expect(screen.getByRole('radio', { name: /4 out of 5/ }).getAttribute('aria-checked')).toBe(
      'true',
    );
    expect(screen.getByRole('button', { name: 'Update rating' })).toBeTruthy();
  });

  it('says so when a rating cannot be saved', async () => {
    vi.mocked(listMyFeedback).mockResolvedValue(listOk([ticket({ status: 'resolved' })]));
    vi.mocked(rateMyFeedback).mockResolvedValue({ ok: false, status: 404, error: 'not found' });
    render(<SupportSection />);
    fireEvent.click(await screen.findByRole('radio', { name: /2 out of 5/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Send rating' }));
    expect(await screen.findByText(/can no longer be rated/)).toBeTruthy();
  });

  it('filters by reference or message without discarding an unsent reply', async () => {
    vi.mocked(listMyFeedback).mockResolvedValue(
      listOk([ticket(), ticket({ id: 't2', reference: 'FB-SECOND', message: 'Payment question' })]),
    );
    render(<SupportSection />);
    const search = await screen.findByRole('searchbox', { name: 'Search support requests' });
    const reply = screen.getAllByLabelText('Add to this request')[0]!;
    fireEvent.change(reply, { target: { value: 'Unsent follow-up' } });
    fireEvent.change(search, { target: { value: 'fb-second' } });
    expect(screen.getByText('Payment question')).toBeTruthy();
    expect(screen.queryByText('the run button does nothing')).toBeNull();
    fireEvent.change(search, { target: { value: 'unknown' } });
    expect(screen.getByText('No matching requests.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByDisplayValue('Unsent follow-up')).toBeTruthy();
    expect(document.activeElement).toBe(search);
    fireEvent.change(search, { target: { value: 'run BUTTON' } });
    expect(screen.getByText('the run button does nothing')).toBeTruthy();
    expect(screen.queryByText('Payment question')).toBeNull();
    expect(replyToMyFeedback).not.toHaveBeenCalled();
  });

  it('filters between open and closed requests', async () => {
    vi.mocked(listMyFeedback).mockResolvedValue(
      listOk([
        ticket(),
        ticket({
          id: 'ticket-2',
          reference: 'FB-DONE22',
          status: 'resolved',
          message: 'fixed one',
        }),
      ]),
    );
    render(<SupportSection />);
    await screen.findByText('fixed one');

    fireEvent.click(screen.getByRole('button', { name: /^Open/ }));
    expect(screen.queryByText('fixed one')).toBeNull();
    expect(screen.getByText('the run button does nothing')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /^Closed/ }));
    expect(screen.getByText('fixed one')).toBeTruthy();
    expect(screen.queryByText('the run button does nothing')).toBeNull();
    expect(screen.getByRole('button', { name: /^Closed/ }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('shows Priority Support badge only when priority_support entitlement is active', async () => {
    render(<SupportSection />);
    await screen.findByText('Your support requests');
    expect(screen.queryByTestId('priority-support-badge')).toBeNull();

    prioritySupportState.enabled = true;
    render(<SupportSection />);
    await waitFor(() => expect(screen.getByTestId('priority-support-badge')).toBeTruthy());
  });
});
