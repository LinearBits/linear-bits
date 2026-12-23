// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PLATFORM_CONTEXT, PlatformHostProvider, type PlatformHost } from '@linearbits/sdk';
import AdminPanel from './AdminPanel';
import HomePage from './HomePage';
import Panel from './Panel';
import SettingsTab from './SettingsTab';
import StudioDrawer from './StudioDrawer';

type Solved = (payload: { problemId: string }) => void;

function fakeHost({
  local = {},
  cloud = false,
  readCloud = async () => null,
  writeOk = true,
}: {
  local?: Record<string, unknown>;
  cloud?: boolean;
  readCloud?: () => Promise<unknown>;
  writeOk?: boolean;
}) {
  const values = new Map(Object.entries(local));
  const solvedHandlers = new Set<Solved>();
  const writeCloud = vi.fn(async () => writeOk);
  const notify = vi.fn();
  const host = {
    moduleId: 'starter',
    viewer: { signedIn: true, displayName: 'Ada' },
    context: DEFAULT_PLATFORM_CONTEXT,
    navigate: vi.fn(),
    notify,
    on: (_event: string, handler: Solved) => {
      solvedHandlers.add(handler);
      return () => solvedHandlers.delete(handler);
    },
    state: {
      available: cloud,
      getLocal: <T,>(key: string, fallback: T): T =>
        values.has(key) ? (values.get(key) as T) : fallback,
      setLocal: (key: string, value: unknown) => values.set(key, value),
      readCloud,
      writeCloud,
      hydrate: <T,>(_key: string, applyRemote: (remote: T, accountId: string) => void) => {
        let stopped = false;
        void readCloud()
          .then((saved) => {
            if (!stopped && saved !== null && saved !== undefined) {
              applyRemote(saved as T, 'ada');
            }
          })
          .catch(() => undefined);
        return () => {
          stopped = true;
        };
      },
    },
  } as unknown as PlatformHost;
  const solve = (problemId: string) => solvedHandlers.forEach((handler) => handler({ problemId }));
  return { host, values, writeCloud, notify, solve };
}

function renderSettings(host: PlatformHost) {
  return render(
    <PlatformHostProvider value={host}>
      <SettingsTab />
    </PlatformHostProvider>,
  );
}

afterEach(cleanup);

describe('starter pages', () => {
  it('outlines the home page with an h1 and an h2 and grouped figures', () => {
    const { host } = fakeHost({ local: { solved: 1234, lastSolved: 'two-sum' } });
    render(
      <PlatformHostProvider value={host}>
        <HomePage />
      </PlatformHostProvider>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Starter' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Activity summary' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Starter' })).toBeTruthy();
    expect(screen.getByText(new Intl.NumberFormat().format(1234))).toBeTruthy();
    expect(screen.getByText('Welcome back, Ada.')).toBeTruthy();
  });

  it('keeps the setting a labelled checkbox that saves locally and to the account', async () => {
    const { host, values, writeCloud } = fakeHost({ cloud: true });
    await act(async () => {
      render(
        <PlatformHostProvider value={host}>
          <SettingsTab />
        </PlatformHostProvider>,
      );
    });
    const toggle = screen.getByRole('checkbox', { name: 'Enable Starter' }) as HTMLInputElement;
    expect(toggle.checked).toBe(true);
    await act(async () => {
      fireEvent.click(toggle);
    });
    expect(toggle.checked).toBe(false);
    expect(values.get('enabled')).toBe(false);
    expect(writeCloud).toHaveBeenCalledWith('enabled', false);
  });

  it('shows the account copy of the setting once it arrives', async () => {
    const { host } = fakeHost({ cloud: true, readCloud: async () => false });
    await act(async () => {
      renderSettings(host);
    });
    const toggle = screen.getByRole('checkbox', { name: 'Enable Starter' }) as HTMLInputElement;
    expect(toggle.checked).toBe(false);
  });

  it('keeps a choice made before the account copy arrives', async () => {
    let arrive: (value: unknown) => void = () => undefined;
    const { host, values } = fakeHost({
      cloud: true,
      readCloud: () =>
        new Promise((resolve) => {
          arrive = resolve;
        }),
    });
    renderSettings(host);
    const toggle = screen.getByRole('checkbox', { name: 'Enable Starter' }) as HTMLInputElement;
    await act(async () => {
      fireEvent.click(toggle);
    });
    await act(async () => {
      arrive(true);
    });
    expect(toggle.checked).toBe(false);
    expect(values.get('enabled')).toBe(false);
  });

  it('reports an account save the server refused', async () => {
    const { host, notify } = fakeHost({ cloud: true, writeOk: false });
    await act(async () => {
      renderSettings(host);
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('checkbox', { name: 'Enable Starter' }));
    });
    expect(notify).toHaveBeenCalledWith('Could not save this setting to your account.', 'error');
  });

  it('announces the last solved problem in the panel', () => {
    const { host, solve } = fakeHost({});
    render(
      <PlatformHostProvider value={host}>
        <Panel />
      </PlatformHostProvider>,
    );
    const status = screen.getByRole('status');
    expect(status.textContent).toBe('Solve a problem to see it here.');
    act(() => solve('valid-anagram'));
    expect(status.textContent).toBe('Last solved: valid-anagram');
  });

  it('keeps the studio drawer on the latest solved problem', () => {
    const { host, solve } = fakeHost({ local: { lastSolved: 'two-sum' } });
    render(
      <PlatformHostProvider value={host}>
        <StudioDrawer />
      </PlatformHostProvider>,
    );
    expect(screen.getByText('Starter Studio Context')).toBeTruthy();
    expect(screen.getByText('Active item: none')).toBeTruthy();
    expect(screen.getByText('Last solved: two-sum')).toBeTruthy();
    act(() => solve('valid-anagram'));
    expect(screen.getByText('Last solved: valid-anagram')).toBeTruthy();
  });

  it('names the module on the admin view', () => {
    const { host } = fakeHost({});
    render(
      <PlatformHostProvider value={host}>
        <AdminPanel />
      </PlatformHostProvider>,
    );
    expect(screen.getByText('Starter Operator View')).toBeTruthy();
    expect(screen.getByText('starter')).toBeTruthy();
  });
});
