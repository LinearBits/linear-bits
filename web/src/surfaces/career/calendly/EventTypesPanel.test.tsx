/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

const { mockList, mockCreate, mockUpdate, mockDelete, mockRotate, mockAvailability } = vi.hoisted(
  () => ({
    mockList: vi.fn(),
    mockCreate: vi.fn(),
    mockUpdate: vi.fn(),
    mockDelete: vi.fn(),
    mockRotate: vi.fn(),
    mockAvailability: vi.fn(),
  }),
);
vi.mock('@/platform/api/calendlyApi', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  listEventTypes: mockList,
  createEventType: mockCreate,
  updateEventType: mockUpdate,
  deleteEventType: mockDelete,
  rotateEventTypeToken: mockRotate,
  getAvailability: mockAvailability,
}));

const { openUpgrade } = vi.hoisted(() => ({ openUpgrade: vi.fn() }));
vi.mock('@/store/billing/premiumUpgradeContext', () => ({
  useOptionalPremiumUpgrade: () => ({ open: openUpgrade }),
}));

import { ToastContext } from '@linearbits/shared/ui/toast';
import { BookingLinkLimitError } from '@/platform/api/calendlyApi';
import { EventTypesPanel } from './EventTypesPanel';

function eventType(index: number, overrides: Record<string, unknown> = {}) {
  return {
    id: `et-${index}`,
    ownerProfileId: 'owner-1',
    publicToken: `token-${index}`,
    linkEnabled: true,
    status: 'active',
    title: `Call ${index}`,
    description: '',
    durationMinutes: 30,
    bufferBeforeMin: 0,
    bufferAfterMin: 0,
    minNoticeMin: 240,
    maxAdvanceDays: 60,
    timezone: 'UTC',
    location: '',
    color: '',
    kind: 'meeting',
    jobId: '',
    applicationId: '',
    jobTitle: '',
    jobCompany: '',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

/** Rotate / disable / archive live behind each row's "More" disclosure. */
async function openMore(title: string) {
  fireEvent.click(await screen.findByLabelText(`More actions for ${title}`));
}

describe('EventTypesPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAvailability.mockResolvedValue({
      rules: [{ id: 'r1', dayOfWeek: 1, startMinute: 540, endMinute: 1020 }],
      overrides: [],
    });
  });

  it('explains exactly what archiving keeps and disables', async () => {
    mockList.mockResolvedValue([eventType(1)]);
    render(<EventTypesPanel canWrite />);

    await openMore('Call 1');
    fireEvent.click(screen.getByLabelText('Archive Call 1'));

    expect(screen.getByText(/New bookings and rescheduling stop/i)).toBeTruthy();
    expect(screen.getByText(/Upcoming invitees can still cancel or download/i)).toBeTruthy();
  });

  it('archives an event type only once when confirmation is clicked twice before rerender', async () => {
    mockList.mockResolvedValue([eventType(1)]);
    mockDelete.mockImplementation(() => new Promise(() => {}));
    render(<EventTypesPanel canWrite />);

    await openMore('Call 1');
    fireEvent.click(screen.getByLabelText('Archive Call 1'));
    const confirm = screen.getByLabelText('Confirm archive Call 1');
    act(() => {
      fireEvent.click(confirm);
      fireEvent.click(confirm);
    });

    expect(mockDelete).toHaveBeenCalledTimes(1);
  });

  it('restores a failed delete at its original position', async () => {
    mockList.mockResolvedValue([eventType(1), eventType(2), eventType(3)]);
    mockDelete.mockResolvedValue(false);
    render(<EventTypesPanel canWrite />);

    await openMore('Call 2');
    fireEvent.click(screen.getByLabelText('Archive Call 2'));
    fireEvent.click(screen.getByLabelText('Confirm archive Call 2'));

    // The row must come back between Call 1 and Call 3, not at the end.
    await waitFor(() => expect(screen.getByText('Call 2')).toBeTruthy());
    const titles = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(titles).toEqual(['Call 1', 'Call 2', 'Call 3']);
  });

  it('explains why a row reappeared when the delete fails', async () => {
    mockList.mockResolvedValue([eventType(1)]);
    mockDelete.mockResolvedValue(false);
    render(<EventTypesPanel canWrite />);

    await openMore('Call 1');
    fireEvent.click(screen.getByLabelText('Archive Call 1'));
    fireEvent.click(screen.getByLabelText('Confirm archive Call 1'));

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText('Couldn’t archive that event type. Please try again.')).toBeTruthy();
  });

  it('disables remaining mutation controls while a delete is pending', async () => {
    let resolveDelete: (ok: boolean) => void = () => {};
    mockList.mockResolvedValue([eventType(1), eventType(2)]);
    mockDelete.mockReturnValue(
      new Promise<boolean>((resolve) => {
        resolveDelete = resolve;
      }),
    );
    render(<EventTypesPanel canWrite />);

    await openMore('Call 1');
    fireEvent.click(screen.getByLabelText('Archive Call 1'));
    fireEvent.click(screen.getByLabelText('Confirm archive Call 1'));

    await waitFor(() => expect(screen.queryByText('Call 1')).toBeNull());
    await openMore('Call 2');
    const toggle = screen.getByRole('button', { name: 'Disable link' }) as HTMLButtonElement;
    const rotate = screen.getByRole('button', { name: 'Rotate link' }) as HTMLButtonElement;
    expect(toggle.disabled).toBe(true);
    expect(rotate.disabled).toBe(true);
    fireEvent.click(toggle);
    expect(mockUpdate).not.toHaveBeenCalled();

    await act(async () => resolveDelete(true));
    expect(toggle.disabled).toBe(false);
    expect(rotate.disabled).toBe(false);
  });

  it('rotates the shared link only after a confirm, and shows the new URL', async () => {
    mockList.mockResolvedValue([eventType(1)]);
    mockRotate.mockResolvedValue(eventType(1, { publicToken: 'token-rotated' }));
    render(<EventTypesPanel canWrite />);

    await openMore('Call 1');
    fireEvent.click(screen.getByText('Rotate link'));
    expect(mockRotate).not.toHaveBeenCalled();
    expect(screen.getByText('The current link stops working.')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Confirm rotate link for Call 1'));
    await waitFor(() => expect(screen.getByText(/token-rotated/)).toBeTruthy());
    expect(screen.queryByText(/token-1/)).toBeNull();
  });

  it('rotates a shared link only once when confirmation is clicked twice before rerender', async () => {
    mockList.mockResolvedValue([eventType(1)]);
    mockRotate.mockImplementation(() => new Promise(() => {}));
    render(<EventTypesPanel canWrite />);

    await openMore('Call 1');
    fireEvent.click(screen.getByText('Rotate link'));
    const confirm = screen.getByLabelText('Confirm rotate link for Call 1');
    act(() => {
      fireEvent.click(confirm);
      fireEvent.click(confirm);
    });

    expect(mockRotate).toHaveBeenCalledTimes(1);
  });

  it('surfaces an error when rotating fails instead of doing nothing', async () => {
    mockList.mockResolvedValue([eventType(1)]);
    mockRotate.mockResolvedValue(null);
    render(<EventTypesPanel canWrite />);

    await openMore('Call 1');
    fireEvent.click(screen.getByText('Rotate link'));
    fireEvent.click(screen.getByLabelText('Confirm rotate link for Call 1'));

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText('Couldn’t rotate that link. Please try again.')).toBeTruthy();
  });

  it('shows one progress icon while a link rotation is in flight', async () => {
    let release: (value: unknown) => void = () => {};
    mockList.mockResolvedValue([eventType(1)]);
    mockRotate.mockReturnValue(
      new Promise((resolve) => {
        release = resolve;
      }),
    );
    render(<EventTypesPanel canWrite />);

    await openMore('Call 1');
    fireEvent.click(screen.getByText('Rotate link'));
    fireEvent.click(screen.getByLabelText('Confirm rotate link for Call 1'));

    const rotating = await screen.findByRole('button', { name: 'Rotate link' });
    await waitFor(() => expect(rotating.getAttribute('aria-busy')).toBe('true'));
    expect(rotating.querySelectorAll('svg')).toHaveLength(1);

    await act(async () => release(eventType(1, { publicToken: 'rotated' })));
  });

  it('rejects an invalid timezone before posting the form', async () => {
    mockList.mockResolvedValue([]);
    render(<EventTypesPanel canWrite />);

    fireEvent.click(await screen.findByText('New event type'));
    fireEvent.change(await screen.findByLabelText(/^Timezone/), {
      target: { value: 'Not/AZone' },
    });
    fireEvent.click(screen.getByText('Create event type'));

    expect(
      await screen.findByText('Enter a valid IANA timezone, e.g. America/New_York.'),
    ).toBeTruthy();
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('creates one event type when submit is clicked twice before rerender', async () => {
    mockList.mockResolvedValue([]);
    mockCreate.mockImplementation(() => new Promise(() => {}));
    render(<EventTypesPanel canWrite />);

    fireEvent.click(await screen.findByText('New event type'));
    const submit = await screen.findByRole('button', { name: 'Create event type' });
    act(() => {
      fireEvent.click(submit);
      fireEvent.click(submit);
    });

    expect(mockCreate).toHaveBeenCalledTimes(1);
  });

  it('keeps the event type form usable after a failed save request', async () => {
    mockList.mockResolvedValue([]);
    mockCreate
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(eventType(1, { title: 'Intro call' }));
    render(<EventTypesPanel canWrite />);

    fireEvent.click(await screen.findByText('New event type'));
    fireEvent.click(await screen.findByRole('button', { name: 'Create event type' }));
    expect(await screen.findByRole('alert')).toHaveProperty(
      'textContent',
      'Couldn’t save this event type. Please try again.',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Create event type' }));
    expect(await screen.findByText('Intro call')).toBeTruthy();
    expect(mockCreate).toHaveBeenCalledTimes(2);
  });

  it('rejects blank titles and out-of-range booking windows before posting', async () => {
    mockList.mockResolvedValue([]);
    render(<EventTypesPanel canWrite />);

    fireEvent.click(await screen.findByText('New event type'));
    fireEvent.change(await screen.findByLabelText('Title'), { target: { value: '   ' } });
    fireEvent.click(screen.getByText('Create event type'));
    expect(await screen.findByText('Give this event type a title.')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Office hours' } });
    fireEvent.change(screen.getByLabelText('Booking window (days)'), {
      target: { value: '366' },
    });
    fireEvent.click(screen.getByText('Create event type'));
    expect(
      await screen.findByText('Booking window must be a whole number from 1 to 365.'),
    ).toBeTruthy();
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('never calls the owner-only endpoint for a guest', () => {
    render(<EventTypesPanel canWrite={false} />);

    expect(mockList).not.toHaveBeenCalled();
    expect(screen.getByText('Sign in free to create and share bookable event links.')).toBeTruthy();
  });

  it('offers a retry instead of a false "no links yet" when the load fails', async () => {
    mockList.mockResolvedValueOnce(null).mockResolvedValueOnce([eventType(1)]);
    render(<EventTypesPanel canWrite />);

    expect(await screen.findByText('Couldn’t load your event types')).toBeTruthy();
    expect(screen.queryByText('Create your first event type')).toBeNull();

    fireEvent.click(screen.getByText('Try again'));
    expect(await screen.findByText('Call 1')).toBeTruthy();
  });

  it('guides a first-time owner to publish availability before sharing', async () => {
    mockList.mockResolvedValue([]);
    render(<EventTypesPanel canWrite />);

    expect(await screen.findByText(/publish your weekly availability/i)).toBeTruthy();
  });

  it('opens availability instead of letting a first-time host publish an empty link', async () => {
    mockList.mockResolvedValue([]);
    mockAvailability.mockResolvedValue({ rules: [], overrides: [] });
    const onOpenAvailability = vi.fn();
    render(<EventTypesPanel canWrite onOpenAvailability={onOpenAvailability} />);

    fireEvent.click(await screen.findByText('New event type'));

    await waitFor(() => expect(onOpenAvailability).toHaveBeenCalledTimes(1));
    expect(
      screen.getByText('Publish your weekly availability before creating a shareable link.'),
    ).toBeTruthy();
    expect(screen.queryByText('Create event type')).toBeNull();
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('keeps rare link actions out of sight until a row’s More is opened', async () => {
    mockList.mockResolvedValue([eventType(1)]);
    render(<EventTypesPanel canWrite />);

    const more = await screen.findByLabelText('More actions for Call 1');
    expect(more.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('Rotate link')).toBeNull();
    expect(screen.queryByText('Disable link')).toBeNull();
    // Copying the link stays one click away.
    expect(screen.getByRole('button', { name: /Copy link/ })).toBeTruthy();

    fireEvent.click(more);
    expect(more.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('Rotate link')).toBeTruthy();
    expect(screen.getByText('Disable link')).toBeTruthy();

    fireEvent.click(more);
    expect(screen.queryByText('Rotate link')).toBeNull();
  });

  it('creates an interview type with the chosen duration from the compact form', async () => {
    mockList.mockResolvedValue([]);
    mockCreate.mockResolvedValue(eventType(9, { title: 'Mock', kind: 'interview' }));
    render(<EventTypesPanel canWrite />);

    fireEvent.click(await screen.findByText('New event type'));
    fireEvent.click(await screen.findByRole('radio', { name: 'Interview' }));
    fireEvent.click(screen.getByRole('radio', { name: '45m' }));
    expect(screen.getByRole('radio', { name: 'Interview' }).getAttribute('aria-checked')).toBe(
      'true',
    );
    expect(screen.getByText('Booking auto-creates a linked interview session.')).toBeTruthy();
    fireEvent.click(screen.getByText('Create event type'));

    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
    expect(mockCreate.mock.calls[0]![0]).toMatchObject({
      kind: 'interview',
      durationMinutes: 45,
    });
  });

  it('fills the open create form from a template, and gives back what was typed', async () => {
    mockList.mockResolvedValue([]);
    const push = vi.fn();
    render(
      <ToastContext.Provider value={{ push }}>
        <EventTypesPanel canWrite />
      </ToastContext.Provider>,
    );
    const title = () => screen.getByPlaceholderText<HTMLInputElement>('Intro call');

    fireEvent.click(await screen.findByText('New event type'));
    await waitFor(() => expect(title().value).toBe('Intro call'));
    fireEvent.change(title(), { target: { value: 'My careful title' } });
    fireEvent.click(screen.getByText(/Browse templates/));
    fireEvent.click(
      await screen.findByRole('button', { name: 'Technical interview: live coding' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Use template' }));

    await waitFor(() => expect(title().value).toBe('Technical interview'));
    expect(push).toHaveBeenCalledTimes(1);
    act(() => push.mock.calls[0]![2].onClick());
    expect(title().value).toBe('My careful title');
  });

  it('gives back the answers typed into a template when another one replaces them', async () => {
    mockList.mockResolvedValue([]);
    const push = vi.fn();
    render(
      <ToastContext.Provider value={{ push }}>
        <EventTypesPanel canWrite />
      </ToastContext.Provider>,
    );
    const title = () => screen.getByPlaceholderText<HTMLInputElement>('Intro call');
    fireEvent.click(await screen.findByText('New event type'));
    await waitFor(() => expect(title().value).toBe('Intro call'));
    fireEvent.click(screen.getByText(/Browse templates/));
    fireEvent.click(await screen.findByRole('button', { name: 'Product demo' }));
    fireEvent.change(screen.getByLabelText('Product or service'), { target: { value: 'Till' } });
    fireEvent.click(screen.getByRole('button', { name: 'Use template' }));
    await waitFor(() => expect(title().value).toBe('Demo of Till'));

    fireEvent.click(screen.getByText(/Browse templates/));
    fireEvent.click(await screen.findByRole('button', { name: 'Start from scratch' }));
    expect(title().value).toBe('Intro call');
    act(() => push.mock.calls[0]![2].onClick());
    expect(title().value).toBe('Demo of Till');
  });

  it('refuses to publish a blank, and names it', async () => {
    mockList.mockResolvedValue([]);
    render(<EventTypesPanel canWrite />);
    fireEvent.click(await screen.findByText('New event type'));
    fireEvent.change(await screen.findByLabelText('Location / meeting link'), {
      target: { value: '[[Where you meet]]' },
    });
    fireEvent.click(screen.getByText('Create event type'));
    expect(screen.getByRole('alert').textContent).toContain('[[Where you meet]]');
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('keeps edited invite wording for its event after the dialog closes', async () => {
    mockList.mockResolvedValue([eventType(1), eventType(2)]);
    render(<EventTypesPanel canWrite />);
    const message = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Message' });
    fireEvent.click(await screen.findByLabelText('Share Call 1'));
    fireEvent.click(screen.getByText('Add prefill info'));
    fireEvent.change(screen.getByLabelText('Guest name'), { target: { value: 'Alex Chen' } });
    fireEvent.click(screen.getByRole('tab', { name: /Email invite/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Edit wording' }));
    fireEvent.change(message(), { target: { value: `My words ${message().value}` } });
    fireEvent.click(screen.getByRole('button', { name: 'Close share options' }));
    fireEvent.click(screen.getByLabelText('Share Call 2'));
    fireEvent.click(screen.getByRole('tab', { name: /Email invite/ }));
    expect(await screen.findByRole('button', { name: 'Edit wording' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close share options' }));

    fireEvent.click(screen.getByLabelText('Share Call 1'));
    fireEvent.click(screen.getByRole('tab', { name: /Email invite/ }));
    // The words stay; the link is for the next guest, so it no longer carries the last one.
    expect(message().value).toMatch(/^My words[\s\S]*\/book\/token-1\s/);
  });

  it('offers no undo when nothing was typed', async () => {
    mockList.mockResolvedValue([]);
    const push = vi.fn();
    render(
      <ToastContext.Provider value={{ push }}>
        <EventTypesPanel canWrite />
      </ToastContext.Provider>,
    );
    fireEvent.click(await screen.findByText('New event type'));
    await screen.findByPlaceholderText('Intro call');
    fireEvent.click(screen.getByText(/Browse templates/));
    fireEvent.click(await screen.findByRole('button', { name: 'Start from scratch' }));
    expect(push).not.toHaveBeenCalled();
  });

  it('fills the place and the gaps from ready answers, but never over a typed place', async () => {
    mockList.mockResolvedValue([eventType(1, { location: 'Room 4, second floor' })]);
    mockCreate.mockResolvedValue(eventType(2));
    render(<EventTypesPanel canWrite />);
    fireEvent.click(await screen.findByText('New event type'));

    fireEvent.click(await screen.findByRole('button', { name: 'Room 4, second floor' }));
    const place = screen.getByLabelText<HTMLInputElement>('Location / meeting link');
    expect(place.value).toBe('Room 4, second floor');
    fireEvent.change(place, { target: { value: '12 Garden Street' } });
    expect(screen.queryByRole('group', { name: 'Ready places' })).toBeNull();

    fireEvent.click(screen.getByText('More options'));
    fireEvent.click(screen.getByRole('button', { name: 'Time to prepare' }));
    fireEvent.click(screen.getByText('Create event type'));
    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
    expect(mockCreate.mock.calls[0]![0]).toMatchObject({
      location: '12 Garden Street',
      bufferBeforeMin: 15,
      bufferAfterMin: 15,
      minNoticeMin: 1440,
      maxAdvanceDays: 45,
    });
  });

  it('keeps the color of a duplicated event type', async () => {
    mockList.mockResolvedValue([eventType(1, { color: 'teal' })]);
    mockCreate.mockResolvedValue(eventType(2));
    render(<EventTypesPanel canWrite />);
    await openMore('Call 1');
    fireEvent.click(screen.getByLabelText('Duplicate Call 1'));
    fireEvent.click(screen.getByText('Create event type'));
    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
    expect(mockCreate.mock.calls[0]![0]).toMatchObject({ title: 'Call 1 (Copy)', color: 'teal' });
  });

  it('closes the form and names the plan limit when booking links are full', async () => {
    mockList.mockResolvedValue([]);
    mockCreate.mockRejectedValue(
      new BookingLinkLimitError({ key: 'booking_links', limit: 1, period: 'never' }),
    );
    render(<EventTypesPanel canWrite />);

    fireEvent.click(await screen.findByText('New event type'));
    fireEvent.click(await screen.findByText('Create event type'));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Your plan keeps 1 active booking link.',
    );
    expect(screen.queryByText('Create event type')).toBeNull();
    // No plan lifts this cap, so there is nothing to sell.
    expect(openUpgrade).not.toHaveBeenCalled();
  });

  it('offers Pro with its real link allowance when a bigger plan lifts the cap', async () => {
    mockList.mockResolvedValue([]);
    mockCreate.mockRejectedValue(
      new BookingLinkLimitError({
        key: 'booking_links',
        limit: 1,
        period: 'never',
        minPlan: 'pro',
      }),
    );
    render(<EventTypesPanel canWrite />);

    fireEvent.click(await screen.findByText('New event type'));
    fireEvent.click(await screen.findByText('Create event type'));

    await waitFor(() => expect(openUpgrade).toHaveBeenCalledTimes(1));
    expect(openUpgrade.mock.calls[0]![0].lede).toMatch(/Pro keeps up to \d+ links live at once\.$/);
  });

  it('moves between segmented choices with the arrow keys', async () => {
    mockList.mockResolvedValue([]);
    render(<EventTypesPanel canWrite />);

    fireEvent.click(await screen.findByText('New event type'));
    const meeting = await screen.findByRole('radio', { name: 'Meeting' });
    expect(meeting.getAttribute('aria-checked')).toBe('true');
    fireEvent.keyDown(meeting, { key: 'ArrowRight' });
    expect(screen.getByRole('radio', { name: 'Interview' }).getAttribute('aria-checked')).toBe(
      'true',
    );
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Interview' }));
  });

  it('reopens More options when a hidden field fails validation', async () => {
    mockList.mockResolvedValue([]);
    render(<EventTypesPanel canWrite />);

    fireEvent.click(await screen.findByText('New event type'));
    const toggle = await screen.findByRole('button', { name: 'More options' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    fireEvent.change(screen.getByLabelText('Booking window (days)'), { target: { value: '0' } });
    fireEvent.click(screen.getByText('Create event type'));

    expect(
      await screen.findByText('Booking window must be a whole number from 1 to 365.'),
    ).toBeTruthy();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
  });

  it("never carries one share's guest prefill into the next event's link", async () => {
    mockList.mockResolvedValue([eventType(1), eventType(2)]);
    render(<EventTypesPanel canWrite />);

    fireEvent.click(await screen.findByLabelText('Share Call 1'));
    fireEvent.click(screen.getByText('Add prefill info'));
    fireEvent.change(screen.getByLabelText('Guest name'), {
      target: { value: 'Alex Chen' },
    });
    expect(
      (screen.getByRole('textbox', { name: 'Booking link' }) as HTMLInputElement).value,
    ).toContain('name=Alex');
    fireEvent.click(screen.getByRole('button', { name: 'Close share options' }));

    fireEvent.click(screen.getByLabelText('Share Call 2'));
    const url = (screen.getByRole('textbox', { name: 'Booking link' }) as HTMLInputElement).value;
    expect(url).toContain('token-2');
    expect(url).not.toContain('Alex');
  });
});
