/** @vitest-environment happy-dom */
import { useLayoutEffect } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({
  isAnonymous: false,
  loading: false,
  userId: 'user-1' as string | null,
}));
const access = vi.hoisted(() => ({
  canMark: true,
  needsSignIn: false,
  pending: false,
  planUnresolved: false,
  requireAccount: vi.fn(() => false),
}));
const available = vi.hoisted(() => ({ ai: true, storage: true }));
const api = vi.hoisted(() => ({
  getProfileIntegrations: vi.fn(),
  getIntegrationCatalog: vi.fn(),
  connectAIProvider: vi.fn(),
  activateAIProvider: vi.fn(),
  disconnectAIProvider: vi.fn(),
  startStorageOAuth: vi.fn(),
}));
const openAuthDialog = vi.hoisted(() => vi.fn());

vi.mock('@/platform/session/authContext', () => ({ useAuth: () => auth }));
vi.mock('@/platform/session/authDialogStore', () => ({
  openAuthDialog: (...args: unknown[]) => openAuthDialog(...args),
}));
vi.mock('@/hooks/usePersonalizationAccess', () => ({ usePersonalizationAccess: () => access }));
vi.mock('./useIntegrationsAvailable', () => ({ useIntegrationsAvailable: () => available }));
vi.mock('@/platform/api/profileIntegrationsApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/api/profileIntegrationsApi')>()),
  ...api,
}));

import { ProfileIntegrationsSection } from './ProfileIntegrationsSection';

const CONNECTED = {
  openai: { configured: true, hint: '1234' },
  ai: {
    activeProvider: 'openai',
    providers: [
      { provider: 'openai', configured: true, hint: '1234', model: 'gpt-4o', active: true },
    ],
  },
  storage: { providers: [] },
};

describe('ProfileIntegrationsSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.isAnonymous = false;
    auth.loading = false;
    auth.userId = 'user-1';
    access.canMark = true;
    access.pending = false;
    access.planUnresolved = false;
    available.ai = true;
    available.storage = true;
    api.getProfileIntegrations.mockResolvedValue({ ok: true, data: CONNECTED });
    api.getIntegrationCatalog.mockResolvedValue(null);
  });

  it('explains an unavailable integration section when opened by its direct settings link', () => {
    available.ai = false;
    available.storage = false;
    auth.isAnonymous = true;
    render(
      <ProfileIntegrationsSection unavailableMessage="No integrations are available for this account." />,
    );

    expect(screen.getByText('No integrations are available for this account.')).toBeTruthy();
    expect(api.getProfileIntegrations).not.toHaveBeenCalled();
  });

  it('switches to platform AI while keeping saved provider connections', async () => {
    api.activateAIProvider.mockResolvedValue({
      ok: true,
      data: {
        ...CONNECTED,
        ai: {
          providers: [
            { provider: 'openai', configured: true, hint: '1234', model: 'gpt-4o', active: false },
          ],
        },
      },
    });
    render(<ProfileIntegrationsSection />);
    fireEvent.click(await screen.findByRole('button', { name: 'Use platform AI' }));
    await waitFor(() => expect(api.activateAIProvider).toHaveBeenCalledWith('platform'));
    expect(
      await screen.findByText(
        'Platform AI is selected. Your provider keys remain saved; Jobs AI tools need one turned back on.',
      ),
    ).toBeTruthy();
    expect(screen.getByText(/Saved key ending 1234/)).toBeTruthy();
  });

  afterEach(cleanup);

  it('keeps an S3 endpoint being typed when another integration change returns a fresh status', async () => {
    const withS3 = () => ({
      ...CONNECTED,
      storage: {
        providers: [
          {
            provider: 's3',
            configured: true,
            authKind: 's3',
            active: true,
            config: {
              endpoint: 'https://s3.old.example',
              region: 'us-east-1',
              bucket: 'old-bucket',
              prefix: 'linearbits',
            },
          },
        ],
        activeProvider: 's3',
      },
    });
    api.getProfileIntegrations.mockResolvedValue({ ok: true, data: withS3() });
    api.activateAIProvider.mockResolvedValue({ ok: true, data: withS3() });
    render(<ProfileIntegrationsSection />);

    fireEvent.click(await screen.findByRole('button', { name: /S3-compatible/ }));
    const endpoint = screen.getByLabelText('HTTPS endpoint') as HTMLInputElement;
    expect(endpoint.value).toBe('https://s3.old.example');
    fireEvent.change(endpoint, { target: { value: 'https://s3.new.example' } });

    fireEvent.click(screen.getByRole('button', { name: 'Use platform AI' }));
    expect(
      await screen.findByText(
        'Platform AI is selected. Your provider keys remain saved; Jobs AI tools need one turned back on.',
      ),
    ).toBeTruthy();
    expect((screen.getByLabelText('HTTPS endpoint') as HTMLInputElement).value).toBe(
      'https://s3.new.example',
    );
  });

  it('renders nothing when neither AI Coach nor Jobs is open to the viewer', () => {
    available.ai = false;
    available.storage = false;
    const { container } = render(<ProfileIntegrationsSection />);
    expect(container.textContent).toBe('');
    expect(api.getProfileIntegrations).not.toHaveBeenCalled();
  });

  it('asks a signed-out viewer to sign in without reading anything', () => {
    auth.isAnonymous = true;
    auth.userId = null;
    render(<ProfileIntegrationsSection />);
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(openAuthDialog).toHaveBeenCalledWith({ tab: 'signup', source: 'integrations' });
    expect(api.getProfileIntegrations).not.toHaveBeenCalled();
  });

  it('shows the saved key and connects another provider for a Pro account', async () => {
    api.connectAIProvider.mockResolvedValue({
      ok: true,
      data: {
        ...CONNECTED,
        ai: {
          ...CONNECTED.ai,
          providers: [
            ...CONNECTED.ai.providers,
            { provider: 'anthropic', configured: true, model: 'claude-sonnet-4-6', active: false },
          ],
        },
      },
    });
    render(<ProfileIntegrationsSection />);

    expect(await screen.findByText(/Saved key ending 1234/)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Export storage' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Anthropic/ }));
    fireEvent.change(screen.getByLabelText('Claude (Anthropic) API key'), {
      target: { value: 'sk-ant-1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Connect key' }));

    await waitFor(() =>
      expect(api.connectAIProvider).toHaveBeenCalledWith({
        provider: 'anthropic',
        apiKey: 'sk-ant-1',
        model: 'claude-sonnet-4-6',
      }),
    );
    expect(
      await screen.findByText(
        'Claude (Anthropic) connected. Select Use for AI to run on this provider.',
      ),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Use for AI' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Use platform AI' })).toBeTruthy();
  });

  it('clears saved connection details while switching accounts', async () => {
    let priorAccountVisibleAtCommit = false;
    function AccountCommitProbe({ accountId }: { accountId: string }) {
      useLayoutEffect(() => {
        if (accountId === 'user-2') {
          priorAccountVisibleAtCommit =
            document.body.textContent?.includes('Saved key ending 1234') ?? false;
        }
      }, [accountId]);
      return <ProfileIntegrationsSection />;
    }

    const { rerender } = render(<AccountCommitProbe accountId="user-1" />);
    expect(await screen.findByText(/Saved key ending 1234/)).toBeTruthy();

    let finishSecondRead!: (result: unknown) => void;
    api.getProfileIntegrations.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishSecondRead = resolve;
        }),
    );
    auth.userId = 'user-2';
    rerender(<AccountCommitProbe accountId="user-2" />);
    expect(priorAccountVisibleAtCommit).toBe(false);
    expect(screen.queryByText(/Saved key ending 1234/)).toBeNull();
    expect(screen.getByLabelText('Loading your integrations')).toBeTruthy();

    finishSecondRead({
      ok: true,
      data: { openai: { configured: false }, ai: { providers: [] }, storage: { providers: [] } },
    });
    expect(await screen.findByText('No key saved for this provider.')).toBeTruthy();
    expect(screen.queryByText(/Saved key ending 1234/)).toBeNull();
  });

  it('allows Free accounts to manage AI keys while keeping storage locked on Free', async () => {
    access.canMark = false;
    api.disconnectAIProvider.mockResolvedValue({
      ok: true,
      data: { openai: { configured: false }, ai: { providers: [] } },
    });
    render(<ProfileIntegrationsSection />);

    expect(await screen.findByText(/Saved key ending 1234/)).toBeTruthy();
    expect(screen.getByText(/Connecting a cloud storage provider is part of Pro/)).toBeTruthy();
    // A saved provider keeps its key editor behind "Manage connection", unlocked for BYOK.
    fireEvent.click(screen.getByRole('button', { name: 'Manage connection' }));
    const replace = screen.getByRole('button', { name: 'Replace key' });
    expect(replace.querySelector('[data-pro-lock]')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Remove key' }));
    expect(api.disconnectAIProvider).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm remove' }));
    await waitFor(() => expect(api.disconnectAIProvider).toHaveBeenCalledWith('openai'));
    expect(
      await screen.findByText('ChatGPT (OpenAI) key removed. Your own AI is no longer active.'),
    ).toBeTruthy();
  });

  it('says the status is unavailable instead of showing an empty account', async () => {
    api.getProfileIntegrations.mockResolvedValue({ ok: false, status: 0, error: 'Network error' });
    render(<ProfileIntegrationsSection />);

    expect(await screen.findByText('Connection status is unavailable')).toBeTruthy();
    expect(screen.getByText(/Saved connections are still in place/)).toBeTruthy();
  });

  it('sends an unconnected storage provider straight to its consent screen in one click', async () => {
    api.getIntegrationCatalog.mockResolvedValue({
      aiProviders: [],
      storageProviders: [
        {
          id: 'dropbox',
          label: 'Dropbox',
          authKind: 'oauth',
          description: 'Save exports to Dropbox.',
          available: true,
        },
      ],
    });
    api.startStorageOAuth.mockResolvedValue({
      ok: true,
      authorizationUrl: 'https://www.dropbox.com/oauth2/authorize?x=1',
    });
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign });
    render(<ProfileIntegrationsSection />);
    const group = await screen.findByRole('group', { name: 'Storage providers' });
    const tile = await within(group).findByRole('button', { name: /Dropbox/ });
    expect(tile.textContent).toContain('Opens provider sign-in');
    expect(tile.getAttribute('aria-controls')).toBe(
      screen.getByRole('form', { name: 'Dropbox' }).id,
    );
    fireEvent.click(tile);
    await waitFor(() => expect(api.startStorageOAuth).toHaveBeenCalledWith('dropbox', true));
    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith('https://www.dropbox.com/oauth2/authorize?x=1'),
    );
    vi.unstubAllGlobals();
  });

  it('reports a storage OAuth return on the provider it came back from', async () => {
    render(
      <ProfileIntegrationsSection storageReturn={{ provider: 'dropbox', status: 'denied' }} />,
    );

    const storage = (await screen.findByRole('heading', { name: 'Export storage' })).closest(
      'section',
    )!;
    expect(
      within(storage).getByText('You cancelled the authorization, so nothing was connected.'),
    ).toBeTruthy();
    expect(within(storage).getByRole('heading', { name: 'Dropbox' })).toBeTruthy();
  });

  it('refuses an unsafe non-https or wrong-host OAuth redirect URL (F038)', async () => {
    api.getIntegrationCatalog.mockResolvedValue({
      aiProviders: [],
      storageProviders: [
        {
          id: 'dropbox',
          label: 'Dropbox',
          authKind: 'oauth',
          description: 'Save exports to Dropbox.',
          available: true,
        },
      ],
    });
    api.startStorageOAuth.mockResolvedValue({
      ok: true,
      authorizationUrl: 'javascript:alert(1)',
    });
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign });
    try {
      render(<ProfileIntegrationsSection />);
      const group = await screen.findByRole('group', { name: 'Storage providers' });
      fireEvent.click(await within(group).findByRole('button', { name: /Dropbox/ }));
      await waitFor(() => expect(api.startStorageOAuth).toHaveBeenCalledWith('dropbox', true));
      expect(await screen.findByText('Could not save that change. Try again.')).toBeTruthy();
      expect(assign).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
