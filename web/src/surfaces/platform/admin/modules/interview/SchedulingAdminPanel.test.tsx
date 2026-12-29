/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement, ReactNode } from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render as rtlRender,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { MemoryRouter, useLocation } from 'react-router-dom';
let testRuntime = createTestRuntime();
function Address() {
  return <output data-testid="address">{useLocation().search}</output>;
}
function render(ui: ReactElement, address = '/interview?tab=scheduling') {
  return rtlRender(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <MemoryRouter initialEntries={[address]}>
        <RuntimeProvider runtime={testRuntime}>{children}</RuntimeProvider>
        <Address />
      </MemoryRouter>
    ),
  });
}
import { hasAdminUnsavedChanges } from '@admin/shell/forms/adminFormUi';
import { downloadCsv } from '@admin/lib/csv';
import { recordConsoleExport } from '@admin/lib/exportAudit';
import { SchedulingAdminPanel } from './SchedulingAdminPanel';
import {
  getAdminAvailability,
  listAdminBookings,
  listAdminEventTypes,
  replaceAdminAvailability,
  runAdminBookingAction,
  updateAdminEventType,
  upsertAdminAvailabilityOverride,
  type AdminAvailability,
  type AdminBooking,
  type AdminEventType,
} from './schedulingApi';

const toast = vi.fn();
const { dirtyStateObserver } = vi.hoisted(() => ({ dirtyStateObserver: vi.fn() }));

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

vi.mock('@admin/shell/ToastProvider', () => ({ useToast: () => ({ toast }) }));
const permission = vi.hoisted(() => ({ canManage: true }));
vi.mock('@admin/shell/useAdminPermission', () => ({
  useAdminModulePermission: () => permission.canManage,
  useAdminPermission: () => permission.canManage,
  useAdminRole: () => 'admin',
  useIsPlatformOwner: () => false,
}));
vi.mock('@admin/shell/forms/adminFormUi', async () => {
  const actual = await vi.importActual<typeof import('@admin/shell/forms/adminFormUi')>(
    '@admin/shell/forms/adminFormUi',
  );
  return {
    ...actual,
    useUnsavedChangesWarning: (dirty: boolean) => {
      dirtyStateObserver(dirty);
      actual.useUnsavedChangesWarning(dirty);
    },
  };
});
vi.mock('@admin/lib/csv', async () => ({
  ...(await vi.importActual<typeof import('@admin/lib/csv')>('@admin/lib/csv')),
  downloadCsv: vi.fn(),
}));
vi.mock('@admin/lib/exportAudit', () => ({ recordConsoleExport: vi.fn() }));
vi.mock('./schedulingApi', async () => {
  const actual = await vi.importActual<typeof import('./schedulingApi')>('./schedulingApi');
  return {
    ...actual,
    listAdminBookings: vi.fn(),
    listAdminEventTypes: vi.fn(),
    runAdminBookingAction: vi.fn(),
    getAdminAvailability: vi.fn(),
    replaceAdminAvailability: vi.fn(),
    upsertAdminAvailabilityOverride: vi.fn(),
    deleteAdminAvailabilityOverride: vi.fn(),
    createAdminEventType: vi.fn(),
    updateAdminEventType: vi.fn(),
  };
});

const booking = {
  id: 'booking-1',
  eventTypeId: 'event-1',
  eventTitle: 'System design interview',
  ownerProfileId: 'owner-1',
  ownerName: 'Grace Hopper',
  ownerEmail: 'grace@example.com',
  startsAt: '2026-08-20T16:00:00Z',
  endsAt: '2026-08-20T16:30:00Z',
  inviteeName: 'Ada Lovelace',
  inviteeEmail: 'ada@example.com',
  inviteeTimezone: 'America/Chicago',
  status: 'confirmed' as const,
  interviewSessionId: '',
  createdAt: '2026-08-01T00:00:00Z',
  updatedAt: '2026-08-02T00:00:00Z',
};

const secondBooking = {
  ...booking,
  id: 'booking-2',
  eventTitle: 'Architecture review',
  startsAt: '2026-08-21T18:00:00Z',
  endsAt: '2026-08-21T18:30:00Z',
};

const ownerAAvailability: AdminAvailability = {
  rules: [{ dayOfWeek: 1, startMinute: 9 * 60, endMinute: 17 * 60 }],
  overrides: [],
};

const ownerBAvailability: AdminAvailability = {
  rules: [{ dayOfWeek: 1, startMinute: 11 * 60, endMinute: 19 * 60 }],
  overrides: [],
};

const eventType: AdminEventType = {
  id: 'event-1',
  ownerProfileId: 'owner-1',
  ownerName: 'Grace Hopper',
  ownerEmail: 'grace@example.com',
  linkEnabled: true,
  status: 'active',
  title: 'System design interview',
  description: 'Architecture interview',
  durationMinutes: 30,
  bufferBeforeMin: 0,
  bufferAfterMin: 0,
  minNoticeMin: 240,
  maxAdvanceDays: 60,
  timezone: 'UTC',
  location: '',
  color: '',
  kind: 'interview',
  createdAt: '2026-08-01T00:00:00Z',
  updatedAt: '2026-08-02T00:00:00Z',
};

async function renderBookingEditor() {
  // Selecting the first row resets the draft in an effect after the editor appears.
  await act(async () => {
    render(<SchedulingAdminPanel />);
  });
}

describe('SchedulingAdminPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    permission.canManage = true;
    toast.mockReset();
    vi.mocked(getAdminAvailability).mockReset();
    vi.mocked(replaceAdminAvailability).mockReset();
    vi.mocked(listAdminBookings).mockReset();
    vi.mocked(runAdminBookingAction).mockReset();
    vi.mocked(listAdminBookings).mockResolvedValue({ rows: [booking], total: 1 });
    vi.mocked(listAdminEventTypes).mockResolvedValue({ rows: [], total: 0 });
    vi.mocked(runAdminBookingAction).mockResolvedValue({
      ok: true,
      status: 200,
      data: { booking: { ...booking, status: 'canceled' } },
    });
  });

  afterEach(() => {
    cleanup();
    testRuntime.dispose();
    testRuntime = createTestRuntime();
  });

  it('keeps the open tab in the address and opens the one the address names', async () => {
    const address = () => screen.getByTestId('address').textContent;
    const first = render(<SchedulingAdminPanel />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Event types' }));
    expect(address()).toBe('?tab=scheduling&section=event-types');
    fireEvent.click(screen.getByRole('tab', { name: 'Bookings' }));
    expect(address()).toBe('?tab=scheduling');
    first.unmount();

    render(<SchedulingAdminPanel />, '/interview?tab=scheduling&section=availability');
    expect(await screen.findByRole('tabpanel', { name: 'Availability' })).toBeTruthy();
  });

  it('requires a reason and confirms a booking cancellation', async () => {
    await renderBookingEditor();
    expect((await screen.findAllByText('System design interview')).length).toBeGreaterThan(0);
    const cancelAction = screen.getByRole('button', { name: 'Cancel' }) as HTMLButtonElement;
    await waitFor(() => expect(cancelAction.disabled).toBe(false));
    fireEvent.click(cancelAction);
    expect(toast).toHaveBeenCalledWith(
      'Add a reason of at least 3 characters before changing a booking.',
      'bad',
    );
    expect(runAdminBookingAction).not.toHaveBeenCalled();

    fireEvent.change(screen.getByPlaceholderText('Why is this change needed?'), {
      target: { value: 'Duplicate customer booking' },
    });
    fireEvent.click(cancelAction);
    const dialog = await screen.findByRole('dialog');
    // The confirm used to render the raw enum, so this dialog had TWO buttons
    // named "cancel" — the dismiss and the one that cancels a customer's
    // confirmed interview — and this test had to click "the last one".
    expect(within(dialog).getAllByRole('button', { name: /^cancel$/i })).toHaveLength(1);
    expect(within(dialog).getByText(/System design interview/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel booking' }));

    await waitFor(() =>
      expect(runAdminBookingAction).toHaveBeenCalledWith('booking-1', {
        action: 'cancel',
        reason: 'Duplicate customer booking',
      }),
    );
  });

  // The confirm closes on a normal return: a refused cancel used to dismiss it
  // as though the booking had been canceled.
  it('keeps the confirm open with the server reason when a booking action is refused', async () => {
    vi.mocked(runAdminBookingAction).mockResolvedValue({
      ok: false,
      status: 409,
      error: 'booking is already canceled',
    });
    await renderBookingEditor();
    expect((await screen.findAllByText('System design interview')).length).toBeGreaterThan(0);
    const cancelAction = screen.getByRole('button', { name: 'Cancel' }) as HTMLButtonElement;
    await waitFor(() => expect(cancelAction.disabled).toBe(false));
    fireEvent.change(screen.getByPlaceholderText('Why is this change needed?'), {
      target: { value: 'Duplicate customer booking' },
    });
    fireEvent.click(cancelAction);
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel booking' }));

    expect(await within(dialog).findByText('booking is already canceled')).toBeTruthy();
    expect(screen.getByRole('dialog')).toBe(dialog);
    expect(toast).not.toHaveBeenCalledWith(expect.stringMatching(/^Booking marked/), 'good');
  });

  it('keeps a saved reschedule visible when the follow-up reload fails', async () => {
    const nextLocalStart = '2026-08-22T11:45';
    const savedBooking: AdminBooking = {
      ...booking,
      eventTitle: 'Rescheduled system design interview',
      inviteeName: 'Ada Updated',
      ownerName: 'Grace Updated',
      startsAt: new Date(nextLocalStart).toISOString(),
      endsAt: new Date('2026-08-22T12:15').toISOString(),
      updatedAt: '2026-08-22T09:45:00Z',
    };
    vi.mocked(listAdminBookings)
      .mockResolvedValueOnce({ rows: [booking], total: 1 })
      .mockRejectedValueOnce(new Error('bookings offline'));
    vi.mocked(runAdminBookingAction).mockResolvedValue({
      ok: true,
      status: 200,
      data: { booking: savedBooking },
    });
    await renderBookingEditor();
    await screen.findByRole('button', { name: /System design interview/ });
    fireEvent.change(screen.getByPlaceholderText('Why is this change needed?'), {
      target: { value: 'Move customer interview' },
    });
    fireEvent.change(screen.getByLabelText('New start time'), {
      target: { value: nextLocalStart },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reschedule' }));
    const dialog = await screen.findByRole('dialog', { name: /Reschedule this booking/ });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reschedule booking' }));

    expect(await screen.findByText('bookings offline')).toBeTruthy();
    expect((screen.getByLabelText('New start time') as HTMLInputElement).value).toBe(
      nextLocalStart,
    );
    expect(
      screen.getByRole('button', { name: /Rescheduled system design interview/ }),
    ).toBeTruthy();
    expect(screen.getAllByText('Ada Updated').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Grace Updated').length).toBeGreaterThan(0);
    const savedRow = screen
      .getByRole('button', { name: /Rescheduled system design interview/ })
      .closest('tr');
    expect(within(savedRow as HTMLTableRowElement).getByText('confirmed')).toBeTruthy();
    expect(screen.getByText('1 booking')).toBeTruthy();
    expect(
      (screen.getByPlaceholderText('Why is this change needed?') as HTMLTextAreaElement).value,
    ).toBe('');
    await waitFor(() => expect(hasAdminUnsavedChanges(testRuntime)).toBe(false));
  });

  it('keeps a saved reschedule visible when the follow-up reload is stale', async () => {
    const nextLocalStart = '2026-08-23T13:15';
    const savedBooking: AdminBooking = {
      ...booking,
      eventTitle: 'Saved reschedule response',
      startsAt: new Date(nextLocalStart).toISOString(),
      updatedAt: '2026-08-23T11:15:00Z',
    };
    const reload = deferred<{ rows: AdminBooking[]; total: number }>();
    vi.mocked(listAdminBookings)
      .mockResolvedValueOnce({ rows: [booking], total: 1 })
      .mockReturnValueOnce(reload.promise);
    vi.mocked(runAdminBookingAction).mockResolvedValue({
      ok: true,
      status: 200,
      data: { booking: savedBooking },
    });
    await renderBookingEditor();
    await screen.findByRole('button', { name: /System design interview/ });
    const reschedule = screen.getByRole('button', { name: 'Reschedule' }) as HTMLButtonElement;
    await waitFor(() => expect(reschedule.disabled).toBe(false));
    fireEvent.change(screen.getByPlaceholderText('Why is this change needed?'), {
      target: { value: 'Move customer interview again' },
    });
    fireEvent.change(screen.getByLabelText('New start time'), {
      target: { value: nextLocalStart },
    });
    fireEvent.click(reschedule);
    const dialog = await screen.findByRole('dialog', { name: /Reschedule this booking/ });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reschedule booking' }));

    await waitFor(() => expect(vi.mocked(listAdminBookings)).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect((screen.getByLabelText('New start time') as HTMLInputElement).value).toBe(
        nextLocalStart,
      ),
    );
    expect(screen.getByText('Saved reschedule response')).toBeTruthy();
    await act(async () => {
      reload.resolve({ rows: [booking], total: 1 });
      await reload.promise;
    });
    await waitFor(() =>
      expect((screen.getByLabelText('New start time') as HTMLInputElement).value).toBe(
        nextLocalStart,
      ),
    );
    const savedButton = screen.getByRole('button', { name: /System design interview/ });
    expect(
      within(savedButton.closest('tr') as HTMLTableRowElement).getByText('confirmed'),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Saved reschedule response/ })).toBeNull();
    expect(screen.getByText('1 booking')).toBeTruthy();
    await waitFor(() => expect(hasAdminUnsavedChanges(testRuntime)).toBe(false));
  });

  it('advances the high-water floor when the reload has a genuinely newer booking', async () => {
    const savedLocalStart = '2026-08-24T10:30';
    const newerLocalStart = '2026-08-24T12:30';
    const savedBooking: AdminBooking = {
      ...booking,
      eventTitle: 'Action response booking',
      inviteeName: 'Action response invitee',
      startsAt: new Date(savedLocalStart).toISOString(),
      updatedAt: '2026-08-24T08:30:00Z',
    };
    const newerBooking: AdminBooking = {
      ...savedBooking,
      eventTitle: 'Newer server booking',
      inviteeName: 'Newer server invitee',
      startsAt: new Date(newerLocalStart).toISOString(),
      updatedAt: '2026-08-24T10:30:00Z',
    };
    const reload = deferred<{ rows: AdminBooking[]; total: number }>();
    const staleRefresh = deferred<{ rows: AdminBooking[]; total: number }>();
    vi.mocked(listAdminBookings)
      .mockResolvedValueOnce({ rows: [booking], total: 1 })
      .mockReturnValueOnce(reload.promise)
      .mockReturnValueOnce(staleRefresh.promise);
    vi.mocked(runAdminBookingAction).mockResolvedValue({
      ok: true,
      status: 200,
      data: { booking: savedBooking },
    });
    await renderBookingEditor();
    await screen.findByRole('button', { name: /System design interview/ });
    const reschedule = screen.getByRole('button', { name: 'Reschedule' }) as HTMLButtonElement;
    await waitFor(() => expect(reschedule.disabled).toBe(false));
    fireEvent.change(screen.getByPlaceholderText('Why is this change needed?'), {
      target: { value: 'Move customer interview to latest slot' },
    });
    fireEvent.change(screen.getByLabelText('New start time'), {
      target: { value: savedLocalStart },
    });
    await waitFor(() =>
      expect((screen.getByLabelText('New start time') as HTMLInputElement).value).toBe(
        savedLocalStart,
      ),
    );
    fireEvent.click(reschedule);
    const dialog = await screen.findByRole('dialog', { name: /Reschedule this booking/ });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reschedule booking' }));

    await waitFor(() => expect(vi.mocked(listAdminBookings)).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('Action response booking')).toBeTruthy();
    expect((screen.getByLabelText('New start time') as HTMLInputElement).value).toBe(
      savedLocalStart,
    );
    await act(async () => {
      reload.resolve({ rows: [newerBooking], total: 1 });
      await reload.promise;
    });

    expect(await screen.findByRole('button', { name: /Newer server booking/ })).toBeTruthy();
    expect(screen.getAllByText('Newer server invitee').length).toBeGreaterThan(0);
    expect((screen.getByLabelText('New start time') as HTMLInputElement).value).toBe(
      newerLocalStart,
    );
    expect(screen.queryByRole('button', { name: /Action response booking/ })).toBeNull();
    expect(
      (screen.getByPlaceholderText('Why is this change needed?') as HTMLTextAreaElement).value,
    ).toBe('');
    await waitFor(() => expect(hasAdminUnsavedChanges(testRuntime)).toBe(false));
    const newerRow = screen.getByRole('button', { name: /Newer server booking/ }).closest('tr');
    expect(within(newerRow as HTMLTableRowElement).getByText('confirmed')).toBeTruthy();
    expect(screen.getByText('1 booking')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(vi.mocked(listAdminBookings)).toHaveBeenCalledTimes(3));
    await act(async () => {
      staleRefresh.resolve({ rows: [booking], total: 1 });
      await staleRefresh.promise;
    });

    const preservedNewer = await screen.findByRole('button', { name: /System design interview/ });
    expect(
      within(preservedNewer.closest('tr') as HTMLTableRowElement).getByText('confirmed'),
    ).toBeTruthy();
    expect(screen.getAllByText('Ada Lovelace').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Grace Hopper').length).toBeGreaterThan(0);
    expect((screen.getByLabelText('New start time') as HTMLInputElement).value).toBe(
      newerLocalStart,
    );
    expect(screen.queryByRole('button', { name: /Newer server booking/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Action response booking/ })).toBeNull();
    expect(screen.getByText('1 booking')).toBeTruthy();
  });

  it('lets a valid server timestamp advance a saved floor with an invalid timestamp', async () => {
    const savedLocalStart = '2026-08-25T10:30';
    const validLocalStart = '2026-08-25T12:30';
    const savedBooking: AdminBooking = {
      ...booking,
      eventTitle: 'Invalid timestamp action response',
      startsAt: new Date(savedLocalStart).toISOString(),
      updatedAt: 'invalid-action-timestamp',
    };
    const validBooking: AdminBooking = {
      ...savedBooking,
      eventTitle: 'Valid timestamp server booking',
      inviteeName: 'Valid timestamp invitee',
      startsAt: new Date(validLocalStart).toISOString(),
      updatedAt: '2026-08-25T10:30:00Z',
    };
    vi.mocked(listAdminBookings)
      .mockResolvedValueOnce({ rows: [booking], total: 1 })
      .mockResolvedValueOnce({ rows: [validBooking], total: 1 })
      .mockResolvedValueOnce({ rows: [booking], total: 1 });
    vi.mocked(runAdminBookingAction).mockResolvedValue({
      ok: true,
      status: 200,
      data: { booking: savedBooking },
    });
    await renderBookingEditor();
    await screen.findByRole('button', { name: /System design interview/ });
    const reschedule = screen.getByRole('button', { name: 'Reschedule' }) as HTMLButtonElement;
    await waitFor(() => expect(reschedule.disabled).toBe(false));
    fireEvent.change(screen.getByPlaceholderText('Why is this change needed?'), {
      target: { value: 'Replace invalid action timestamp safely' },
    });
    fireEvent.change(screen.getByLabelText('New start time'), {
      target: { value: savedLocalStart },
    });
    await waitFor(() =>
      expect((screen.getByLabelText('New start time') as HTMLInputElement).value).toBe(
        savedLocalStart,
      ),
    );
    fireEvent.click(reschedule);
    const dialog = await screen.findByRole('dialog', { name: /Reschedule this booking/ });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reschedule booking' }));

    const validButton = await screen.findByRole('button', {
      name: /Valid timestamp server booking/,
    });
    expect(
      within(validButton.closest('tr') as HTMLTableRowElement).getByText('confirmed'),
    ).toBeTruthy();
    expect(screen.getAllByText('Valid timestamp invitee').length).toBeGreaterThan(0);
    expect((screen.getByLabelText('New start time') as HTMLInputElement).value).toBe(
      validLocalStart,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(vi.mocked(listAdminBookings)).toHaveBeenCalledTimes(3));
    await waitFor(() =>
      expect((screen.getByRole('button', { name: 'Refresh' }) as HTMLButtonElement).disabled).toBe(
        false,
      ),
    );
    expect(await screen.findByRole('button', { name: /System design interview/ })).toBeTruthy();
    expect((screen.getByLabelText('New start time') as HTMLInputElement).value).toBe(
      validLocalStart,
    );
    expect(screen.queryByRole('button', { name: /Valid timestamp server booking/ })).toBeNull();
    expect(screen.getByText('1 booking')).toBeTruthy();
  });

  it('trusts server query semantics when reconciling a newer booking', async () => {
    const savedLocalStart = '2026-08-26T10:30';
    const newerLocalStart = '2026-08-26T12:30';
    const savedBooking: AdminBooking = {
      ...booking,
      eventTitle: 'Query action response',
      startsAt: new Date(savedLocalStart).toISOString(),
      updatedAt: '2026-08-26T08:30:00Z',
    };
    const newerBooking: AdminBooking = {
      ...savedBooking,
      eventTitle: 'Provider query result',
      inviteeName: 'Provider-owned alias match',
      startsAt: new Date(newerLocalStart).toISOString(),
      updatedAt: '2026-08-26T10:30:00Z',
    };
    vi.mocked(listAdminBookings)
      .mockResolvedValueOnce({ rows: [booking], total: 1 })
      .mockResolvedValueOnce({ rows: [booking], total: 1 })
      .mockResolvedValueOnce({ rows: [newerBooking], total: 1 });
    vi.mocked(runAdminBookingAction).mockResolvedValue({
      ok: true,
      status: 200,
      data: { booking: savedBooking },
    });
    await renderBookingEditor();
    await screen.findByRole('button', { name: /System design interview/ });
    fireEvent.change(screen.getByPlaceholderText('Search bookings'), {
      target: { value: 'external-provider-alias' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() =>
      expect(vi.mocked(listAdminBookings).mock.calls.at(-1)?.[0].query).toBe(
        'external-provider-alias',
      ),
    );
    await waitFor(() =>
      expect((screen.getByRole('button', { name: 'Refresh' }) as HTMLButtonElement).disabled).toBe(
        false,
      ),
    );

    fireEvent.change(screen.getByPlaceholderText('Why is this change needed?'), {
      target: { value: 'Honor provider query interpretation' },
    });
    fireEvent.change(screen.getByLabelText('New start time'), {
      target: { value: savedLocalStart },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reschedule' }));
    const dialog = await screen.findByRole('dialog', { name: /Reschedule this booking/ });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reschedule booking' }));

    const newerButton = await screen.findByRole('button', { name: /Provider query result/ });
    expect(
      within(newerButton.closest('tr') as HTMLTableRowElement).getByText('confirmed'),
    ).toBeTruthy();
    expect(screen.getAllByText('Provider-owned alias match').length).toBeGreaterThan(0);
    expect((screen.getByLabelText('New start time') as HTMLInputElement).value).toBe(
      newerLocalStart,
    );
    expect(screen.getByText('1 booking')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Query action response/ })).toBeNull();
    expect(vi.mocked(listAdminBookings).mock.calls.at(-1)?.[0].query).toBe(
      'external-provider-alias',
    );
  });

  it('merges equal-version joined metadata without losing saved lifecycle fields', async () => {
    const savedLocalStart = '2026-08-31T10:30';
    const savedBooking: AdminBooking = {
      ...booking,
      eventTitle: 'Action response metadata',
      ownerName: 'Action response owner',
      startsAt: new Date(savedLocalStart).toISOString(),
      endsAt: new Date('2026-08-31T11:00').toISOString(),
      updatedAt: '2026-08-31T08:30:00Z',
    };
    const equalVersionBooking: AdminBooking = {
      ...booking,
      eventTitle: 'Renamed joined event',
      ownerName: 'Updated joined owner',
      ownerEmail: 'updated-owner@example.com',
      startsAt: savedBooking.startsAt,
      endsAt: savedBooking.endsAt,
      status: savedBooking.status,
      updatedAt: savedBooking.updatedAt,
    };
    const laterMetadataBooking: AdminBooking = {
      ...equalVersionBooking,
      eventTitle: 'Renamed joined event v2',
      ownerName: 'Latest joined owner',
      ownerEmail: 'latest-owner@example.com',
    };
    vi.mocked(listAdminBookings)
      .mockResolvedValueOnce({ rows: [booking], total: 1 })
      .mockResolvedValueOnce({ rows: [booking], total: 1 })
      .mockResolvedValueOnce({ rows: [equalVersionBooking], total: 1 })
      .mockResolvedValueOnce({ rows: [laterMetadataBooking], total: 1 });
    vi.mocked(runAdminBookingAction).mockResolvedValue({
      ok: true,
      status: 200,
      data: { booking: savedBooking },
    });
    await renderBookingEditor();
    await screen.findByRole('button', { name: /System design interview/ });
    fireEvent.change(screen.getByPlaceholderText('Search bookings'), {
      target: { value: 'renamed joined event' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() =>
      expect(vi.mocked(listAdminBookings).mock.calls.at(-1)?.[0].query).toBe(
        'renamed joined event',
      ),
    );
    await waitFor(() =>
      expect((screen.getByRole('button', { name: 'Refresh' }) as HTMLButtonElement).disabled).toBe(
        false,
      ),
    );

    fireEvent.change(screen.getByPlaceholderText('Why is this change needed?'), {
      target: { value: 'Preserve lifecycle while joins refresh' },
    });
    fireEvent.change(screen.getByLabelText('New start time'), {
      target: { value: savedLocalStart },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reschedule' }));
    const dialog = await screen.findByRole('dialog', { name: /Reschedule this booking/ });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reschedule booking' }));

    const equalVersionButton = await screen.findByRole('button', {
      name: /Renamed joined event/,
    });
    expect(
      within(equalVersionButton.closest('tr') as HTMLTableRowElement).getByText('confirmed'),
    ).toBeTruthy();
    expect(screen.getAllByText('Updated joined owner').length).toBeGreaterThan(0);
    expect((screen.getByLabelText('New start time') as HTMLInputElement).value).toBe(
      savedLocalStart,
    );
    expect(screen.queryByRole('button', { name: /Action response metadata/ })).toBeNull();
    expect(screen.getByText('1 booking')).toBeTruthy();
    expect(
      (screen.getByPlaceholderText('Why is this change needed?') as HTMLTextAreaElement).value,
    ).toBe('');
    await waitFor(() => expect(hasAdminUnsavedChanges(testRuntime)).toBe(false));

    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(vi.mocked(listAdminBookings)).toHaveBeenCalledTimes(4));
    await waitFor(() =>
      expect((screen.getByRole('button', { name: 'Refresh' }) as HTMLButtonElement).disabled).toBe(
        false,
      ),
    );
    const laterMetadataButton = screen.getByRole('button', {
      name: /Renamed joined event v2/,
    });
    expect(
      within(laterMetadataButton.closest('tr') as HTMLTableRowElement).getByText('confirmed'),
    ).toBeTruthy();
    expect(screen.getAllByText('Latest joined owner').length).toBeGreaterThan(0);
    expect((screen.getByLabelText('New start time') as HTMLInputElement).value).toBe(
      savedLocalStart,
    );
    expect(screen.getByText('1 booking')).toBeTruthy();
    await waitFor(() => expect(hasAdminUnsavedChanges(testRuntime)).toBe(false));
  });

  it('recovers action controls without waiting for a hung superseded reload', async () => {
    const savedLocalStart = '2026-08-27T10:30';
    const newerLocalStart = '2026-08-27T12:30';
    const savedBooking: AdminBooking = {
      ...booking,
      eventTitle: 'Superseded action response',
      startsAt: new Date(savedLocalStart).toISOString(),
      updatedAt: '2026-08-27T08:30:00Z',
    };
    const newerBooking: AdminBooking = {
      ...savedBooking,
      eventTitle: 'Superseding request result',
      startsAt: new Date(newerLocalStart).toISOString(),
      updatedAt: '2026-08-27T10:30:00Z',
    };
    const supersededReload = deferred<{ rows: AdminBooking[]; total: number }>();
    const staleRefresh = deferred<{ rows: AdminBooking[]; total: number }>();
    vi.mocked(listAdminBookings)
      .mockResolvedValueOnce({ rows: [booking], total: 1 })
      .mockReturnValueOnce(supersededReload.promise)
      .mockResolvedValueOnce({ rows: [newerBooking], total: 1 })
      .mockReturnValueOnce(staleRefresh.promise);
    vi.mocked(runAdminBookingAction).mockResolvedValue({
      ok: true,
      status: 200,
      data: { booking: savedBooking },
    });
    await renderBookingEditor();
    await screen.findByRole('button', { name: /System design interview/ });
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Reschedule' }) as HTMLButtonElement).disabled,
      ).toBe(false),
    );
    fireEvent.change(screen.getByPlaceholderText('Why is this change needed?'), {
      target: { value: 'Move while changing active filter' },
    });
    fireEvent.change(screen.getByLabelText('New start time'), {
      target: { value: savedLocalStart },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reschedule' }));
    const dialog = await screen.findByRole('dialog', { name: /Reschedule this booking/ });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reschedule booking' }));

    await waitFor(() => expect(vi.mocked(listAdminBookings)).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('Superseded action response')).toBeTruthy();
    await waitFor(() => expect(hasAdminUnsavedChanges(testRuntime)).toBe(false));
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: '' } });
    expect(await screen.findByRole('button', { name: /Superseding request result/ })).toBeTruthy();
    expect(vi.mocked(listAdminBookings)).toHaveBeenCalledTimes(3);

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Superseding request result/ })).toBeTruthy(),
    );
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Reschedule' }) as HTMLButtonElement).disabled,
      ).toBe(false),
    );
    expect((screen.getByRole('button', { name: 'Refresh' }) as HTMLButtonElement).disabled).toBe(
      false,
    );
    expect(
      (screen.getByPlaceholderText('Why is this change needed?') as HTMLTextAreaElement).disabled,
    ).toBe(false);
    expect(screen.queryByText('Superseded action response')).toBeNull();
    expect((screen.getByLabelText('New start time') as HTMLInputElement).value).toBe(
      newerLocalStart,
    );
    expect((screen.getByLabelText('Status') as HTMLSelectElement).value).toBe('');
    expect(screen.getByText('1 booking')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(vi.mocked(listAdminBookings)).toHaveBeenCalledTimes(4));
    await act(async () => {
      staleRefresh.resolve({ rows: [booking], total: 1 });
      await staleRefresh.promise;
    });

    const preservedNewer = await screen.findByRole('button', { name: /System design interview/ });
    expect(
      within(preservedNewer.closest('tr') as HTMLTableRowElement).getByText('confirmed'),
    ).toBeTruthy();
    expect((screen.getByLabelText('New start time') as HTMLInputElement).value).toBe(
      newerLocalStart,
    );
    expect(screen.queryByRole('button', { name: /Superseding request result/ })).toBeNull();
    expect(screen.getByText('1 booking')).toBeTruthy();
  });

  it('retains independent action floors for two bookings', async () => {
    const firstLocalStart = '2026-08-28T10:30';
    const secondLocalStart = '2026-08-29T12:30';
    const savedFirst: AdminBooking = {
      ...booking,
      eventTitle: 'Saved first booking',
      startsAt: new Date(firstLocalStart).toISOString(),
      updatedAt: '2026-08-28T08:30:00Z',
    };
    const savedSecond: AdminBooking = {
      ...secondBooking,
      eventTitle: 'Saved second booking',
      startsAt: new Date(secondLocalStart).toISOString(),
      updatedAt: '2026-08-29T10:30:00Z',
    };
    vi.mocked(listAdminBookings)
      .mockResolvedValueOnce({ rows: [booking, secondBooking], total: 2 })
      .mockResolvedValueOnce({ rows: [booking, secondBooking], total: 2 })
      .mockResolvedValueOnce({ rows: [booking, secondBooking], total: 2 });
    vi.mocked(runAdminBookingAction)
      .mockResolvedValueOnce({ ok: true, status: 200, data: { booking: savedFirst } })
      .mockResolvedValueOnce({ ok: true, status: 200, data: { booking: savedSecond } });
    await renderBookingEditor();
    await screen.findByRole('button', { name: /Architecture review/ });
    fireEvent.change(screen.getByPlaceholderText('Why is this change needed?'), {
      target: { value: 'Move the first interview' },
    });
    fireEvent.change(screen.getByLabelText('New start time'), {
      target: { value: firstLocalStart },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reschedule' }));
    let dialog = await screen.findByRole('dialog', { name: /Reschedule this booking/ });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reschedule booking' }));
    await waitFor(() => expect(vi.mocked(listAdminBookings)).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect((screen.getByRole('button', { name: 'Refresh' }) as HTMLButtonElement).disabled).toBe(
        false,
      ),
    );
    expect(screen.getByRole('button', { name: /System design interview/ })).toBeTruthy();
    expect((screen.getByLabelText('New start time') as HTMLInputElement).value).toBe(
      firstLocalStart,
    );

    fireEvent.click(screen.getByRole('button', { name: /Architecture review/ }));
    await waitFor(() => expect(hasAdminUnsavedChanges(testRuntime)).toBe(false));
    fireEvent.change(screen.getByPlaceholderText('Why is this change needed?'), {
      target: { value: 'Move the second interview' },
    });
    fireEvent.change(screen.getByLabelText('New start time'), {
      target: { value: secondLocalStart },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reschedule' }));
    dialog = await screen.findByRole('dialog', { name: /Reschedule this booking/ });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reschedule booking' }));

    await waitFor(() => expect(vi.mocked(listAdminBookings)).toHaveBeenCalledTimes(3));
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Reschedule' }) as HTMLButtonElement).disabled,
      ).toBe(false),
    );
    const firstButton = await screen.findByRole('button', { name: /System design interview/ });
    const secondButton = screen.getByRole('button', { name: /Architecture review/ });
    expect(
      within(firstButton.closest('tr') as HTMLTableRowElement).getByText('confirmed'),
    ).toBeTruthy();
    expect(
      within(secondButton.closest('tr') as HTMLTableRowElement).getByText('confirmed'),
    ).toBeTruthy();
    expect(screen.getByText('2 bookings')).toBeTruthy();
    expect((screen.getByLabelText('New start time') as HTMLInputElement).value).toBe(
      secondLocalStart,
    );
    fireEvent.click(firstButton);
    expect((screen.getByLabelText('New start time') as HTMLInputElement).value).toBe(
      firstLocalStart,
    );
    await waitFor(() => expect(hasAdminUnsavedChanges(testRuntime)).toBe(false));
  });

  it('removes a terminal action from Confirmed and fixes the total when reload fails', async () => {
    const canceledBooking: AdminBooking = {
      ...booking,
      status: 'canceled',
      updatedAt: '2026-08-25T08:30:00Z',
    };
    vi.mocked(listAdminBookings)
      .mockResolvedValueOnce({ rows: [booking], total: 1 })
      .mockRejectedValueOnce(new Error('bookings offline'));
    vi.mocked(runAdminBookingAction).mockResolvedValue({
      ok: true,
      status: 200,
      data: { booking: canceledBooking },
    });
    await renderBookingEditor();
    await screen.findByRole('button', { name: /System design interview/ });
    fireEvent.change(screen.getByPlaceholderText('Why is this change needed?'), {
      target: { value: 'Cancel duplicate interview' },
    });
    // The row's Cancel stays disabled until its actions resolve, and a click on
    // a disabled button opens nothing — wait for it the way the first test does,
    // or a slow machine loses the dialog and the failure reads as a missing one.
    await waitFor(() => {
      expect(hasAdminUnsavedChanges(testRuntime)).toBe(true);
      expect((screen.getByRole('button', { name: 'Cancel' }) as HTMLButtonElement).disabled).toBe(
        false,
      );
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    const dialog = await screen.findByRole('dialog', { name: /Cancel this booking/ });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel booking' }));

    expect(await screen.findByText('bookings offline')).toBeTruthy();
    expect(screen.getByText('0 bookings')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /System design interview/ })).toBeNull();
    expect(screen.getByText('No bookings match these filters.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
    expect(vi.mocked(listAdminBookings).mock.calls.at(-1)?.[0].status).toBe('confirmed');
    await waitFor(() => expect(hasAdminUnsavedChanges(testRuntime)).toBe(false));
  });

  it('steps back a page when cancelling empties the last one', async () => {
    let canceled = false;
    vi.mocked(listAdminBookings).mockImplementation(async ({ start }) => {
      const total = canceled ? 25 : 26;
      if (start === 0) return { rows: [secondBooking], total };
      return { rows: canceled ? [] : [booking], total };
    });
    vi.mocked(runAdminBookingAction).mockImplementation(async () => {
      canceled = true;
      return { ok: true, status: 200, data: { booking: { ...booking, status: 'canceled' } } };
    });
    await renderBookingEditor();
    await screen.findByRole('button', { name: /Architecture review/ });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    });
    await screen.findByRole('button', { name: /System design interview/ });
    await waitFor(() =>
      expect((screen.getByRole('button', { name: 'Cancel' }) as HTMLButtonElement).disabled).toBe(
        false,
      ),
    );
    fireEvent.change(screen.getByPlaceholderText('Why is this change needed?'), {
      target: { value: 'Duplicate customer booking' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    const dialog = await screen.findByRole('dialog', { name: /Cancel this booking/ });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel booking' }));

    expect(await screen.findByRole('button', { name: /Architecture review/ })).toBeTruthy();
    expect(screen.queryByText('No bookings match these filters.')).toBeNull();
    expect(vi.mocked(listAdminBookings).mock.calls.at(-1)?.[0].start).toBe(0);
  });

  it('does not reinsert a terminal action from a stale Confirmed reload', async () => {
    const canceledBooking: AdminBooking = {
      ...booking,
      status: 'canceled',
      updatedAt: '2026-08-26T08:30:00Z',
    };
    const reload = deferred<{ rows: AdminBooking[]; total: number }>();
    vi.mocked(listAdminBookings)
      .mockResolvedValueOnce({ rows: [booking], total: 1 })
      .mockReturnValueOnce(reload.promise);
    vi.mocked(runAdminBookingAction).mockResolvedValue({
      ok: true,
      status: 200,
      data: { booking: canceledBooking },
    });
    await renderBookingEditor();
    await screen.findByRole('button', { name: /System design interview/ });
    fireEvent.change(screen.getByPlaceholderText('Why is this change needed?'), {
      target: { value: 'Cancel stale duplicate interview' },
    });
    // The row's Cancel stays disabled until its actions resolve, and a click on
    // a disabled button opens nothing — wait for it the way the first test does,
    // or a slow machine loses the dialog and the failure reads as a missing one.
    const cancelAction = screen.getByRole('button', { name: 'Cancel' }) as HTMLButtonElement;
    await waitFor(() => expect(cancelAction.disabled).toBe(false));
    fireEvent.click(cancelAction);
    const dialog = await screen.findByRole('dialog', { name: /Cancel this booking/ });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel booking' }));

    await waitFor(() => expect(vi.mocked(listAdminBookings)).toHaveBeenCalledTimes(2));
    expect(screen.getByText('0 bookings')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /System design interview/ })).toBeNull();
    await act(async () => {
      reload.resolve({ rows: [booking], total: 1 });
      await reload.promise;
    });

    await waitFor(() => expect(screen.getByText('0 bookings')).toBeTruthy());
    expect(screen.queryByRole('button', { name: /System design interview/ })).toBeNull();
    expect(screen.getByText('No bookings match these filters.')).toBeTruthy();
    expect(vi.mocked(listAdminBookings).mock.calls.at(-1)?.[0].status).toBe('confirmed');
    await waitFor(() => expect(hasAdminUnsavedChanges(testRuntime)).toBe(false));
  });

  it('keeps the booking list visible when a refresh fails, and retries it', async () => {
    vi.mocked(listAdminBookings)
      .mockResolvedValueOnce({ rows: [booking], total: 1 })
      .mockRejectedValueOnce(new Error('bookings offline'))
      .mockResolvedValueOnce({ rows: [secondBooking], total: 1 });
    render(<SchedulingAdminPanel />);
    await screen.findAllByText('System design interview');
    expect(dirtyStateObserver).not.toHaveBeenCalledWith(true);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));

    expect(screen.queryByRole('dialog', { name: 'Discard draft and reload bookings?' })).toBeNull();
    expect(await screen.findByText('bookings offline')).toBeTruthy();
    expect(screen.getAllByText('System design interview').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('button', { name: /Architecture review/ })).toBeTruthy();
    expect(screen.queryByText('bookings offline')).toBeNull();
  });

  it('clears the previous page and selection when a new search fails', async () => {
    vi.mocked(listAdminBookings)
      .mockResolvedValueOnce({ rows: [booking], total: 1 })
      .mockRejectedValueOnce(new Error('bookings offline'))
      .mockResolvedValueOnce({ rows: [secondBooking], total: 1 });
    render(<SchedulingAdminPanel />);
    await screen.findByRole('button', { name: /System design interview/ });
    fireEvent.change(screen.getByPlaceholderText('Search bookings'), {
      target: { value: 'grace' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));

    expect(await screen.findByText('bookings offline')).toBeTruthy();
    // The rows on screen answered the old search; under this error they would
    // read as the result of the new one.
    expect(screen.queryByText('System design interview')).toBeNull();
    expect(screen.getByText('0 bookings')).toBeTruthy();
    expect(screen.getByText('Select a booking to manage its lifecycle.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('button', { name: /Architecture review/ })).toBeTruthy();
    expect(vi.mocked(listAdminBookings).mock.calls.at(-1)?.[0].query).toBe('grace');
  });

  it('says why lifecycle actions are locked on a non-confirmed booking', async () => {
    vi.mocked(listAdminBookings).mockResolvedValue({
      rows: [{ ...booking, status: 'completed' }],
      total: 1,
    });
    render(<SchedulingAdminPanel />);
    await screen.findByRole('button', { name: /System design interview/ });
    const reschedule = screen.getByRole('button', { name: 'Reschedule' }) as HTMLButtonElement;
    expect(reschedule.disabled).toBe(true);
    expect(reschedule.title).toBe('Only confirmed bookings can change.');
    expect(screen.getByText('Only confirmed bookings can change.')).toBeTruthy();
  });

  it('keeps bookings read-only without interview manage', async () => {
    permission.canManage = false;
    render(<SchedulingAdminPanel />);
    await screen.findByRole('button', { name: /System design interview/ });
    expect(screen.getByText(/Read-only access/)).toBeTruthy();
    for (const name of ['Reschedule', 'Complete', 'No show', 'Cancel']) {
      expect((screen.getByRole('button', { name }) as HTMLButtonElement).disabled).toBe(true);
    }
    expect(
      (screen.getByPlaceholderText('Why is this change needed?') as HTMLTextAreaElement).disabled,
    ).toBe(true);
  });

  it('keeps event types and availability read-only without interview manage', async () => {
    permission.canManage = false;
    vi.mocked(listAdminEventTypes).mockResolvedValue({ rows: [eventType], total: 1 });
    vi.mocked(getAdminAvailability).mockResolvedValue(ownerAAvailability);
    render(<SchedulingAdminPanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Event types' }));
    await screen.findByRole('button', { name: /System design interview/ });
    // A view grant cannot type a draft it could never save: the fields are
    // inert, so the operator is never asked to discard edits they cannot keep.
    expect((screen.getByLabelText(/Title/) as HTMLInputElement).disabled).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Save event type' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(screen.getByText(/Read-only access/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'New' })).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Availability' }));
    fireEvent.change(screen.getByPlaceholderText('UUID'), { target: { value: 'owner-a' } });
    fireEvent.click(screen.getByRole('button', { name: 'Load schedule' }));
    await screen.findByLabelText('Monday start');
    expect(screen.getByText(/Read-only access/)).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Save weekly schedule' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Save override' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('prefills a new event type with the selected owner and lists known owners', async () => {
    vi.mocked(listAdminEventTypes).mockResolvedValue({ rows: [eventType], total: 1 });
    render(<SchedulingAdminPanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Event types' }));
    await screen.findByRole('button', { name: /System design interview/ });
    fireEvent.click(screen.getByRole('button', { name: 'New' }));
    const owner = screen.getByLabelText(/Owner profile ID/) as HTMLInputElement;
    expect(owner.value).toBe('owner-1');
    expect(owner.disabled).toBe(false);
    const list = document.getElementById(owner.getAttribute('list') ?? '');
    expect(list?.querySelector('option[value="owner-1"]')?.textContent).toBe('Grace Hopper');

    fireEvent.click(screen.getByRole('tab', { name: 'Availability' }));
    const availabilityOwner = screen.getByPlaceholderText('UUID');
    await waitFor(() =>
      expect(
        document
          .getElementById(availabilityOwner.getAttribute('list') ?? '')
          ?.querySelector('option[value="owner-1"]'),
      ).toBeTruthy(),
    );
  });

  it('labels the bookings table and exposes its selected row', async () => {
    render(<SchedulingAdminPanel />);
    const table = await screen.findByRole('table', { name: 'Bookings' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((header) => header.textContent),
    ).toEqual(['Event', 'Invitee', 'Starts', 'Status']);
    const row = within(table)
      .getByRole('button', { name: /System design interview/ })
      .closest('tr');
    expect(row?.getAttribute('aria-selected')).toBe('true');
  });

  it('exposes event type and availability forms without raw-table handoff', async () => {
    render(<SchedulingAdminPanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Event types' }));
    expect(await screen.findByRole('button', { name: 'New' })).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Availability' }));
    expect(screen.getByRole('button', { name: 'Load schedule' })).toBeTruthy();
    expect(screen.queryByText(/DB|raw resource/i)).toBeNull();
  });

  it('uses keyboard-navigable tabs with a named active panel', async () => {
    render(<SchedulingAdminPanel />);

    const tablist = screen.getByRole('tablist', { name: 'Scheduling operations' });
    const bookings = within(tablist).getByRole('tab', { name: 'Bookings' });
    expect(bookings.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tabpanel', { name: 'Bookings' })).toBeTruthy();

    fireEvent.keyDown(bookings, { key: 'ArrowRight' });

    const eventTypes = within(tablist).getByRole('tab', { name: 'Event types' });
    expect(eventTypes.getAttribute('aria-selected')).toBe('true');
    expect(await screen.findByRole('tabpanel', { name: 'Event types' })).toBeTruthy();
  });

  it('shows a deliberate empty state when no event types match', async () => {
    render(<SchedulingAdminPanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Event types' }));

    expect(await screen.findByText('No event types match these filters.')).toBeTruthy();
  });

  it('does not describe a failed event type read as an empty result', async () => {
    vi.mocked(listAdminEventTypes).mockRejectedValue(new Error('event types unavailable'));
    render(<SchedulingAdminPanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Event types' }));

    expect((await screen.findByRole('alert')).textContent).toContain('event types unavailable');
    expect(screen.queryByText('No event types match these filters.')).toBeNull();
  });

  it('keeps an untouched booking clean and does not carry an action reason to another booking', async () => {
    vi.mocked(listAdminBookings).mockResolvedValue({
      rows: [booking, secondBooking],
      total: 2,
    });
    await renderBookingEditor();
    await screen.findByRole('button', { name: /Architecture review/ });

    await waitFor(() => expect(hasAdminUnsavedChanges(testRuntime)).toBe(false));
    const reason = screen.getByPlaceholderText('Why is this change needed?') as HTMLTextAreaElement;
    fireEvent.change(reason, { target: { value: 'Wrong interview slot' } });
    await waitFor(() => expect(hasAdminUnsavedChanges(testRuntime)).toBe(true));

    fireEvent.click(screen.getByRole('button', { name: /Architecture review/ }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Discard this booking action draft?',
    });
    expect(reason.value).toBe('Wrong interview slot');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Discard and switch' }));

    await waitFor(() => {
      expect(
        (screen.getByPlaceholderText('Why is this change needed?') as HTMLTextAreaElement).value,
      ).toBe('');
      expect(hasAdminUnsavedChanges(testRuntime)).toBe(false);
    });
  });

  it('treats explicitly clearing the synchronized start time as a dirty draft', async () => {
    await renderBookingEditor();
    await screen.findByRole('button', { name: /System design interview/ });
    const startsAt = screen.getByLabelText('New start time') as HTMLInputElement;
    await waitFor(() => expect(startsAt.value).not.toBe(''));

    fireEvent.change(startsAt, { target: { value: '' } });
    await waitFor(() => expect(hasAdminUnsavedChanges(testRuntime)).toBe(true));
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));

    expect(
      await screen.findByRole('dialog', { name: 'Discard draft and reload bookings?' }),
    ).toBeTruthy();
  });

  it('does not become transiently dirty when switching clean bookings', async () => {
    vi.mocked(listAdminBookings).mockResolvedValue({
      rows: [booking, secondBooking],
      total: 2,
    });
    await renderBookingEditor();
    const secondBookingButton = await screen.findByRole('button', { name: /Architecture review/ });
    await waitFor(() => expect(hasAdminUnsavedChanges(testRuntime)).toBe(false));
    dirtyStateObserver.mockClear();

    fireEvent.click(secondBookingButton);

    await waitFor(() =>
      expect(secondBookingButton.closest('tr')?.getAttribute('aria-selected')).toBe('true'),
    );
    expect(dirtyStateObserver).not.toHaveBeenCalledWith(true);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    });
    expect(screen.queryByRole('dialog', { name: 'Discard draft and reload bookings?' })).toBeNull();
  });

  it('confirms before a dirty scheduling tab is unmounted', async () => {
    await renderBookingEditor();
    await screen.findByRole('button', { name: /System design interview/ });
    fireEvent.change(screen.getByPlaceholderText('Why is this change needed?'), {
      target: { value: 'Needs a lifecycle update' },
    });
    await waitFor(() => expect(hasAdminUnsavedChanges(testRuntime)).toBe(true));

    fireEvent.click(screen.getByRole('tab', { name: 'Event types' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Discard unsaved scheduling changes?',
    });
    expect(screen.getByPlaceholderText('Why is this change needed?')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.getByPlaceholderText('Why is this change needed?')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Event types' }));
    const confirm = await screen.findByRole('dialog', {
      name: 'Discard unsaved scheduling changes?',
    });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Discard and switch' }));
    expect(await screen.findByRole('button', { name: 'New' })).toBeTruthy();
  });

  it('guards booking refresh and status reloads while an action draft is dirty', async () => {
    const page = { rows: [booking], total: 1 };
    const refresh = deferred<typeof page>();
    vi.mocked(listAdminBookings).mockResolvedValueOnce(page).mockReturnValueOnce(refresh.promise);

    await renderBookingEditor();
    expect(screen.getByRole('button', { name: /System design interview/ })).toBeTruthy();
    const reason = screen.getByPlaceholderText('Why is this change needed?') as HTMLTextAreaElement;
    expect(reason.disabled).toBe(false);
    fireEvent.change(reason, { target: { value: 'Keep this reason' } });
    await waitFor(() => expect(hasAdminUnsavedChanges(testRuntime)).toBe(true));
    const callsBeforeRefresh = vi.mocked(listAdminBookings).mock.calls.length;

    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    let dialog = await screen.findByRole('dialog', { name: 'Discard draft and reload bookings?' });
    expect(vi.mocked(listAdminBookings).mock.calls).toHaveLength(callsBeforeRefresh);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(reason.value).toBe('Keep this reason');

    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    dialog = await screen.findByRole('dialog', { name: 'Discard draft and reload bookings?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Discard and reload' }));
    await waitFor(() =>
      expect(vi.mocked(listAdminBookings).mock.calls.length).toBeGreaterThan(callsBeforeRefresh),
    );
    expect(reason.disabled).toBe(true);
    await act(async () => {
      refresh.resolve(page);
      await refresh.promise;
    });
    expect(reason.disabled).toBe(false);
    expect(reason.value).toBe('');
    expect(hasAdminUnsavedChanges(testRuntime)).toBe(false);

    fireEvent.change(reason, { target: { value: 'Do not lose this filter draft' } });
    await waitFor(() => expect(hasAdminUnsavedChanges(testRuntime)).toBe(true));
    const statusFilter = screen.getByLabelText('Status') as HTMLSelectElement;
    fireEvent.change(statusFilter, { target: { value: 'completed' } });
    dialog = await screen.findByRole('dialog', { name: 'Discard draft and reload bookings?' });
    expect(statusFilter.value).toBe('confirmed');
    expect(
      vi.mocked(listAdminBookings).mock.calls.some(([params]) => params.status === 'completed'),
    ).toBe(false);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Discard and reload' }));
    await waitFor(() =>
      expect(
        vi.mocked(listAdminBookings).mock.calls.some(([params]) => params.status === 'completed'),
      ).toBe(true),
    );
  });

  it('uses an in-app discard dialog for dirty event type actions', async () => {
    vi.mocked(listAdminEventTypes).mockResolvedValue({ rows: [eventType], total: 1 });
    render(<SchedulingAdminPanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Event types' }));
    await screen.findByRole('button', { name: /System design interview/ });
    const title = screen.getByLabelText(/Title/) as HTMLInputElement;
    fireEvent.change(title, { target: { value: 'Edited interview' } });

    fireEvent.click(screen.getByRole('button', { name: 'New' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Discard unsaved event type changes?',
    });
    expect(title.value).toBe('Edited interview');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(title.value).toBe('Edited interview');

    fireEvent.click(screen.getByRole('button', { name: 'New' }));
    const confirm = await screen.findByRole('dialog', {
      name: 'Discard unsaved event type changes?',
    });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Discard changes' }));
    await waitFor(() => expect(title.value).toBe('Interview'));
  });

  it('guards dirty event type drafts from search and status reloads', async () => {
    vi.mocked(listAdminEventTypes).mockResolvedValue({ rows: [eventType], total: 1 });
    render(<SchedulingAdminPanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Event types' }));
    await screen.findByRole('button', { name: /System design interview/ });
    const title = screen.getByLabelText(/Title/) as HTMLInputElement;
    fireEvent.change(title, { target: { value: 'Edited before search' } });
    fireEvent.change(screen.getByPlaceholderText('Search event types'), {
      target: { value: 'architecture' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    let dialog = await screen.findByRole('dialog', {
      name: 'Discard unsaved event type changes?',
    });
    expect(
      vi.mocked(listAdminEventTypes).mock.calls.some(([params]) => params.query === 'architecture'),
    ).toBe(false);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Discard changes' }));
    await waitFor(() =>
      expect(
        vi
          .mocked(listAdminEventTypes)
          .mock.calls.some(([params]) => params.query === 'architecture'),
      ).toBe(true),
    );

    fireEvent.change(title, { target: { value: 'Edited before status' } });
    const statusFilter = screen.getAllByLabelText('Status')[0] as HTMLSelectElement;
    fireEvent.change(statusFilter, { target: { value: 'archived' } });
    dialog = await screen.findByRole('dialog', {
      name: 'Discard unsaved event type changes?',
    });
    expect(statusFilter.value).toBe('active');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Discard changes' }));
    await waitFor(() =>
      expect(
        vi.mocked(listAdminEventTypes).mock.calls.some(([params]) => params.status === 'archived'),
      ).toBe(true),
    );
  });

  it('keeps event types visible when a filtered reload fails', async () => {
    vi.mocked(listAdminEventTypes).mockImplementation(async (params) => {
      if (params.query === 'architecture') throw new Error('event types offline');
      return { rows: [eventType], total: 1 };
    });
    render(<SchedulingAdminPanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Event types' }));
    await screen.findByRole('button', { name: /System design interview/ });
    fireEvent.change(screen.getByPlaceholderText('Search event types'), {
      target: { value: 'architecture' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));

    const failure = await screen.findByText('event types offline');
    expect(failure.closest('[role="alert"]')).toBeTruthy();
    expect(screen.getByRole('button', { name: /System design interview/ })).toBeTruthy();
  });

  it('keeps only the latest availability load result', async () => {
    const ownerA = deferred<AdminAvailability>();
    const ownerB = deferred<AdminAvailability>();
    vi.mocked(getAdminAvailability)
      .mockReturnValueOnce(ownerA.promise)
      .mockReturnValueOnce(ownerB.promise);
    render(<SchedulingAdminPanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Availability' }));
    const ownerInput = screen.getByPlaceholderText('UUID');
    const loadButton = screen.getByRole('button', { name: 'Load schedule' });

    fireEvent.change(ownerInput, { target: { value: 'owner-a' } });
    fireEvent.click(loadButton);
    fireEvent.change(ownerInput, { target: { value: 'owner-b' } });
    fireEvent.click(loadButton);

    await act(async () => {
      ownerB.resolve(ownerBAvailability);
      await ownerB.promise;
    });
    await waitFor(() =>
      expect((screen.getByLabelText('Monday start') as HTMLInputElement).value).toBe('11:00'),
    );

    await act(async () => {
      ownerA.resolve(ownerAAvailability);
      await ownerA.promise;
    });
    expect((screen.getByLabelText('Monday start') as HTMLInputElement).value).toBe('11:00');
    expect(screen.queryByText(/This schedule belongs to/)).toBeNull();
  });

  it('disables writes when the visible availability owner differs from the loaded owner', async () => {
    vi.mocked(getAdminAvailability).mockResolvedValue(ownerAAvailability);
    vi.mocked(replaceAdminAvailability).mockResolvedValue({
      ok: true,
      status: 200,
      data: ownerAAvailability,
    });
    render(<SchedulingAdminPanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Availability' }));
    const ownerInput = screen.getByPlaceholderText('UUID');
    fireEvent.change(ownerInput, { target: { value: 'owner-a' } });
    fireEvent.click(screen.getByRole('button', { name: 'Load schedule' }));
    await screen.findByLabelText('Monday start');

    fireEvent.change(screen.getByLabelText(/Operator reason/), {
      target: { value: 'Update working hours' },
    });
    fireEvent.change(ownerInput, { target: { value: 'owner-b' } });

    expect(screen.getByRole('alert').textContent).toContain('This schedule belongs to owner-a');
    expect(
      (screen.getByRole('button', { name: 'Save weekly schedule' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(replaceAdminAvailability).not.toHaveBeenCalled();

    const ownerLoadsBeforeDiscard = vi.mocked(getAdminAvailability).mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Load schedule' }));
    const loadDialog = await screen.findByRole('dialog', {
      name: 'Discard unsaved availability changes?',
    });
    expect(vi.mocked(getAdminAvailability).mock.calls).toHaveLength(ownerLoadsBeforeDiscard);
    fireEvent.click(within(loadDialog).getByRole('button', { name: 'Discard and load' }));
    await waitFor(() => expect(screen.queryByText(/This schedule belongs to/)).toBeNull());
    fireEvent.change(screen.getByLabelText('Monday end'), { target: { value: '18:00' } });
    fireEvent.change(screen.getByLabelText(/Operator reason/), {
      target: { value: 'Update owner B working hours' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save weekly schedule' }));

    await waitFor(() =>
      expect(replaceAdminAvailability).toHaveBeenCalledWith(
        'owner-b',
        expect.arrayContaining([{ dayOfWeek: 1, startMinute: 9 * 60, endMinute: 18 * 60 }]),
        'Update owner B working hours',
        expect.anything(),
      ),
    );
  });

  // An override write answers with the owner's current weekly rules. Adopting
  // them as the weekly save's expectation let that save overwrite hours the
  // owner had changed since the grid was loaded, with no stale-rules refusal.
  it('keeps the loaded weekly rules as the save expectation after an override', async () => {
    vi.mocked(getAdminAvailability).mockResolvedValue(ownerAAvailability);
    vi.mocked(upsertAdminAvailabilityOverride).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        rules: [
          ...ownerAAvailability.rules,
          { dayOfWeek: 2, startMinute: 9 * 60, endMinute: 12 * 60 },
        ],
        overrides: [
          {
            id: 'ov-1',
            onDate: '2026-11-02',
            available: false,
            startMinute: null,
            endMinute: null,
          },
        ],
      },
    } as Awaited<ReturnType<typeof upsertAdminAvailabilityOverride>>);
    vi.mocked(replaceAdminAvailability).mockResolvedValue({
      ok: true,
      status: 200,
      data: ownerAAvailability,
    });
    render(<SchedulingAdminPanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Availability' }));
    fireEvent.change(screen.getByPlaceholderText('UUID'), { target: { value: 'owner-a' } });
    fireEvent.click(screen.getByRole('button', { name: 'Load schedule' }));
    await screen.findByLabelText('Monday start');

    fireEvent.change(screen.getByLabelText('Override date'), { target: { value: '2026-11-02' } });
    fireEvent.change(screen.getByLabelText(/Operator reason/), {
      target: { value: 'Host out that day' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save override' }));
    await waitFor(() => expect(upsertAdminAvailabilityOverride).toHaveBeenCalled());

    fireEvent.change(screen.getByLabelText('Monday end'), { target: { value: '18:00' } });
    fireEvent.change(screen.getByLabelText(/Operator reason/), {
      target: { value: 'Longer Mondays' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save weekly schedule' }));
    await waitFor(() => expect(replaceAdminAvailability).toHaveBeenCalled());
    expect(vi.mocked(replaceAdminAvailability).mock.calls[0]![3]).toEqual(ownerAAvailability.rules);
  });

  it('keeps every block of a split day when saving another day', async () => {
    // The owner's own editor saves split days; the console used to keep only
    // the first rule per day, so this save silently deleted Monday afternoon.
    vi.mocked(getAdminAvailability).mockResolvedValue({
      rules: [
        { dayOfWeek: 1, startMinute: 13 * 60, endMinute: 17 * 60 },
        { dayOfWeek: 1, startMinute: 9 * 60, endMinute: 12 * 60 },
      ],
      overrides: [],
    });
    vi.mocked(replaceAdminAvailability).mockResolvedValue({
      ok: true,
      status: 200,
      data: ownerAAvailability,
    });
    render(<SchedulingAdminPanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Availability' }));
    fireEvent.change(screen.getByPlaceholderText('UUID'), { target: { value: 'owner-a' } });
    fireEvent.click(screen.getByRole('button', { name: 'Load schedule' }));
    expect(((await screen.findByLabelText('Monday start')) as HTMLInputElement).value).toBe(
      '09:00',
    );
    expect((screen.getByLabelText('Monday start 2') as HTMLInputElement).value).toBe('13:00');

    fireEvent.click(screen.getByRole('checkbox', { name: 'Tuesday' }));
    fireEvent.change(screen.getByLabelText(/Operator reason/), {
      target: { value: 'Open Tuesdays' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save weekly schedule' }));

    await waitFor(() =>
      expect(replaceAdminAvailability).toHaveBeenCalledWith(
        'owner-a',
        [
          { dayOfWeek: 1, startMinute: 9 * 60, endMinute: 12 * 60 },
          { dayOfWeek: 1, startMinute: 13 * 60, endMinute: 17 * 60 },
          { dayOfWeek: 2, startMinute: 9 * 60, endMinute: 17 * 60 },
        ],
        'Open Tuesdays',
        // The rules as loaded, so the server can refuse a save over changes.
        [
          { dayOfWeek: 1, startMinute: 13 * 60, endMinute: 17 * 60 },
          { dayOfWeek: 1, startMinute: 9 * 60, endMinute: 12 * 60 },
        ],
      ),
    );
  });

  it('shows a midnight end and saves it back unchanged', async () => {
    // 1440 read back as "24:00", which a time input cannot hold, so the field
    // rendered blank.
    vi.mocked(getAdminAvailability).mockResolvedValue({
      rules: [{ dayOfWeek: 5, startMinute: 18 * 60, endMinute: 1440 }],
      overrides: [],
    });
    vi.mocked(replaceAdminAvailability).mockResolvedValue({
      ok: true,
      status: 200,
      data: ownerAAvailability,
    });
    render(<SchedulingAdminPanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Availability' }));
    fireEvent.change(screen.getByPlaceholderText('UUID'), { target: { value: 'owner-a' } });
    fireEvent.click(screen.getByRole('button', { name: 'Load schedule' }));
    expect(((await screen.findByLabelText('Friday end')) as HTMLInputElement).value).toBe('23:59');

    fireEvent.change(screen.getByLabelText('Friday start'), { target: { value: '17:00' } });
    fireEvent.change(screen.getByLabelText(/Operator reason/), {
      target: { value: 'Earlier Friday start' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save weekly schedule' }));

    await waitFor(() =>
      expect(replaceAdminAvailability).toHaveBeenCalledWith(
        'owner-a',
        [{ dayOfWeek: 5, startMinute: 17 * 60, endMinute: 1440 }],
        'Earlier Friday start',
        expect.anything(),
      ),
    );
  });

  it('refuses overlapping blocks on one day before writing', async () => {
    vi.mocked(getAdminAvailability).mockResolvedValue(ownerAAvailability);
    render(<SchedulingAdminPanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Availability' }));
    fireEvent.change(screen.getByPlaceholderText('UUID'), { target: { value: 'owner-a' } });
    fireEvent.click(screen.getByRole('button', { name: 'Load schedule' }));
    await screen.findByLabelText('Monday start');
    fireEvent.click(screen.getByRole('button', { name: 'Add Monday hours' }));
    fireEvent.change(screen.getByLabelText('Monday start 2'), { target: { value: '16:00' } });
    fireEvent.change(screen.getByLabelText(/Operator reason/), {
      target: { value: 'Late block' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save weekly schedule' }));

    expect(toast).toHaveBeenCalledWith('Monday has overlapping hours.', 'bad');
    expect(replaceAdminAvailability).not.toHaveBeenCalled();
  });

  it('patches only the event type fields that changed', async () => {
    // A full-form PATCH is never "de-escalation only", so during an Interview
    // freeze the server refused even an archive-the-link save.
    vi.mocked(listAdminEventTypes).mockResolvedValue({ rows: [eventType], total: 1 });
    vi.mocked(updateAdminEventType).mockResolvedValue({
      ok: true,
      status: 200,
      data: { eventType: { ...eventType, status: 'archived', linkEnabled: false } },
    });
    render(<SchedulingAdminPanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Event types' }));
    await screen.findByRole('button', { name: /System design interview/ });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Public booking link enabled' }));
    fireEvent.change(screen.getAllByLabelText('Status')[1]!, { target: { value: 'archived' } });
    fireEvent.change(screen.getByLabelText(/Operator reason/), {
      target: { value: 'Freeze this link' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save event type' }));

    await waitFor(() =>
      expect(updateAdminEventType).toHaveBeenCalledWith('event-1', {
        reason: 'Freeze this link',
        linkEnabled: false,
        status: 'archived',
      }),
    );
  });

  it('refuses an unknown timezone the server would silently store as UTC', async () => {
    vi.mocked(listAdminEventTypes).mockResolvedValue({ rows: [eventType], total: 1 });
    render(<SchedulingAdminPanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Event types' }));
    await screen.findByRole('button', { name: /System design interview/ });
    fireEvent.change(screen.getByLabelText(/Timezone/), { target: { value: 'America/Chicgo' } });
    fireEvent.change(screen.getByLabelText(/Operator reason/), {
      target: { value: 'Move the link' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save event type' }));

    expect(toast).toHaveBeenCalledWith(
      '“America/Chicgo” is not a known timezone — use an IANA name like America/Chicago.',
      'bad',
    );
    expect(updateAdminEventType).not.toHaveBeenCalled();
  });

  it('offers no editor to save into when no event type is selected', async () => {
    // With an empty result the stale form stayed editable, and Save sent
    // PATCH /event-types/null.
    render(<SchedulingAdminPanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Event types' }));
    await screen.findByText('No event types match these filters.');
    expect(screen.queryByRole('button', { name: 'Save event type' })).toBeNull();
    expect(screen.getByText('Select an event type, or create a new one.')).toBeTruthy();
  });

  it('pages through more event types than one request returns', async () => {
    vi.mocked(listAdminEventTypes).mockImplementation(async (params) => ({
      rows: [{ ...eventType, id: `event-${params.start}`, title: `Event from ${params.start}` }],
      total: 120,
    }));
    render(<SchedulingAdminPanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Event types' }));
    await screen.findByRole('button', { name: /Event from 0/ });
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByRole('button', { name: /Event from 50/ })).toBeTruthy();
  });

  it('opens the interview session a booking created', async () => {
    const onOpenSession = vi.fn();
    vi.mocked(listAdminBookings).mockResolvedValue({
      rows: [{ ...booking, interviewSessionId: 'session-9' }],
      total: 1,
    });
    render(<SchedulingAdminPanel onOpenSession={onOpenSession} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Open interview session' }));
    expect(onOpenSession).toHaveBeenCalledWith('session-9');
  });

  it('does not reschedule a booking onto the slot it already holds', async () => {
    await renderBookingEditor();
    const reschedule = (await screen.findByRole('button', {
      name: 'Reschedule',
    })) as HTMLButtonElement;
    await waitFor(() => expect(reschedule.disabled).toBe(false));
    fireEvent.change(screen.getByPlaceholderText('Why is this change needed?'), {
      target: { value: 'Invitee asked to move' },
    });
    fireEvent.click(reschedule);
    expect(toast).toHaveBeenCalledWith('Choose a new start time before rescheduling.', 'bad');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps the previous availability draft when loading another owner fails', async () => {
    vi.mocked(getAdminAvailability)
      .mockResolvedValueOnce(ownerAAvailability)
      .mockRejectedValueOnce(new Error('availability offline'));
    render(<SchedulingAdminPanel />);
    fireEvent.click(screen.getByRole('tab', { name: 'Availability' }));
    const ownerInput = screen.getByPlaceholderText('UUID');
    fireEvent.change(ownerInput, { target: { value: 'owner-a' } });
    fireEvent.click(screen.getByRole('button', { name: 'Load schedule' }));
    const reason = await screen.findByLabelText(/Operator reason/);
    fireEvent.change(reason, { target: { value: 'Keep this draft safe' } });
    fireEvent.change(ownerInput, { target: { value: 'owner-b' } });
    fireEvent.click(screen.getByRole('button', { name: 'Load schedule' }));
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Discard and load',
      }),
    );

    await waitFor(() => expect(toast).toHaveBeenCalledWith('availability offline', 'bad'));
    expect((screen.getByLabelText('Monday start') as HTMLInputElement).value).toBe('09:00');
    fireEvent.change(ownerInput, { target: { value: 'owner-a' } });
    expect((screen.getByLabelText(/Operator reason/) as HTMLTextAreaElement).value).toBe(
      'Keep this draft safe',
    );
  });

  it('exports the bookings matching the applied status filter as CSV', async () => {
    vi.mocked(recordConsoleExport).mockResolvedValue(undefined);
    render(<SchedulingAdminPanel />);
    await screen.findByRole('table', { name: 'Bookings' });
    vi.mocked(listAdminBookings).mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    await waitFor(() => expect(vi.mocked(downloadCsv)).toHaveBeenCalled());
    expect(vi.mocked(listAdminBookings)).toHaveBeenCalledWith({
      start: 0,
      end: 100,
      status: 'confirmed',
    });
    const [name, , rows] = vi.mocked(downloadCsv).mock.calls[0]!;
    expect(name).toBe('interview-bookings');
    expect(rows).toHaveLength(1);
    expect(toast).toHaveBeenCalledWith('Exported 1 booking', 'good');
    expect(vi.mocked(recordConsoleExport)).toHaveBeenCalledWith('interview_bookings', 1, {
      q: '',
      status: 'confirmed',
    });
    expect(vi.mocked(recordConsoleExport).mock.invocationCallOrder[0]!).toBeLessThan(
      vi.mocked(downloadCsv).mock.invocationCallOrder[0]!,
    );
  });

  it('builds no bookings file when the export cannot be recorded', async () => {
    vi.mocked(recordConsoleExport).mockRejectedValue(new Error('audit failed'));
    render(<SchedulingAdminPanel />);
    await screen.findByRole('table', { name: 'Bookings' });
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith('audit failed', 'bad'));
    expect(vi.mocked(downloadCsv)).not.toHaveBeenCalled();
  });
});
