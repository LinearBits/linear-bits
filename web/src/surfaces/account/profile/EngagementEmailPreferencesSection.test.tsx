/** @vitest-environment happy-dom */
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({
  isAnonymous: false,
  loading: false,
  identityEpoch: 1,
  profile: { id: 'learner-1' } as { id: string } | null,
}));
const platformFetchStatus = vi.hoisted(() => vi.fn());

vi.mock('@/platform/session/authContext', () => ({ useAuth: () => auth }));
vi.mock('@linearbits/shared/api/client', () => ({
  platformFetchStatus: (...args: unknown[]) => platformFetchStatus(...args),
}));

import { EngagementEmailPreferencesSection } from './EngagementEmailPreferencesSection';

const BROWSER_ZONE = 'America/Chicago';

function preferences(timezone: string) {
  return { productUpdates: false, progressSummary: false, timezone, progressAvailable: true };
}

function puts() {
  return platformFetchStatus.mock.calls.filter(
    ([, init]) => (init as RequestInit | undefined)?.method === 'PUT',
  );
}

describe('EngagementEmailPreferencesSection time zone', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
      timeZone: BROWSER_ZONE,
    } as Intl.ResolvedDateTimeFormatOptions);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('saves the browser zone when the account has none on file', async () => {
    platformFetchStatus.mockImplementation((_path: string, init?: RequestInit) =>
      Promise.resolve({
        ok: true,
        status: 200,
        data: init?.method === 'PUT' ? preferences(BROWSER_ZONE) : preferences(''),
      }),
    );
    render(<EngagementEmailPreferencesSection />);

    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(JSON.parse(String((puts()[0]![1] as RequestInit).body))).toEqual({
      productUpdates: false,
      progressSummary: false,
      timezone: BROWSER_ZONE,
    });
    expect(await screen.findByDisplayValue(BROWSER_ZONE)).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Save email preferences' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it('keeps a saved zone and writes nothing on load', async () => {
    platformFetchStatus.mockResolvedValue({
      ok: true,
      status: 200,
      data: preferences('Asia/Tokyo'),
    });
    render(<EngagementEmailPreferencesSection />);

    const input = await screen.findByDisplayValue('Asia/Tokyo');
    expect(puts()).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: `Use device time zone (${BROWSER_ZONE})` }));
    expect(screen.getByDisplayValue(BROWSER_ZONE)).toBe(input);
    expect(document.activeElement).toBe(input);
    expect(puts()).toHaveLength(0);
  });

  it('offers Cancel only while something changed, and puts the saved values back', async () => {
    platformFetchStatus.mockResolvedValue({
      ok: true,
      status: 200,
      data: preferences('Asia/Tokyo'),
    });
    render(<EngagementEmailPreferencesSection />);
    const zone = (await screen.findByDisplayValue('Asia/Tokyo')) as HTMLInputElement;
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();

    fireEvent.change(zone, { target: { value: 'Africa/Cairo' } });
    screen.getByRole('button', { name: 'Cancel' }).focus();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(document.activeElement).toBe(screen.getByRole('checkbox', { name: /Product updates/ }));
    expect(zone.value).toBe('Asia/Tokyo');
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
    expect(puts()).toHaveLength(0);
  });

  it('never writes in read-only mode', async () => {
    platformFetchStatus.mockResolvedValue({ ok: true, status: 200, data: preferences('') });
    render(<EngagementEmailPreferencesSection readOnly />);

    expect(await screen.findByDisplayValue(BROWSER_ZONE)).toBeTruthy();
    expect(puts()).toHaveLength(0);
  });

  it('keeps an unsaved choice when the session refreshes, and shows a saved one on return', async () => {
    let stored = preferences(BROWSER_ZONE);
    platformFetchStatus.mockImplementation(async (_path: string, init?: RequestInit) => {
      if (init?.method === 'PUT') stored = { ...stored, ...JSON.parse(String(init.body)) };
      return { ok: true, status: 200, data: stored };
    });
    const updates = () =>
      screen.getByRole('checkbox', { name: /Product updates/ }) as HTMLInputElement;
    const view = render(<EngagementEmailPreferencesSection />);
    await screen.findByDisplayValue(BROWSER_ZONE);
    fireEvent.click(updates());
    await act(async () => {
      currentAppRuntime().refreshAccountState();
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    expect(updates().checked).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Save email preferences' }));
    await screen.findByText('Email preferences saved.');
    view.unmount();
    await new Promise((resolve) => setTimeout(resolve, 5));
    render(<EngagementEmailPreferencesSection />);
    expect(screen.queryByRole('checkbox', { name: /Product updates/ })).toBeNull();
    await screen.findByDisplayValue(BROWSER_ZONE);
    expect(updates().checked).toBe(true);
  });
});
