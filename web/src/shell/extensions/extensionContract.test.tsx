// @vitest-environment happy-dom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PlatformHostProvider,
  usePlatformHost,
  validateModule,
  type PlatformHost,
} from '@linearbits/sdk';
import { useState } from 'react';
import starter from '@/modules/workspace/_starter/module';
import { emitPlatformEvent } from '@/lib/extensions/events';
import { createPlatformHost, type ExtensionHostServices } from './createPlatformHost';
import { ExtensionFrame, useExtensionHostServices } from './ExtensionFrame';
import { matchesExtensionShortcut, startExtensionHooks } from './ExtensionHooksHost';
import {
  currentAccountSession,
  publishAccountSession,
  resetAccountSessionForTests,
} from '@/lib/session/accountSession';
import { createModuleStateStore } from '@/lib/persistence/moduleState';

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, String(value)),
  };
}

function services(overrides: Partial<ExtensionHostServices> = {}): ExtensionHostServices {
  const storage = memoryStorage();
  return {
    viewer: { signedIn: true, displayName: 'Ada', staff: false },
    navigate: vi.fn(),
    notify: vi.fn(),
    isFlagEnabled: () => true,
    storage: () => storage,
    ...overrides,
  };
}

const flush = async () => {
  for (let i = 0; i < 4; i += 1) await Promise.resolve();
};

afterEach(() => vi.restoreAllMocks());

describe('reference platform module (src/modules/workspace/_starter)', () => {
  it('passes the @linearbits/sdk contract and registers every contribution kind', () => {
    expect(validateModule(starter)).toEqual({ ok: true, errors: [] });
    expect(starter.pages?.map(({ path }) => path)).toEqual(['']);
    expect(starter.commands).toHaveLength(1);
    expect(starter.searchProviders).toHaveLength(1);
    expect(starter.studioActions).toHaveLength(1);
    expect(starter.shortcuts).toHaveLength(1);
    expect(starter.languages?.[0]?.id).toBe('starter-expr');
    expect(starter.hooks).toHaveLength(1);
    expect(starter.panels).toHaveLength(1);
    expect(starter.settingsTabs).toHaveLength(1);
    expect(starter.adminModules).toHaveLength(1);
  });

  it('runs its problem.solved hook against a namespaced host', async () => {
    const shared = services();
    const stop = startExtensionHooks(
      (starter.hooks ?? []).map((hook) => ({ kind: 'platform' as const, owner: 'starter', hook })),
      () => shared,
    );
    emitPlatformEvent('problem.solved', { problemId: 'two-sum' });
    emitPlatformEvent('problem.solved', { problemId: 'valid-anagram' });
    await flush();
    stop();
    const host = createPlatformHost(shared, 'starter');
    expect(host.state.getLocal('solved', 0)).toBe(2);
    expect(host.state.getLocal('lastSolved', '')).toBe('valid-anagram');
    expect(createPlatformHost(shared, 'other').state.getLocal('solved', null)).toBeNull();
  });

  it('skips flagged hooks when the module feature flag is off', async () => {
    const disabledServices = services({ isFlagEnabled: () => false });
    const stop = startExtensionHooks(
      (starter.hooks ?? []).map((hook) => ({ kind: 'platform' as const, owner: 'starter', hook })),
      () => disabledServices,
    );
    emitPlatformEvent('problem.solved', { problemId: 'two-sum' });
    await flush();
    stop();
    expect(
      createPlatformHost(disabledServices, 'starter').state.getLocal('solved', null),
    ).toBeNull();
  });

  it('syncs its setting through host.state cloud storage for a signed-in member', async () => {
    const puts: unknown[] = [];
    const fetchImpl = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        puts.push(JSON.parse(String(init.body)));
        return new Response(null, { status: 204 });
      }
      return Response.json({ value: false });
    });
    const host = createPlatformHost(services({ fetchImpl }), 'starter');
    const { default: SettingsTab } = await import('@/modules/workspace/_starter/SettingsTab');
    await act(async () => {
      render(
        <PlatformHostProvider value={host}>
          <SettingsTab />
        </PlatformHostProvider>,
      );
    });
    const toggle = screen.getByRole('checkbox', { name: 'Enable Starter' }) as HTMLInputElement;
    await vi.waitFor(() => expect(toggle.checked).toBe(false));
    await act(async () => {
      fireEvent.click(toggle);
    });
    await vi.waitFor(() => expect(puts).toEqual([{ value: true }]));
    expect(host.state.getLocal('enabled', false)).toBe(true);
  });
});

describe('extension shortcut chords', () => {
  it('matches an Alt chord by physical key when macOS Option rewrites the character', () => {
    const optionShiftS = new KeyboardEvent('keydown', {
      key: 'Í',
      code: 'KeyS',
      altKey: true,
      shiftKey: true,
    });
    expect(matchesExtensionShortcut(optionShiftS, 'Alt+Shift+S')).toBe(true);
    expect(matchesExtensionShortcut(optionShiftS, 'Alt+Shift+J')).toBe(false);
    const plainS = new KeyboardEvent('keydown', { key: 'x', code: 'KeyS', shiftKey: true });
    expect(matchesExtensionShortcut(plainS, 'Shift+S')).toBe(false);
  });
});

describe('module host', () => {
  // Real registry: study-journal requires the core `learn` module and has its
  // own switch, so isModuleActive must follow both, unlike isFlagEnabled.
  it('reports a module active only when its switch and every requirement are on', () => {
    const on = new Set<string>();
    const host = createPlatformHost(services({ isFlagEnabled: (key) => on.has(key) }), 'acme');
    on.add('ext_study_journal_enabled');
    expect(host.isFlagEnabled('ext_study_journal_enabled')).toBe(true);
    expect(host.isModuleActive('study-journal')).toBe(false);
    on.add('learn');
    expect(host.isModuleActive('study-journal')).toBe(true);
    expect(host.isModuleActive('learn')).toBe(true);
    expect(host.isModuleActive('billing')).toBe(false);
    on.add('billing');
    expect(host.isModuleActive('billing')).toBe(true);
    expect(host.isModuleActive('no-such-module')).toBe(false);
  });

  it('only calls the app API with the viewer session', async () => {
    const fetchImpl = vi.fn(async () => new Response('{}'));
    const host = createPlatformHost(services({ fetchImpl }), 'acme');
    await host.fetch('/api/ext/acme/stats?days=7');
    expect(fetchImpl).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/ext\/acme\/stats\?days=7$/),
      expect.objectContaining({ credentials: 'include' }),
    );
    for (const path of [
      '/api/ext/../admin',
      '/api/ext/%2e%2e/admin',
      '/api/ext/.\t./learning/progress',
      '/api/ext/acme/.\n./.\n./.\n./admin',
      '//evil',
    ]) {
      await expect(host.fetch(path)).rejects.toThrow(/only reaches/);
    }
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  describe('host.fetch scope', () => {
    const reach = async (
      owner: string,
      path: string,
      manifest?: Parameters<typeof createPlatformHost>[3],
    ) => {
      const fetchImpl = vi.fn(async () => new Response('{}'));
      const host = createPlatformHost(
        services({ fetchImpl }),
        owner,
        currentAccountSession(),
        manifest,
      );
      const result = await host.fetch(path).then(
        () => 'allowed',
        (error: Error) => error.message,
      );
      return { result, called: fetchImpl.mock.calls.length };
    };

    it('reaches only the module backend, bare or nested, with a query', async () => {
      for (const path of ['/api/ext/acme', '/api/ext/acme/', '/api/ext/acme/x/1?y=2']) {
        expect(await reach('acme', path)).toEqual({ result: 'allowed', called: 1 });
      }
    });

    it('refuses other /api/ areas, sibling modules and look-alike prefixes with a clear error', async () => {
      for (const path of [
        '/api/learning/progress',
        '/api/auth/me',
        '/api/admin/users',
        '/api/ext/other/x',
        '/api/ext/acme-evil/x',
        '/api/ext',
        '/api/ext/',
      ]) {
        const { result, called } = await reach('acme', path);
        expect(result).toMatch(/only reaches \/api\/ext\/acme\/.*apiScopes/);
        expect(called).toBe(0);
      }
    });

    it('follows backendApiModule when it differs from the module id', async () => {
      const manifest = { backendApiModule: 'ledger' };
      expect((await reach('acme', '/api/ext/ledger/rows', manifest)).result).toBe('allowed');
      expect((await reach('acme', '/api/ext/acme/rows', manifest)).called).toBe(0);
    });

    it('adds declared apiScopes and ignores malformed ones', async () => {
      const manifest = { apiScopes: ['/api/learning/', '/api/', '/api/ext/', 'api/auth/'] };
      expect((await reach('acme', '/api/learning/progress', manifest)).result).toBe('allowed');
      expect((await reach('acme', '/api/auth/me', manifest)).called).toBe(0);
      expect((await reach('acme', '/api/billing/me', manifest)).called).toBe(0);
    });

    it('keeps first-party modules working: study-journal reaches its own backend only', async () => {
      expect((await reach('study-journal', '/api/ext/study-journal/entries')).result).toBe(
        'allowed',
      );
      expect((await reach('study-journal', '/api/learning/progress')).called).toBe(0);
    });
  });

  it('isolates a throwing hook from other hooks and from the emitter', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const good = vi.fn();
    const stop = startExtensionHooks(
      [
        {
          owner: 'broken',
          hook: {
            id: 'ext-broken-hook',
            on: {
              'learning.recorded': () => {
                throw new Error('bug');
              },
            },
          },
        },
        {
          owner: 'fine',
          hook: {
            id: 'ext-fine-hook',
            on: {
              'learning.recorded': (payload: unknown, host: PlatformHost) =>
                good(payload, host.moduleId),
            },
          },
        },
      ],
      () => services(),
    );
    expect(() =>
      emitPlatformEvent('learning.recorded', {
        itemId: 'two-sum',
        source: 'run',
        correct: true,
        scorePct: 100,
      }),
    ).not.toThrow();
    await flush();
    stop();
    expect(good).toHaveBeenCalledWith(expect.objectContaining({ itemId: 'two-sum' }), 'fine');
    expect(error).toHaveBeenCalledWith('[module broken]', expect.any(Error));
  });
});

describe('ExtensionFrame', () => {
  it('contains a crashing extension and leaves the rest of the page rendered', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    function Broken(): never {
      throw new Error('extension render bug');
    }
    render(
      <div>
        <p>Core content</p>
        <ExtensionFrame extensionId="broken" label="Broken widget">
          <Broken />
        </ExtensionFrame>
      </div>,
    );
    expect(screen.getByText('Core content')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('Broken widget stopped working.');
  });

  it('gives extension components their own host', async () => {
    const { default: HomePage } = await import('@/modules/workspace/_starter/HomePage');
    const { default: AdminPanel } = await import('@/modules/workspace/_starter/AdminPanel');
    render(
      <ExtensionFrame extensionId="starter" label="Starter">
        <HomePage />
        <AdminPanel />
      </ExtensionFrame>,
    );
    expect(await screen.findByRole('heading', { name: 'Starter' })).toBeTruthy();
    expect(screen.getByText('Starter Operator View')).toBeTruthy();
  });

  it('never leaves the app origin when navigating without app navigation', () => {
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => undefined);
    let navigate: ExtensionHostServices['navigate'] = () => undefined;
    function Probe() {
      navigate = useExtensionHostServices().navigate;
      return null;
    }
    render(<Probe />);
    navigate('/\\evil.example/path');
    navigate('//evil.example');
    navigate('https://evil.example');
    expect(assign).not.toHaveBeenCalled();
    navigate('/ext/starter');
    expect(assign).toHaveBeenCalledWith('/ext/starter');
  });
});

describe('platform host account lifetime', () => {
  beforeEach(() => resetAccountSessionForTests());
  afterEach(() => resetAccountSessionForTests());

  it('revokes captured local access even after the response body already resolved', async () => {
    publishAccountSession({ id: 'account-a', anonymous: false });
    const shared = services({ fetchImpl: vi.fn(async () => Response.json({ note: 'A' })) });
    const hostA = createPlatformHost(shared, 'study-journal');
    const body = await (await hostA.fetch('/api/ext/study-journal/entries')).json();
    expect(hostA.viewer.accountId).toBe('account-a');

    publishAccountSession({ id: 'account-b', anonymous: false });
    const hostB = createPlatformHost(shared, 'study-journal');
    hostB.state.setLocal('entries', ['B']);
    hostA.state.setLocal('entries', body);
    expect(hostB.state.getLocal('entries', [])).toEqual(['B']);
    expect(hostA.state.getLocal('entries', ['fallback'])).toEqual(['fallback']);
    hostA.state.removeLocal('entries');
    expect(hostB.state.getLocal('entries', [])).toEqual(['B']);
    expect(hostA.state.available).toBe(false);
    await expect(hostA.fetch('/api/ext/study-journal/entries')).rejects.toMatchObject({
      name: 'AbortError',
    });
  });

  it('combines caller cancellation with account cancellation and guards cloned responses', async () => {
    publishAccountSession({ id: 'account-a', anonymous: false });
    const fetchImpl = vi.fn(async (_path: RequestInfo | URL, _init?: RequestInit) =>
      Response.json({ note: 'A' }),
    );
    const host = createPlatformHost(services({ fetchImpl }), 'study-journal');
    const controller = new AbortController();
    const response = await host.fetch('/api/ext/study-journal/entries', {
      signal: controller.signal,
    });
    const copy = response.clone();
    const signal = fetchImpl.mock.calls[0]?.[1]?.signal;
    expect(signal?.aborted).toBe(false);
    controller.abort();
    expect(signal?.aborted).toBe(true);
    await expect(copy.json()).rejects.toMatchObject({ name: 'AbortError' });

    const nextResponse = await host.fetch('/api/ext/study-journal/entries');
    publishAccountSession({ id: 'account-b', anonymous: false });
    expect(fetchImpl.mock.calls[1]?.[1]?.signal?.aborted).toBe(true);
    expect(() => nextResponse.json()).toThrow(/account session changed/);
  });

  it('keeps unbound module stores live while revoking a host captured before sign-in', () => {
    const storage = memoryStorage();
    const live = createModuleStateStore('shared', { storage: () => storage });
    const bound = createModuleStateStore('shared', {
      storage: () => storage,
      accountSession: currentAccountSession(),
    });
    live.setLocal('draft', 'guest work');
    publishAccountSession({ id: 'account-a', anonymous: false });
    expect(live.getLocal('draft', '')).toBe('guest work');
    live.setLocal('draft', 'signed-in work');
    bound.setLocal('draft', 'late guest result');
    expect(live.getLocal('draft', '')).toBe('signed-in work');
  });

  it('supports WebViews without newer AbortSignal methods and releases completed request listeners', async () => {
    const descriptor = Object.getOwnPropertyDescriptor(AbortSignal, 'any')!;
    Object.defineProperty(AbortSignal, 'any', { configurable: true, value: undefined });
    try {
      vi.spyOn(AbortSignal.prototype, 'throwIfAborted').mockImplementation(() => {
        throw new Error('AbortSignal.throwIfAborted is unsupported');
      });
      publishAccountSession({ id: 'account-a', anonymous: false });
      const accountSignal = currentAccountSession().signal;
      const removeListener = vi.spyOn(accountSignal, 'removeEventListener');
      const controller = new AbortController();
      const fetchImpl = vi.fn(async () => Response.json({ value: 'A' }));
      const host = createPlatformHost(services({ fetchImpl }), 'study-journal');
      const response = await host.fetch('/api/ext/study-journal/entries', {
        signal: controller.signal,
      });
      expect(await response.json()).toEqual({ value: 'A' });
      expect(await host.state.readCloud('entries', controller.signal)).toBe('A');
      expect(removeListener).toHaveBeenCalledTimes(2);
      controller.abort();
      await expect(
        host.fetch('/api/ext/study-journal/entries', { signal: controller.signal }),
      ).rejects.toMatchObject({ name: 'AbortError' });
      expect(fetchImpl).toHaveBeenCalledTimes(2);
    } finally {
      if (descriptor) Object.defineProperty(AbortSignal, 'any', descriptor);
      else Reflect.deleteProperty(AbortSignal, 'any');
    }
  });

  it('discards a custom cloud read that finishes in another account and refuses new stale requests', async () => {
    publishAccountSession({ id: 'account-a', anonymous: false });
    let finishBody!: (value: { value: string }) => void;
    const response = new Response(null);
    const readBody = vi.spyOn(response, 'json').mockReturnValue(
      new Promise((resolve) => {
        finishBody = resolve;
      }),
    );
    const fetchImpl = vi.fn(async () => response);
    const state = createPlatformHost(services({ fetchImpl }), 'study-journal').state;
    const pending = state.readCloud('entries');
    await vi.waitFor(() => expect(readBody).toHaveBeenCalledOnce());
    publishAccountSession({ id: 'account-b', anonymous: false });
    finishBody({ value: 'A private note' });
    expect(await pending).toBeNull();
    expect(await state.writeCloud('entries', 'stale')).toBe(false);
    expect(await state.deleteCloud('entries')).toBe(false);
    expect(await state.keys()).toEqual([]);
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it('refreshes unchanged viewer hosts and clears departed-account component state', () => {
    function Probe() {
      const host = usePlatformHost();
      const [text, setText] = useState('');
      return (
        <input
          aria-label="Account draft"
          value={text}
          onChange={(event) => {
            host.state.setLocal('draft', event.target.value);
            setText(event.target.value);
          }}
        />
      );
    }
    const view = render(
      <ExtensionFrame extensionId="account-probe" label="Account probe">
        <Probe />
      </ExtensionFrame>,
    );
    const input = screen.getByRole('textbox', { name: 'Account draft' });
    fireEvent.change(input, { target: { value: 'guest draft' } });
    act(() => publishAccountSession({ id: 'account-a', anonymous: false }));
    expect((screen.getByRole('textbox', { name: 'Account draft' }) as HTMLInputElement).value).toBe(
      'guest draft',
    );
    fireEvent.change(screen.getByRole('textbox', { name: 'Account draft' }), {
      target: { value: 'A draft' },
    });
    act(() => publishAccountSession({ id: 'account-b', anonymous: false }));
    expect((screen.getByRole('textbox', { name: 'Account draft' }) as HTMLInputElement).value).toBe(
      '',
    );
    view.unmount();
  });

  it('memoizes host.entityApi(entity) per entity name and throws on failed readCloud (F035/F041)', async () => {
    publishAccountSession({ id: 'account-a', anonymous: false });
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockRejectedValueOnce(new TypeError('network down'));
    const host = createPlatformHost(services({ fetchImpl }), 'study-journal');

    expect(host.entityApi('Note')).toBe(host.entityApi('Note'));
    expect(host.entityApi('Note')).not.toBe(host.entityApi('Task'));

    expect(await host.state.readCloud('missing')).toBeNull();
    await expect(host.state.readCloud('server-err')).rejects.toThrow(/503/);
    await expect(host.state.readCloud('offline')).rejects.toThrow(/network down/);

    const ctrl = new AbortController();
    ctrl.abort();
    await expect(host.state.readCloud('aborted', ctrl.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });
  });
});
