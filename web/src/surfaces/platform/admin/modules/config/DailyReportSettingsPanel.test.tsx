/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@admin/shell/ToastProvider';
import {
  fetchDailyPlatformReport,
  sendDailyPlatformReport,
  updateDailyPlatformReport,
  waitForDailyPlatformReportRun,
  type DailyPlatformReportSettings,
} from './dailyReportApi';
import { DailyReportSettingsPanel } from './DailyReportSettingsPanel';

const permission = vi.hoisted(() => ({ owner: true }));

vi.mock('@admin/shell/useAdminPermission', () => ({
  useIsPlatformOwner: () => permission.owner,
}));

vi.mock('./dailyReportApi', async () => {
  const actual = await vi.importActual<typeof import('./dailyReportApi')>('./dailyReportApi');
  return {
    ...actual,
    fetchDailyPlatformReport: vi.fn(),
    sendDailyPlatformReport: vi.fn(),
    updateDailyPlatformReport: vi.fn(),
    waitForDailyPlatformReportRun: vi.fn(),
  };
});

const initialSettings: DailyPlatformReportSettings = {
  enabled: true,
  sendTime: '08:00',
  timezone: 'Africa/Cairo',
  recipients: ['reports@example.com'],
  updatedAt: '2026-09-05T07:30:00Z',
  deliveryConfigured: true,
  automaticDeliveryEnabled: true,
  nextScheduledAt: '2026-09-06T05:00:00Z',
  lastSentAt: null,
  lastAttemptAt: null,
  lastStatus: 'never',
  lastDeliveredCount: 0,
  lastFailedCount: 0,
  lastError: null,
  runId: null,
};

function renderPanel() {
  return render(
    <ToastProvider>
      <DailyReportSettingsPanel />
    </ToastProvider>,
  );
}

describe('DailyReportSettingsPanel', () => {
  beforeEach(() => {
    permission.owner = true;
    vi.mocked(fetchDailyPlatformReport).mockResolvedValue({
      ok: true,
      status: 200,
      data: initialSettings,
    });
    vi.mocked(updateDailyPlatformReport).mockImplementation(async (settings) => ({
      ok: true,
      status: 200,
      data: {
        ...initialSettings,
        enabled: settings.enabled,
        sendTime: settings.sendTime,
        timezone: settings.timezone,
        recipients: settings.recipients,
        updatedAt: '2026-09-05T07:31:00Z',
      },
    }));
    vi.mocked(sendDailyPlatformReport).mockResolvedValue({
      ok: true,
      status: 202,
      data: {
        ...initialSettings,
        lastSentAt: '2026-09-05T08:00:00Z',
        lastAttemptAt: '2026-09-05T08:00:00Z',
        lastStatus: 'sent',
        lastDeliveredCount: 1,
        runId: 42,
      },
    });
    vi.mocked(waitForDailyPlatformReportRun).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        ...initialSettings,
        lastSentAt: '2026-09-05T08:00:00Z',
        lastAttemptAt: '2026-09-05T08:00:00Z',
        lastStatus: 'sent',
        lastDeliveredCount: 1,
        runId: 42,
      },
    });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('loads the enabled Cairo schedule with only the requested default recipient', async () => {
    renderPanel();

    expect(await screen.findByText('reports@example.com')).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Send daily platform report' })).toHaveProperty(
      'checked',
      true,
    );
    expect(screen.getByLabelText('Send time')).toHaveProperty('value', '08:00');
    expect(screen.getByLabelText('Timezone')).toHaveProperty('value', 'Africa/Cairo');
    expect(screen.getByText('Email delivery ready')).toBeTruthy();
    expect(screen.getByText('No delivery attempted')).toBeTruthy();
    expect(screen.getByText(/Next run/)).toBeTruthy();
    expect(
      within(screen.getByRole('list', { name: 'Daily report recipients' })).getAllByRole(
        'listitem',
      ),
    ).toHaveLength(1);
  });

  it('validates a typed timezone through one cached formatter per name', async () => {
    renderPanel();
    const timezone = await screen.findByLabelText('Timezone');
    const Original = Intl.DateTimeFormat;
    // The zone each construction asked for; the local-zone fallback the stamps
    // use while the draft is invalid shows up once as `undefined`.
    const built: (string | undefined)[] = [];
    Intl.DateTimeFormat = class extends Original {
      constructor(...args: ConstructorParameters<typeof Original>) {
        built.push(args[1]?.timeZone);
        super(...args);
      }
    } as typeof Intl.DateTimeFormat;
    try {
      const typed = ['Europe/', 'Europe/L', 'Europe/Lo', 'Europe/Lon', 'Europe/London'];
      for (const value of typed) fireEvent.change(timezone, { target: { value } });
      expect((timezone as HTMLInputElement).value).toBe('Europe/London');
      expect(screen.queryByText('Enter a valid IANA timezone, such as Africa/Cairo.')).toBeNull();
      expect(built.filter((zone) => zone !== undefined).sort()).toEqual([...typed].sort());
      expect(new Set(built).size).toBe(built.length);

      const before = built.length;
      fireEvent.change(timezone, { target: { value: 'Europe/' } });
      expect(screen.getByText('Enter a valid IANA timezone, such as Africa/Cairo.')).toBeTruthy();
      expect(built).toHaveLength(before);
    } finally {
      Intl.DateTimeFormat = Original;
    }
  });

  it('caps the typed-timezone cache instead of keeping every keystroke', async () => {
    renderPanel();
    const timezone = await screen.findByLabelText('Timezone');
    const Original = Intl.DateTimeFormat;
    const built: (string | undefined)[] = [];
    Intl.DateTimeFormat = class extends Original {
      constructor(...args: ConstructorParameters<typeof Original>) {
        built.push(args[1]?.timeZone);
        super(...args);
      }
    } as typeof Intl.DateTimeFormat;
    try {
      const typed = Array.from({ length: 80 }, (_, index) => `Cap/Zone${index}`);
      for (const value of typed) fireEvent.change(timezone, { target: { value } });
      const before = built.filter((zone) => zone === typed[0]).length;
      fireEvent.change(timezone, { target: { value: typed[0] } });
      // The oldest name was evicted, so it is validated again rather than kept forever.
      expect(built.filter((zone) => zone === typed[0]).length).toBe(before + 1);
    } finally {
      Intl.DateTimeFormat = Original;
    }
  });

  // Intl accepts any casing of a zone name; Go's tz lookup is case-sensitive.
  it('saves a zone typed in the wrong case under its canonical spelling', async () => {
    renderPanel();
    fireEvent.change(await screen.findByLabelText('Timezone'), {
      target: { value: ' europe/london ' },
    });
    expect(screen.queryByText('Enter a valid IANA timezone, such as Africa/Cairo.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Save report settings' }));
    await waitFor(() =>
      expect(updateDailyPlatformReport).toHaveBeenCalledWith(
        expect.objectContaining({ timezone: 'Europe/London' }),
      ),
    );
  });

  it('does not load or reveal recipient settings to a delegated admin', async () => {
    permission.owner = false;
    renderPanel();

    expect(screen.getByRole('note', { name: 'Platform owner access required' })).toBeTruthy();
    expect(screen.queryByText('reports@example.com')).toBeNull();
    expect(fetchDailyPlatformReport).not.toHaveBeenCalled();
  });

  it('validates, adds, removes, and saves the full recipient list', async () => {
    renderPanel();
    await screen.findByText('reports@example.com');
    const recipient = screen.getByLabelText('Add recipient');

    fireEvent.change(recipient, { target: { value: 'not-an-email' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByRole('alert').textContent).toContain('valid email');

    fireEvent.change(recipient, { target: { value: 'OPS@LinearBits.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByText('ops@linearbits.com')).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Remove recipient reports@example.com',
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save report settings' }));

    await waitFor(() =>
      expect(updateDailyPlatformReport).toHaveBeenCalledWith({
        enabled: true,
        sendTime: '08:00',
        timezone: 'Africa/Cairo',
        recipients: ['ops@linearbits.com'],
        expectedUpdatedAt: '2026-09-05T07:30:00Z',
      }),
    );
  });

  it('keeps an enabled report nonempty but allows clearing a paused recipient list', async () => {
    renderPanel();
    await screen.findByText('reports@example.com');
    const remove = screen.getByRole('button', {
      name: 'Remove recipient reports@example.com',
    }) as HTMLButtonElement;

    expect(remove.disabled).toBe(true);
    fireEvent.click(screen.getByRole('switch', { name: 'Send daily platform report' }));
    expect(remove.disabled).toBe(false);
    fireEvent.click(remove);
    expect(screen.getByText(/No recipients while paused/)).toBeTruthy();
    fireEvent.click(screen.getByRole('switch', { name: 'Send daily platform report' }));
    expect(screen.getByRole('switch', { name: 'Send daily platform report' })).toHaveProperty(
      'checked',
      false,
    );
    expect(screen.getByText(/Add at least one recipient before enabling/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Save report settings' }));
    await waitFor(() =>
      expect(updateDailyPlatformReport).toHaveBeenCalledWith({
        enabled: false,
        sendTime: '08:00',
        timezone: 'Africa/Cairo',
        recipients: [],
        expectedUpdatedAt: '2026-09-05T07:30:00Z',
      }),
    );
  });

  it('stops additions at the backend limit of 20 recipients', async () => {
    vi.mocked(fetchDailyPlatformReport).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        ...initialSettings,
        recipients: Array.from({ length: 20 }, (_, index) => `owner-${index + 1}@linearbits.com`),
      },
    });
    renderPanel();

    expect(await screen.findByText(/Recipient limit reached/)).toBeTruthy();
    expect(screen.getByLabelText('Add recipient')).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: 'Add' })).toHaveProperty('disabled', true);
    expect(
      within(screen.getByRole('list', { name: 'Daily report recipients' })).getAllByRole(
        'listitem',
      ),
    ).toHaveLength(20);
  });

  it('requires saving and confirmation before reporting a completed delivery', async () => {
    renderPanel();
    await screen.findByText('reports@example.com');
    const enabled = screen.getByRole('switch', { name: 'Send daily platform report' });
    const send = screen.getByRole('button', { name: 'Send now' }) as HTMLButtonElement;

    fireEvent.click(enabled);
    expect(send.disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Save report settings' }));
    await waitFor(() => expect(send.disabled).toBe(false));
    fireEvent.click(send);

    expect(sendDailyPlatformReport).not.toHaveBeenCalled();
    const confirm = screen.getByRole('dialog', { name: 'Send daily platform report now?' });
    expect(within(confirm).getByText(/1 recipient immediately/)).toBeTruthy();
    fireEvent.click(within(confirm).getByRole('button', { name: 'Send to 1 recipient' }));

    expect(await screen.findByText('Delivered')).toBeTruthy();
    expect(screen.getByText('1 delivered · 0 failed')).toBeTruthy();
    expect(sendDailyPlatformReport).toHaveBeenCalledTimes(1);
  });

  it.each([
    [
      'sending',
      'Delivery in progress',
      'Report delivery started. Check the last-run status for completion.',
    ],
    ['partial', 'Partially delivered', 'Report partially delivered: 1 delivered, 1 failed.'],
  ] as const)('never labels a %s manual run as sent', async (lastStatus, label, notice) => {
    vi.mocked(fetchDailyPlatformReport).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        ...initialSettings,
        recipients: ['owner@linearbits.com', 'ops@linearbits.com'],
      },
    });
    vi.mocked(sendDailyPlatformReport).mockResolvedValue({
      ok: true,
      status: 202,
      data: {
        ...initialSettings,
        recipients: ['owner@linearbits.com', 'ops@linearbits.com'],
        lastSentAt: '2026-09-05T08:00:00Z',
        lastAttemptAt: '2026-09-05T08:00:00Z',
        lastStatus,
        lastDeliveredCount: 1,
        lastFailedCount: lastStatus === 'partial' ? 1 : 0,
        lastError: lastStatus === 'partial' ? 'One recipient was rejected by the provider.' : null,
        runId: 42,
      },
    });
    if (lastStatus === 'sending') {
      vi.mocked(waitForDailyPlatformReportRun).mockResolvedValue({
        ok: true,
        status: 200,
        data: {
          ...initialSettings,
          recipients: ['owner@linearbits.com', 'ops@linearbits.com'],
          lastSentAt: '2026-09-05T08:00:00Z',
          lastAttemptAt: '2026-09-05T08:00:00Z',
          lastStatus,
          lastDeliveredCount: 1,
          lastFailedCount: 0,
          runId: 42,
        },
      });
    }
    renderPanel();
    await screen.findByText('owner@linearbits.com');

    fireEvent.click(screen.getByRole('button', { name: 'Send now' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send to 2 recipients' }));

    expect(await screen.findByText(label)).toBeTruthy();
    expect(screen.getByText(notice)).toBeTruthy();
    expect(screen.queryByText('Daily platform report sent.')).toBeNull();
    if (lastStatus === 'partial') {
      expect(screen.getByText('One recipient was rejected by the provider.')).toBeTruthy();
    }
  });

  it('tracks the exact accepted run until its status settles', async () => {
    const queued = {
      ...initialSettings,
      lastAttemptAt: '2026-09-05T08:00:00Z',
      lastStatus: 'sending' as const,
      runId: 84,
    };
    const delivered = {
      ...queued,
      lastSentAt: '2026-09-05T08:00:20Z',
      lastStatus: 'sent' as const,
      lastDeliveredCount: 1,
    };
    vi.mocked(sendDailyPlatformReport).mockResolvedValue({ ok: true, status: 202, data: queued });
    vi.mocked(waitForDailyPlatformReportRun).mockResolvedValue({
      ok: true,
      status: 200,
      data: delivered,
    });
    renderPanel();
    await screen.findByText('reports@example.com');

    fireEvent.click(screen.getByRole('button', { name: 'Send now' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send to 1 recipient' }));

    expect(await screen.findByText('Delivered')).toBeTruthy();
    expect(waitForDailyPlatformReportRun).toHaveBeenCalledWith(
      84,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(screen.getByText('1 delivered · 0 failed')).toBeTruthy();
  });

  it('refreshes terminal delivery detail after a non-2xx partial send response', async () => {
    const partial = {
      ...initialSettings,
      recipients: ['owner@linearbits.com', 'ops@linearbits.com'],
      lastSentAt: '2026-09-05T08:00:00Z',
      lastAttemptAt: '2026-09-05T08:00:00Z',
      lastStatus: 'partial' as const,
      lastDeliveredCount: 1,
      lastFailedCount: 1,
      lastError: 'One recipient was rejected by the provider.',
    };
    vi.mocked(fetchDailyPlatformReport)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { ...initialSettings, recipients: partial.recipients },
      })
      .mockResolvedValueOnce({ ok: true, status: 200, data: partial });
    vi.mocked(sendDailyPlatformReport).mockResolvedValue({
      ok: false,
      status: 502,
      error: 'Request failed (502)',
    });
    renderPanel();
    await screen.findByText('owner@linearbits.com');

    fireEvent.click(screen.getByRole('button', { name: 'Send now' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send to 2 recipients' }));

    expect(await screen.findByText('Partially delivered')).toBeTruthy();
    expect(screen.getByText('1 delivered · 1 failed')).toBeTruthy();
    expect(screen.queryByText('Daily platform report sent.')).toBeNull();
  });

  it('blocks manual send when outbound email is not configured', async () => {
    vi.mocked(fetchDailyPlatformReport).mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...initialSettings, deliveryConfigured: false },
    });
    renderPanel();

    expect(await screen.findByText('Email delivery is not configured')).toBeTruthy();
    const send = screen.getByRole('button', { name: 'Send now' }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    expect(send.title).toBe('Email delivery is not configured');
    expect(screen.getByText('Automatic delivery requires configured email')).toBeTruthy();
    expect(screen.queryByText(/^Next run /)).toBeNull();
  });

  it('does not promise a next run when automatic delivery is disabled', async () => {
    vi.mocked(fetchDailyPlatformReport).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        ...initialSettings,
        automaticDeliveryEnabled: false,
        nextScheduledAt: '2026-09-06T05:00:00Z',
      },
    });
    renderPanel();

    expect(
      await screen.findByText('Automatic delivery is disabled in this environment'),
    ).toBeTruthy();
    expect(screen.queryByText(/^Next run /)).toBeNull();
    expect(screen.getByText(/Schedule saved for 08:00/)).toBeTruthy();
  });

  it('surfaces a stale-update conflict and keeps the local draft until reload', async () => {
    vi.mocked(updateDailyPlatformReport).mockResolvedValue({
      ok: false,
      status: 409,
      error: 'settings changed',
    });
    renderPanel();
    await screen.findByText('reports@example.com');

    fireEvent.click(screen.getByRole('switch', { name: 'Send daily platform report' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save report settings' }));

    expect((await screen.findByRole('alert')).textContent).toContain('settings changed elsewhere');
    expect(screen.getByRole('button', { name: 'Discard draft and reload' })).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Send daily platform report' })).toHaveProperty(
      'checked',
      false,
    );
    expect(updateDailyPlatformReport).toHaveBeenCalledWith(
      expect.objectContaining({ expectedUpdatedAt: '2026-09-05T07:30:00Z' }),
    );

    // Cancel cannot go back to values the server has already replaced.
    vi.mocked(fetchDailyPlatformReport).mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...initialSettings, recipients: ['newer@example.com'] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByText('newer@example.com')).toBeTruthy();
    expect(screen.queryByText('reports@example.com')).toBeNull();
  });

  it('keeps a failed load recoverable without exposing a stale editable default', async () => {
    vi.mocked(fetchDailyPlatformReport)
      .mockResolvedValueOnce({ ok: false, status: 503, error: 'Reports unavailable' })
      .mockResolvedValueOnce({ ok: true, status: 200, data: initialSettings });
    renderPanel();

    expect(await screen.findByText('Reports unavailable')).toBeTruthy();
    expect(screen.queryByRole('form', { name: 'Daily platform report settings' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('reports@example.com')).toBeTruthy();
  });

  it('closes the confirm once the send is accepted and tracks the run behind it', async () => {
    vi.mocked(sendDailyPlatformReport).mockResolvedValue({
      ok: true,
      status: 202,
      data: {
        ...initialSettings,
        lastAttemptAt: '2026-09-05T08:00:00Z',
        lastStatus: 'sending',
        runId: 7,
      },
    });
    let settle: (
      value: Awaited<ReturnType<typeof waitForDailyPlatformReportRun>>,
    ) => void = () => {};
    vi.mocked(waitForDailyPlatformReportRun).mockReturnValue(
      new Promise((resolve) => {
        settle = resolve;
      }),
    );
    renderPanel();
    await screen.findByText('reports@example.com');

    fireEvent.click(screen.getByRole('button', { name: 'Send now' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send to 1 recipient' }));

    // The poll can take a minute and a half; the dialog must not sit busy for it.
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Send daily platform report now?' })).toBeNull(),
    );
    expect((screen.getByRole('button', { name: 'Send now' }) as HTMLButtonElement).disabled).toBe(
      true,
    );

    settle({
      ok: true,
      status: 200,
      data: {
        ...initialSettings,
        lastAttemptAt: '2026-09-05T08:00:00Z',
        lastSentAt: '2026-09-05T08:00:20Z',
        lastStatus: 'sent',
        lastDeliveredCount: 1,
        runId: 7,
      },
    });
    expect(await screen.findByText('Delivered')).toBeTruthy();
    expect(screen.getByText('Report delivered to 1 recipient.')).toBeTruthy();
  });

  it('keeps stored stamps and the delivery summary on the stored schedule while editing', async () => {
    renderPanel();
    const nextRun = (await screen.findByText(/^Next run /)).textContent;
    expect(screen.getByText(/Every day at 08:00 \(Africa\/Cairo\)/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Timezone'), { target: { value: 'UTC' } });
    fireEvent.change(screen.getByLabelText('Send time'), { target: { value: '09:30' } });

    // Unsaved: the next run is still the stored one, in the stored zone.
    expect(screen.getByText(/^Next run /).textContent).toBe(nextRun);
    expect(screen.getByText(/Every day at 08:00 \(Africa\/Cairo\)/)).toBeTruthy();
    expect(screen.queryByText(/09:30 \(UTC\)/)).toBeNull();
  });

  it('never stamps the unsaved defaults with a save time, but still saves against them', async () => {
    // No stored row: the API serves its defaults at Go's zero time.
    const zero = '0001-01-01T00:00:00Z';
    vi.mocked(fetchDailyPlatformReport).mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...initialSettings, updatedAt: zero },
    });
    renderPanel();
    await screen.findByText('reports@example.com');
    expect(screen.queryByText(/^Settings updated/)).toBeNull();

    fireEvent.change(screen.getByLabelText('Send time'), { target: { value: '09:30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save report settings' }));
    await waitFor(() =>
      expect(updateDailyPlatformReport).toHaveBeenCalledWith(
        expect.objectContaining({ sendTime: '09:30', expectedUpdatedAt: zero }),
      ),
    );
    expect(await screen.findByText(/^Settings updated/)).toBeTruthy();
  });
});
