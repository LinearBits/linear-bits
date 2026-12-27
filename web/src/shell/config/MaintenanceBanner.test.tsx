/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { act, cleanup, fireEvent, render as rtlRender, screen } from '@testing-library/react';
import { MaintenanceBanner } from './MaintenanceBanner';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { TOAST_STACK_OFFSET_VAR } from '@/shell/ToastProvider';
import {
  installStorageWriteMonitor,
  resetStorageWriteFailuresForTests,
  writeStorageText,
} from '@/store/persistence/storage';
import {
  installSyncStatus,
  registerSync,
  resetSyncStatus,
  setSyncStatus,
} from '@/store/persistence/sync';
import { authDialogRequest, closeAuthDialog } from '@/platform/session/authDialogStore';
import {
  getBackendStatus,
  probeBackend,
  reportBackendFailure,
  resetBackendStatus,
} from '@/lib/network/backendStatus';

const maintenanceMode = vi.hoisted(() => ({ enabled: false, message: 'Down for maintenance.' }));

vi.mock('@/platform/config/useSiteConfigFeatures', () => ({
  useMaintenanceMode: () => maintenanceMode,
}));
vi.mock('./AnnouncementBanner', () => ({ AnnouncementBanner: () => null }));

function quotaStorage() {
  const throwQuota = () => {
    throw new DOMException('quota exceeded', 'QuotaExceededError');
  };
  return {
    length: 0,
    key: () => null,
    getItem: () => null,
    setItem: throwQuota,
    removeItem: throwQuota,
    clear: () => {},
  } as Storage;
}

describe('MaintenanceBanner', () => {
  let runtime: AppRuntime;
  const render = (ui: React.ReactElement) =>
    rtlRender(<RuntimeProvider runtime={runtime}>{ui}</RuntimeProvider>);

  beforeEach(() => {
    runtime = createTestRuntime();
    maintenanceMode.enabled = false;
    resetStorageWriteFailuresForTests(runtime);
    installStorageWriteMonitor(runtime);
    resetSyncStatus(undefined, runtime);
    installSyncStatus(runtime);
    resetBackendStatus(runtime);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    resetStorageWriteFailuresForTests(runtime, true);
    resetSyncStatus(undefined, runtime, true);
    resetBackendStatus(runtime, true);
    vi.unstubAllGlobals();
  });

  /** Drives the status store to a confirmed outage without waiting on backoff. */
  async function goDown() {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );
    await act(async () => {
      reportBackendFailure('/api/learning/progress', 0, runtime);
      await vi.waitFor(() => expect(getBackendStatus(runtime).health).toBe('down'));
    });
  }

  it('renders nothing when maintenance is off and storage is healthy', () => {
    render(<MaintenanceBanner />);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('shows the maintenance message when enabled', () => {
    maintenanceMode.enabled = true;
    const { container } = render(<MaintenanceBanner belowHeader />);
    expect(screen.getByText('Down for maintenance.')).toBeTruthy();
    const rail = container.querySelector('[data-status-rail]');
    expect(rail?.className).toContain('shrink-0');
    expect(rail?.className).not.toContain('fixed');
    expect(rail?.getAttribute('data-below-header')).toBe('true');
  });

  it('shows a storage warning when a write failed before mount', () => {
    vi.stubGlobal('localStorage', quotaStorage());
    writeStorageText('linear-pad:progress', 'v');
    render(<MaintenanceBanner />);
    expect(
      screen.getByText(/storage is full — your latest progress is not being saved/i),
    ).toBeTruthy();
  });

  it('surfaces a storage failure that happens after mount', () => {
    render(<MaintenanceBanner />);
    expect(screen.queryByText(/not being saved/i)).toBeNull();
    vi.stubGlobal('localStorage', quotaStorage());
    act(() => {
      writeStorageText('linear-pad:srs', 'v');
    });
    expect(screen.getByText(/not being saved/i)).toBeTruthy();
  });

  it('hides the storage warning after a subsequent successful write', () => {
    vi.stubGlobal('localStorage', quotaStorage());
    writeStorageText('linear-pad:progress', 'v');
    render(<MaintenanceBanner />);
    expect(screen.getByText(/not being saved/i)).toBeTruthy();
    vi.stubGlobal('localStorage', { ...quotaStorage(), setItem: () => {} } as Storage);
    act(() => {
      writeStorageText('linear-pad:progress', 'v2');
    });
    expect(screen.queryByText(/not being saved/i)).toBeNull();
  });

  it('is dismissible', () => {
    vi.stubGlobal('localStorage', quotaStorage());
    writeStorageText('linear-pad:progress', 'v');
    render(<MaintenanceBanner />);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss storage warning' }));
    expect(screen.queryByText(/not being saved/i)).toBeNull();
  });

  it('stays dismissed while the same storage failure keeps repeating', () => {
    vi.stubGlobal('localStorage', quotaStorage());
    writeStorageText('linear-pad:progress', 'v1');
    render(<MaintenanceBanner />);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss storage warning' }));

    act(() => {
      writeStorageText('linear-pad:progress', 'v2');
    });

    expect(screen.queryByText(/not being saved/i)).toBeNull();
  });

  it('shows a new storage failure after an earlier warning was dismissed', () => {
    vi.stubGlobal('localStorage', quotaStorage());
    writeStorageText('linear-pad:progress', 'v1');
    render(<MaintenanceBanner />);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss storage warning' }));

    vi.stubGlobal('localStorage', { ...quotaStorage(), setItem: () => {} } as Storage);
    act(() => {
      writeStorageText('linear-pad:progress', 'v2');
    });
    vi.stubGlobal('localStorage', quotaStorage());
    act(() => {
      writeStorageText('linear-pad:progress', 'v3');
    });

    expect(screen.getByText(/not being saved/i)).toBeTruthy();
  });

  it('stays quiet while sync is idle, healthy, or merely pending', () => {
    render(<MaintenanceBanner />);
    for (const health of ['synced', 'pending'] as const) {
      act(() => {
        setSyncStatus({ health, status: 200, code: '' }, 'progress');
      });
      expect(screen.queryByText(/saved to your account|saved on this device only/i)).toBeNull();
    }
  });

  it('warns and offers a retry when a push failed for good', () => {
    const flush = vi.fn();
    registerSync({
      hydrate: async () => true,
      hydrateReplace: async () => true,
      reset: () => {},
      flush,
    });
    render(<MaintenanceBanner />);

    act(() => {
      setSyncStatus({ health: 'error', status: 400, code: 'bad_request' }, 'progress');
    });
    expect(screen.getByText(/could not be saved to your account/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Retry sync' }));
    expect(flush).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Retry again' })).toBeTruthy();

    act(() => {
      setSyncStatus({ health: 'synced', status: 200, code: '' }, 'progress');
    });
    expect(screen.queryByText(/could not be saved to your account/i)).toBeNull();

    // A later, untried failure must not inherit the previous one's label.
    act(() => {
      setSyncStatus({ health: 'error', status: 500, code: 'server_error' }, 'progress');
    });
    expect(screen.getByRole('button', { name: 'Retry sync' })).toBeTruthy();
  });

  it('names the expired session as the reason when the server rejected us', () => {
    render(<MaintenanceBanner />);
    act(() => {
      setSyncStatus({ health: 'signed-out', status: 401, code: 'unauthorized' }, 'notes');
    });

    expect(
      screen.getByText(/session ended — recent work is saved on this device only/i),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(authDialogRequest()?.source).toBe('sync-signed-out');
    act(() => closeAuthDialog({ signedIn: false }));
  });

  it('blocks unload only for work that will never be retried', () => {
    render(<MaintenanceBanner />);

    act(() => {
      setSyncStatus({ health: 'pending', status: 0, code: '' }, 'progress');
    });
    const duringDebounce = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(duringDebounce);
    expect(duringDebounce.defaultPrevented).toBe(false);

    act(() => {
      setSyncStatus({ health: 'error', status: 400, code: 'bad_request' }, 'progress');
    });
    const afterFailure = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(afterFailure);
    expect(afterFailure.defaultPrevented).toBe(true);
  });

  it('announces a backend outage and offers a re-check', async () => {
    render(<MaintenanceBanner />);
    expect(screen.queryByText(/went wrong on our side/i)).toBeNull();

    await goDown();
    expect(screen.getByText(/went wrong on our side/i)).toBeTruthy();
    expect(screen.queryByText(/healthz|\/api\//i)).toBeNull();

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{"ok":true}', { status: 200 })),
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /try again/i }));
      await vi.waitFor(() => expect(getBackendStatus(runtime).health).toBe('ok'));
    });
    expect(screen.queryByText(/went wrong on our side/i)).toBeNull();
  });

  it('leaves an outage at the shop till to the till itself', async () => {
    window.history.replaceState(null, '', '/erp/pos/terminal');
    onTestFinished(() => window.history.replaceState(null, '', '/'));
    render(<MaintenanceBanner />);
    await goDown();
    expect(screen.queryByText(/went wrong on our side/i)).toBeNull();
  });

  it('lifts the app toast stack above the outage card while the card is up', async () => {
    const offset = () =>
      document.documentElement.style.getPropertyValue(TOAST_STACK_OFFSET_VAR).trim();
    render(<MaintenanceBanner />);
    expect(offset()).toBe('');

    await goDown();
    expect(offset()).toMatch(/^\d+px$/);

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss connection notice' }));
    expect(offset()).toBe('');
  });

  it('clears the outage card by its resting place, not where its entrance slide is', async () => {
    // The card is 140px tall at bottom-4 and enters 12px low (translateY); its
    // fixed frame is never transformed. A read of the card mid-slide parked the
    // stack 12px too low — into the card — and nothing re-measured it after.
    const rect = (top: number) =>
      ({ top, bottom: top + 140, left: 0, right: 384, width: 384, height: 140 }) as DOMRect;
    const spy = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement) {
        const rest = window.innerHeight - 16 - 140;
        if (this.hasAttribute('data-backend-health')) return rect(rest + 12);
        if (this.querySelector(':scope > [data-backend-health]')) return rect(rest);
        return rect(0);
      });
    onTestFinished(() => spy.mockRestore());
    render(<MaintenanceBanner />);

    await goDown();
    expect(document.documentElement.style.getPropertyValue(TOAST_STACK_OFFSET_VAR)).toBe('164px');
  });

  it('says the backend is back once a dismissed outage clears', async () => {
    render(<MaintenanceBanner />);
    await goDown();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss connection notice' }));
    expect(screen.queryByText(/went wrong on our side/i)).toBeNull();

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{"ok":true}', { status: 200 })),
    );
    await act(async () => {
      void probeBackend(runtime);
      await vi.waitFor(() => expect(getBackendStatus(runtime).health).toBe('ok'));
    });
    expect(screen.getByText(/we're back/i)).toBeTruthy();
  });

  it('blames the connection when the browser itself is offline', async () => {
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
    render(<MaintenanceBanner />);
    await act(async () => {
      reportBackendFailure('/api/learning/progress', 0, runtime);
    });

    expect(screen.getByText(/you're offline/i)).toBeTruthy();
    expect(screen.queryByText(/went wrong on our side/i)).toBeNull();
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
  });

  it('does not stack a sync-failure bar on top of the outage bar', async () => {
    render(<MaintenanceBanner />);
    await goDown();
    act(() => {
      setSyncStatus({ health: 'error', status: 0, code: 'network_error' }, 'progress');
    });

    expect(screen.queryByText(/could not be saved to your account/i)).toBeNull();
    // An expired session outlives the outage, so that one still has to be said.
    act(() => {
      setSyncStatus({ health: 'signed-out', status: 401, code: 'unauthorized' }, 'progress');
    });
    expect(screen.getByText(/session ended/i)).toBeTruthy();
  });

  it('leaves the outage bar to the announced maintenance message', async () => {
    maintenanceMode.enabled = true;
    render(<MaintenanceBanner />);
    await goDown();

    expect(screen.getByText('Down for maintenance.')).toBeTruthy();
    expect(screen.queryByText(/went wrong on our side/i)).toBeNull();
  });

  it('uses the unavailable wording for non-quota failures', () => {
    vi.stubGlobal('localStorage', {
      ...quotaStorage(),
      setItem: () => {
        throw new Error('boom');
      },
    } as Storage);
    writeStorageText('linear-pad:notes:item', 'v');
    render(<MaintenanceBanner />);
    expect(
      screen.getByText(/storage is unavailable — your latest progress is not being saved/i),
    ).toBeTruthy();
  });
});
