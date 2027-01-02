/**
 * @vitest-environment happy-dom
 */
import type { ReactElement, ReactNode } from 'react';
import {
  cleanup,
  fireEvent,
  render as rtlRender,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
let testRuntime = createTestRuntime();
function render(ui: ReactElement) {
  return rtlRender(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <RuntimeProvider runtime={testRuntime}>{children}</RuntimeProvider>
    ),
  });
}
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getAdminSiteConfig,
  listAdminPages,
  putAdminSiteConfig,
} from '@linearbits/shared/api/adminUsersApi';
import { type SiteConfig } from '@linearbits/shared/api/usersApi';
import { AdminDetailHost } from '@admin/shell/detail/AdminDetailHost';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { hasAdminUnsavedChanges } from '@admin/shell/forms/adminFormUi';
import { ConfigWorkbench } from './ConfigWorkbench';
import {
  announcementBannerError,
  BANNER_ID_MAX,
  BANNER_MESSAGE_MAX,
  bannerIdFor,
  isSiteLink,
  LEGAL_VERSION_MAX,
  legalTermsError,
  MAINTENANCE_MESSAGE_MAX,
  URL_MAX,
  localInputToRfc3339,
  rfc3339ToLocalInput,
  buildSiteConfigPatch,
  configChanges,
  hydrateConfig,
  type ConsoleSiteConfig,
} from './configWorkbenchModel';
import {
  makeFlagSnapshot,
  serveFlagSnapshot,
} from '@admin/modules/flags/__fixtures__/flagSnapshot';

const { mockRefreshSiteConfig } = vi.hoisted(() => ({ mockRefreshSiteConfig: vi.fn() }));

vi.mock('@/platform/config/siteConfigContext', () => ({
  useSiteConfig: () => ({ refresh: mockRefreshSiteConfig }),
}));

const permissions = vi.hoisted(() => ({
  config: true,
  configView: true,
  flags: true,
}));
vi.mock('@admin/shell/useAdminPermission', () => ({
  useAdminModulePermission: (moduleId: 'config' | 'flags', level: 'view' | 'manage') =>
    moduleId === 'config' && level === 'view'
      ? permissions.configView || permissions.config
      : permissions[moduleId],
  useIsPlatformOwner: () => true,
}));

vi.mock('@admin/shell/console', async () => {
  const actual =
    await vi.importActual<typeof import('@admin/shell/console')>('@admin/shell/console');
  return {
    ...actual,
    AdminConsoleCanvas: ({
      renderPanel,
      channels,
      barExtra,
    }: {
      renderPanel: (kind: string) => React.ReactNode;
      channels: { kind: string }[];
      barExtra?: React.ReactNode;
    }) => (
      <div>
        {barExtra}
        {channels.map((channel) => (
          <section key={channel.kind}>{renderPanel(channel.kind)}</section>
        ))}
      </div>
    ),
  };
});

vi.mock('@linearbits/shared/api/config', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/config')>(
    '@linearbits/shared/api/config',
  )),
  publicAppUrl: vi.fn(() => 'https://example.test'),
}));
vi.mock('@linearbits/shared/api/adminUsersApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/adminUsersApi')>(
    '@linearbits/shared/api/adminUsersApi',
  )),
  getAdminSiteConfig: vi.fn(),
  listAdminPages: vi.fn(),
  putAdminSiteConfig: vi.fn(),
}));

// Partial: the module also exports pure helpers the components call directly,
// and a mock that replaced the whole module left them undefined — which took
// the render down rather than failing a single assertion.
vi.mock('@admin/modules/flags/featureFlagsApi', async () => {
  const actual = await vi.importActual<typeof import('@admin/modules/flags/featureFlagsApi')>(
    '@admin/modules/flags/featureFlagsApi',
  );
  return { ...actual, fetchAdminFeatureFlags: vi.fn(), patchAdminFeatureFlags: vi.fn() };
});

vi.mock('./DailyReportSettingsPanel', () => ({
  DailyReportSettingsPanel: () => <div>Daily report settings</div>,
}));

vi.mock('@admin/shell/navigationGuard', async () => {
  const actual = await vi.importActual<typeof import('@admin/shell/navigationGuard')>(
    '@admin/shell/navigationGuard',
  );
  return {
    ...actual,
    GuardedLink: ({
      to,
      children,
      className,
    }: {
      to: string;
      children: React.ReactNode;
      className?: string;
    }) => (
      <a href={to} className={className}>
        {children}
      </a>
    ),
  };
});

/**
 * Stand-in for the server's `deepMergeConfig` + PUT response: the handler merges
 * the patch into the stored document and answers with the merged document, so a
 * mock that echoed the patch back would hide every "only send what moved" bug.
 */
function respondWithMerge(stored: SiteConfig) {
  vi.mocked(putAdminSiteConfig).mockImplementation(async (patch) => ({
    ok: true,
    status: 200,
    data: {
      ...stored,
      ...patch,
      featureFlags: { ...(stored.featureFlags ?? {}), ...(patch.featureFlags ?? {}) },
      maintenance: { ...(stored.maintenance ?? {}), ...(patch.maintenance ?? {}) },
    },
  }));
}

const STORED_LEGAL = {
  version: '2026-01',
  url: 'https://linearbits.com/terms',
  effectiveAt: '2026-01-01T00:00:00.000Z',
};
const STORED_BANNER = {
  enabled: false,
  id: 'welcome-20260101-0900',
  message: 'Welcome back',
  href: '',
  tone: 'info',
  dismissible: true,
};

const publish = () => fireEvent.click(screen.getByRole('button', { name: 'Publish' }));

describe('ConfigWorkbench', () => {
  beforeEach(() => {
    permissions.config = true;
    permissions.configView = true;
    permissions.flags = true;
    serveFlagSnapshot(makeFlagSnapshot());
    vi.mocked(getAdminSiteConfig).mockResolvedValue({
      homeHeroPageSlug: 'help',
      hubDefaultTab: 'jobs',
      // The admin read always injects the capability-derived flag; `false` is
      // what a backend with no attestation secret configured sends.
      featureFlags: { run_attestation: false },
      maintenance: { enabled: false, message: '' },
    });
    vi.mocked(listAdminPages).mockResolvedValue([{ slug: 'help', published: true }] as Awaited<
      ReturnType<typeof listAdminPages>
    >);
  });

  afterEach(() => {
    cleanup();
    testRuntime.dispose();
    testRuntime = createTestRuntime();
    vi.clearAllMocks();
  });

  it('names the missing access instead of requesting routes the grant cannot read', async () => {
    permissions.config = false;
    permissions.configView = false;
    permissions.flags = false;
    render(
      <ToastProvider>
        <ConfigWorkbench />
      </ToastProvider>,
    );
    expect(
      (await screen.findAllByText('Site config needs view access to the Config module.')).length,
    ).toBeGreaterThan(0);
    expect(vi.mocked(getAdminSiteConfig)).not.toHaveBeenCalled();
    const { fetchAdminFeatureFlags } = await import('@admin/modules/flags/featureFlagsApi');
    expect(vi.mocked(fetchAdminFeatureFlags)).not.toHaveBeenCalled();
    expect(screen.getByText('The flag summary needs view access to Feature Flags.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Open Feature Flags' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Retry flag summary' })).toBeNull();
  });

  it('shows a view grant the stored config with every control locked', async () => {
    permissions.config = false;
    permissions.configView = true;
    render(
      <ToastProvider>
        <ConfigWorkbench />
      </ToastProvider>,
    );
    const toggle = await screen.findByLabelText('Show maintenance banner');
    expect(vi.mocked(getAdminSiteConfig)).toHaveBeenCalled();
    expect(toggle.matches(':disabled')).toBe(true);
    expect(screen.getByLabelText(/Home hero page slug/).matches(':disabled')).toBe(true);
    const save = screen.getByRole('button', { name: 'View only' });
    expect(save.matches(':disabled')).toBe(true);
    expect(save.getAttribute('title')).toBe('Saving needs manage access to the Config module.');
  });

  it('never writes a feature flag — the Flags module is the only owner', async () => {
    const { patchAdminFeatureFlags } = await import('@admin/modules/flags/featureFlagsApi');
    render(
      <ToastProvider>
        <ConfigWorkbench />
      </ToastProvider>,
    );
    await screen.findByText('Open Feature Flags');
    fireEvent.click(await screen.findByLabelText('Show maintenance banner'));
    fireEvent.click(screen.getByRole('button', { name: /Save/ }));
    await screen.findByRole('button', { name: 'Publish' });
    publish();
    await waitFor(() => expect(vi.mocked(putAdminSiteConfig)).toHaveBeenCalled());
    expect(vi.mocked(putAdminSiteConfig).mock.calls[0]![0]).not.toHaveProperty('featureFlags');
    expect(vi.mocked(patchAdminFeatureFlags)).not.toHaveBeenCalled();
  });

  it('summarises published flags read-only and links to the module that owns them', async () => {
    serveFlagSnapshot(
      makeFlagSnapshot({ scenes: { enabled: false, source: 'override', overridden: true } }),
    );
    render(
      <ToastProvider>
        <ConfigWorkbench />
      </ToastProvider>,
    );
    const link = await screen.findByText('Open Feature Flags');
    expect(link.closest('a')?.getAttribute('href')).toBe('/admin/flags');
    expect((await screen.findByRole('link', { name: 'Problem scenes' })).getAttribute('href')).toBe(
      '/admin/flags?flag=scenes',
    );
    expect(screen.getByText('Daily report settings')).toBeTruthy();
    expect(screen.queryByLabelText('Problem scenes')).toBeNull();
    expect(screen.getByRole('switch', { name: 'Show maintenance banner' })).toBeTruthy();
  });

  it('uses named forms, semantic change tables, and a guarded action menu', async () => {
    render(
      <ToastProvider>
        <ConfigWorkbench />
      </ToastProvider>,
    );
    await screen.findByDisplayValue('help');

    expect(screen.getByRole('form', { name: 'Layout configuration' })).toBeTruthy();
    expect(screen.getByRole('form', { name: 'Maintenance configuration' })).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Show maintenance banner'));
    const changes = screen.getByRole('table', { name: 'Pending configuration changes' });
    expect(changes.querySelectorAll('th[scope="col"]')).toHaveLength(3);
    expect(changes.querySelector('th[scope="row"]')?.textContent).toContain('Maintenance banner');

    fireEvent.click(screen.getByRole('button', { name: 'Actions' }));
    expect(screen.getByRole('menu', { name: 'Configuration actions' })).toBeTruthy();
    fireEvent.click(screen.getByRole('menuitem', { name: /Discard draft/ }));
    expect(screen.getByRole('dialog').textContent).toContain('1 unpublished change');
    fireEvent.click(screen.getByRole('button', { name: 'Discard changes' }));
    expect(screen.getByLabelText('Show maintenance banner')).toHaveProperty('checked', false);
  });

  it('opens a pending change in the details sidebar with both values in full', async () => {
    render(
      <ToastProvider>
        <AdminDetailHost resetKey="t">
          <ConfigWorkbench />
        </AdminDetailHost>
      </ToastProvider>,
    );
    await screen.findByDisplayValue('help');

    fireEvent.click(screen.getByLabelText('Show maintenance banner'));
    const changes = screen.getByRole('table', { name: 'Pending configuration changes' });
    fireEvent.click(within(changes).getByRole('row', { name: /Maintenance banner/ }));
    const sidebar = await screen.findByTestId('admin-detail-sidebar');
    expect(within(sidebar).getByRole('heading', { name: 'Maintenance banner' })).toBeTruthy();
    expect(within(sidebar).getByText('maintenance.enabled')).toBeTruthy();
    expect(within(sidebar).getByText('Pending change · Maintenance notice')).toBeTruthy();
    expect(within(sidebar).getByText('on')).toBeTruthy();
  });

  it('shows a loading state instead of a false zero summary before flags arrive', async () => {
    const { fetchAdminFeatureFlags } = await import('@admin/modules/flags/featureFlagsApi');
    vi.mocked(fetchAdminFeatureFlags).mockImplementation(
      () => new Promise<Awaited<ReturnType<typeof fetchAdminFeatureFlags>>>(() => undefined),
    );

    render(
      <ToastProvider>
        <ConfigWorkbench />
      </ToastProvider>,
    );

    expect(await screen.findByText('Loading flag summary…')).toBeTruthy();
    expect(screen.queryByText(/Effective on:/)).toBeNull();
    expect(screen.queryByText(/Stored overrides:/)).toBeNull();
  });

  // The read-only summary must agree with the Flags module about the three
  // storage states; keying off `storeAvailable` alone showed healthy storage
  // through an outage that was serving a stale snapshot.
  it('says degraded storage is stale rather than reporting it as unavailable or healthy', async () => {
    serveFlagSnapshot(makeFlagSnapshot({}, { storeAvailable: true, storeDegraded: true }));
    render(
      <ToastProvider>
        <ConfigWorkbench />
      </ToastProvider>,
    );

    expect(await screen.findByText(/Flag storage is degraded/)).toBeTruthy();
    expect(screen.queryByText(/Flag storage is unavailable/)).toBeNull();
  });

  it('leaves the flag summary silent about storage while it is healthy', async () => {
    render(
      <ToastProvider>
        <ConfigWorkbench />
      </ToastProvider>,
    );

    await screen.findByText('Open Feature Flags');
    expect(screen.queryByText(/Flag storage is/)).toBeNull();
  });

  it('disables button and keyboard saves while the hero slug is the only pending change', async () => {
    render(
      <ToastProvider>
        <ConfigWorkbench />
      </ToastProvider>,
    );
    const slugInput = await screen.findByDisplayValue('help');

    fireEvent.change(slugInput, { target: { value: 'missing-page' } });

    expect(screen.getByText(/No published\/admin page with slug/)).toBeTruthy();
    expect(slugInput.getAttribute('aria-invalid')).toBe('true');
    const errorId = slugInput.getAttribute('aria-describedby');
    expect(document.getElementById(errorId!)?.textContent).toContain('missing-page');
    const saveButton = screen.getByRole('button', { name: /Save/ }) as HTMLButtonElement;
    expect(saveButton.disabled).toBe(true);

    fireEvent.click(saveButton);
    fireEvent.keyDown(window, { key: 's', metaKey: true });
    expect(putAdminSiteConfig).not.toHaveBeenCalled();
  });

  it('accepts only published pages as hero targets', async () => {
    vi.mocked(listAdminPages).mockResolvedValue([
      { slug: 'help', published: false },
      { slug: 'welcome', published: true },
    ] as Awaited<ReturnType<typeof listAdminPages>>);
    render(
      <ToastProvider>
        <ConfigWorkbench />
      </ToastProvider>,
    );
    const slugInput = await screen.findByDisplayValue('help');
    await screen.findByText(/No published\/admin page with slug/);
    expect(slugInput.getAttribute('aria-invalid')).toBe('true');

    fireEvent.change(slugInput, { target: { value: 'welcome' } });
    expect(screen.queryByText(/No published\/admin page with slug/)).toBeNull();
    expect(slugInput.hasAttribute('aria-invalid')).toBe(false);
  });

  it('saves an unresolvable stored hero slug out of the patch instead of blocking maintenance mode', async () => {
    const stored: SiteConfig = {
      homeHeroPageSlug: 'deleted-page',
      hubDefaultTab: 'jobs',
      featureFlags: { run_attestation: false },
      maintenance: { enabled: false, message: '' },
    };
    vi.mocked(getAdminSiteConfig).mockResolvedValue(stored);
    respondWithMerge(stored);

    render(
      <ToastProvider>
        <ConfigWorkbench />
      </ToastProvider>,
    );
    await screen.findByDisplayValue('deleted-page');
    // The stored slug no longer resolves, but that is one field's problem.
    expect(screen.getByText(/No published\/admin page with slug/)).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Show maintenance banner'));
    fireEvent.click(screen.getByRole('button', { name: /Save/ }));
    publish();

    await waitFor(() => expect(putAdminSiteConfig).toHaveBeenCalledTimes(1));
    const submitted = vi.mocked(putAdminSiteConfig).mock.calls[0]![0];
    expect(submitted.maintenance?.enabled).toBe(true);
    expect(Object.hasOwn(submitted, 'homeHeroPageSlug')).toBe(false);
  });

  it('sends only the keys the operator moved, so a concurrent edit is not reverted', async () => {
    const stored = {
      homeHeroPageSlug: 'help',
      hubDefaultTab: 'jobs',
      featureFlags: { future_experiment: true, jobtrace: false, run_attestation: false },
      maintenance: {
        enabled: false,
        message: '',
        startsAt: '2026-08-03T00:00:00Z',
      },
    } as SiteConfig;
    vi.mocked(getAdminSiteConfig).mockResolvedValue(stored);
    respondWithMerge(stored);

    render(
      <ToastProvider>
        <ConfigWorkbench />
      </ToastProvider>,
    );
    await screen.findByDisplayValue('help');
    // Toggle maintenance to force a dirty save without touching anything else.
    fireEvent.click(screen.getByLabelText('Show maintenance banner'));
    const dirtyEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(dirtyEvent);
    expect(dirtyEvent.defaultPrevented).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: /Save/ }));
    publish();

    await waitFor(() => expect(putAdminSiteConfig).toHaveBeenCalledTimes(1));
    const submitted = vi.mocked(putAdminSiteConfig).mock.calls[0]![0] as SiteConfig & {
      maintenance: SiteConfig['maintenance'] & { startsAt?: string };
    };
    // Nothing this editor does not own may ride along: re-sending a snapshot
    // taken at mount is how a second admin's edit gets silently reverted.
    expect(Object.hasOwn(submitted, 'hubDefaultTab')).toBe(false);
    expect(Object.hasOwn(submitted, 'homeHeroPageSlug')).toBe(false);
    expect(Object.hasOwn(submitted.featureFlags ?? {}, 'future_experiment')).toBe(false);
    expect(Object.hasOwn(submitted.featureFlags ?? {}, 'jobtrace')).toBe(false);
    expect(Object.hasOwn(submitted.featureFlags ?? {}, 'learn')).toBe(false);
    expect(Object.keys(submitted.featureFlags ?? {})).toEqual([]);
    expect(Object.hasOwn(submitted.maintenance ?? {}, 'startsAt')).toBe(false);
    expect(submitted.maintenance?.enabled).toBe(true);
    expect(mockRefreshSiteConfig).toHaveBeenCalledOnce();
    await waitFor(() =>
      expect((screen.getByRole('button', { name: 'Saved' }) as HTMLButtonElement).disabled).toBe(
        true,
      ),
    );
    const cleanEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(cleanEvent);
    expect(cleanEvent.defaultPrevented).toBe(false);
  });

  it('keeps every other panel usable when the page list request fails', async () => {
    vi.mocked(listAdminPages).mockRejectedValue(new Error('pages 500'));
    respondWithMerge({
      homeHeroPageSlug: 'help',
      hubDefaultTab: 'jobs',
      featureFlags: { run_attestation: false },
      maintenance: { enabled: false, message: '' },
    });

    render(
      <ToastProvider>
        <ConfigWorkbench />
      </ToastProvider>,
    );

    // The maintenance banner is exactly what an operator opens this module for
    // while the platform is degraded, and the flag summary must still answer.
    expect(await screen.findByText('Open Feature Flags')).toBeTruthy();
    await waitFor(() => expect(screen.getByText(/Page list unavailable/)).toBeTruthy());
    // An unverifiable slug is not a wrong slug: it must not be flagged invalid.
    expect(screen.queryByText(/No published\/admin page with slug/)).toBeNull();

    // The list is recoverable on its own, without a browser reload.
    vi.mocked(listAdminPages).mockResolvedValue([{ slug: 'help', published: true }] as Awaited<
      ReturnType<typeof listAdminPages>
    >);
    fireEvent.click(screen.getByRole('button', { name: 'Retry page list' }));
    await waitFor(() => expect(screen.queryByText(/Page list unavailable/)).toBeNull());
    expect(screen.queryByRole('button', { name: 'Retry page list' })).toBeNull();

    fireEvent.click(screen.getByLabelText('Show maintenance banner'));
    fireEvent.click(screen.getByRole('button', { name: /Save/ }));
    publish();

    await waitFor(() => expect(putAdminSiteConfig).toHaveBeenCalledTimes(1));
  });

  it('previews the message the learner banner actually renders', async () => {
    render(
      <ToastProvider>
        <ConfigWorkbench />
      </ToastProvider>,
    );
    await screen.findByDisplayValue('help');
    fireEvent.click(screen.getByLabelText('Show maintenance banner'));

    // Must match the learner fallback in useSiteConfigFeatures.useMaintenanceMode.
    expect(screen.getByText('LinearBits is temporarily unavailable.')).toBeTruthy();
  });

  // The Go validator refuses `maintenance.message` over 500 characters, and a
  // refused section fails the whole save — the maintenance switch included.
  it('caps the maintenance message at the server limit', async () => {
    render(
      <ToastProvider>
        <ConfigWorkbench />
      </ToastProvider>,
    );
    await screen.findByDisplayValue('help');
    expect(MAINTENANCE_MESSAGE_MAX).toBe(500);
    const message = screen.getByRole('textbox', { name: 'Message' }) as HTMLTextAreaElement;
    expect(message.maxLength).toBe(MAINTENANCE_MESSAGE_MAX);
    fireEvent.change(message, { target: { value: 'Back soon' } });
    expect(screen.getByText(`9/${MAINTENANCE_MESSAGE_MAX}`)).toBeTruthy();
  });

  it('labels the snapshot as the draft, not the published config', async () => {
    render(
      <ToastProvider>
        <ConfigWorkbench />
      </ToastProvider>,
    );
    await screen.findByDisplayValue('help');
    expect(screen.getByText('Draft config snapshot')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Show maintenance banner'));
    expect(await screen.findByText(/Save to publish\./)).toBeTruthy();
  });

  it('previews the public app with links, not a frame the app refuses to render in', async () => {
    render(
      <ToastProvider>
        <ConfigWorkbench />
      </ToastProvider>,
    );
    await screen.findByDisplayValue('help');

    expect(document.querySelector('iframe')).toBeNull();
    expect(screen.getByRole('link', { name: 'Open public app' }).getAttribute('href')).toBe(
      'https://example.test',
    );
    expect(screen.getByRole('link', { name: 'Open hero page' }).getAttribute('href')).toBe(
      'https://example.test/pages/help',
    );
  });

  it('recovers from a rejected save', async () => {
    vi.mocked(putAdminSiteConfig).mockRejectedValue(new Error('network offline'));
    render(
      <ToastProvider>
        <ConfigWorkbench />
      </ToastProvider>,
    );
    await screen.findByDisplayValue('help');
    fireEvent.click(screen.getByLabelText('Show maintenance banner'));
    fireEvent.click(screen.getByRole('button', { name: /Save/ }));
    publish();

    // Toast plus the preview panel's save note both render the failure.
    await screen.findAllByText('network offline');
    await waitFor(() => {
      expect((screen.getByRole('button', { name: /Save/ }) as HTMLButtonElement).disabled).toBe(
        false,
      );
    });
  });

  it('keeps the publish dialog open and shows the failure where the click happened', async () => {
    vi.mocked(putAdminSiteConfig).mockRejectedValue(new Error('publish rejected'));
    render(
      <ToastProvider>
        <ConfigWorkbench />
      </ToastProvider>,
    );
    await screen.findByDisplayValue('help');
    fireEvent.click(screen.getByLabelText('Show maintenance banner'));
    fireEvent.click(screen.getByRole('button', { name: /Save/ }));
    publish();

    // Closing on a rejected PUT read as "nothing happened".
    await waitFor(() =>
      expect(screen.getByRole('dialog').textContent).toContain('publish rejected'),
    );
    expect(screen.getByRole('button', { name: 'Publish' })).toBeTruthy();
  });

  it('retries a failed load instead of stranding every panel until a browser reload', async () => {
    vi.mocked(getAdminSiteConfig)
      .mockRejectedValueOnce(new Error('config 503'))
      .mockResolvedValue({
        homeHeroPageSlug: 'help',
        hubDefaultTab: 'jobs',
        featureFlags: { run_attestation: false },
        maintenance: { enabled: false, message: '' },
      });

    render(
      <ToastProvider>
        <ConfigWorkbench />
      </ToastProvider>,
    );
    expect((await screen.findAllByText('config 503'))[0]).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: /Retry/ })[0]!);

    expect(await screen.findByLabelText('Show maintenance banner')).toBeTruthy();
    expect(screen.queryByText('config 503')).toBeNull();
  });

  it('names the reason the Save button is disabled over an unresolvable hero slug', async () => {
    render(
      <ToastProvider>
        <ConfigWorkbench />
      </ToastProvider>,
    );
    const slugInput = await screen.findByDisplayValue('help');
    fireEvent.change(slugInput, { target: { value: 'missing-page' } });

    const saveButton = screen.getByRole('button', { name: /Save/ }) as HTMLButtonElement;
    expect(saveButton.disabled).toBe(true);
    expect(saveButton.getAttribute('title')).toContain('Hero slug does not resolve');
    // Nothing publishable is pending, but the typed slug is still a draft that
    // leaving would lose without a word.
    await waitFor(() => expect(hasAdminUnsavedChanges(testRuntime)).toBe(true));

    // Back to the stored value: nothing to lose, so no prompt.
    fireEvent.change(slugInput, { target: { value: 'help' } });
    await waitFor(() => expect(hasAdminUnsavedChanges(testRuntime)).toBe(false));
  });

  describe('save conflicts', () => {
    const stored = {
      homeHeroPageSlug: 'help',
      hubDefaultTab: 'learn',
      featureFlags: { run_attestation: false },
      maintenance: { enabled: false, message: '' },
      configVersion: 'v1',
    } as SiteConfig;

    async function saveMaintenanceDraft(message: string) {
      render(
        <ToastProvider>
          <ConfigWorkbench />
        </ToastProvider>,
      );
      fireEvent.click(await screen.findByLabelText('Show maintenance banner'));
      fireEvent.change(screen.getByRole('textbox', { name: 'Message' }), {
        target: { value: message },
      });
      fireEvent.click(screen.getByRole('button', { name: /Save changes/ }));
      publish();
    }

    it('sends the loaded version back with the save', async () => {
      vi.mocked(getAdminSiteConfig).mockResolvedValue(stored);
      respondWithMerge(stored);
      await saveMaintenanceDraft('Deploying');
      await waitFor(() => expect(putAdminSiteConfig).toHaveBeenCalledTimes(1));
      expect(vi.mocked(putAdminSiteConfig).mock.calls[0]![0]).toMatchObject({
        expectedVersion: 'v1',
        maintenance: { enabled: true, message: 'Deploying' },
      });
    });

    it("re-applies only the fields this operator moved, never the other operator's", async () => {
      vi.mocked(listAdminPages).mockResolvedValue([
        { slug: 'help', published: true },
        { slug: 'docs', published: true },
      ] as Awaited<ReturnType<typeof listAdminPages>>);
      // Operator A loaded v1; operator B then switched maintenance on (v2).
      vi.mocked(getAdminSiteConfig)
        .mockResolvedValueOnce(stored)
        .mockResolvedValue({
          ...stored,
          maintenance: { enabled: true, message: 'B is deploying' },
          configVersion: 'v2',
        } as SiteConfig);
      vi.mocked(putAdminSiteConfig).mockResolvedValueOnce({
        ok: false,
        status: 409,
        error: 'site config changed since it was loaded; reload and try again',
      });
      render(
        <ToastProvider>
          <ConfigWorkbench />
        </ToastProvider>,
      );
      const slug = (await screen.findByLabelText(/Home hero page slug/)) as HTMLInputElement;
      await waitFor(() => expect(listAdminPages).toHaveBeenCalled());
      fireEvent.change(slug, { target: { value: 'docs' } });
      fireEvent.click(screen.getByRole('button', { name: /Save changes/ }));

      const banner = within(
        await screen.findByRole('alert', { name: 'Site config save conflict' }),
      );
      // Only the slug is A's edit; the banner must not claim the maintenance fields.
      expect(banner.getAllByRole('listitem')).toHaveLength(1);
      expect(banner.getByText('Home hero page slug:')).toBeTruthy();

      fireEvent.click(banner.getByRole('button', { name: 'Reload latest' }));
      await waitFor(() =>
        expect((screen.getByLabelText('Show maintenance banner') as HTMLInputElement).checked).toBe(
          true,
        ),
      );
      fireEvent.click(banner.getByRole('button', { name: 'Re-apply my draft' }));

      expect(slug.value).toBe('docs');
      // B's maintenance change survives the re-apply.
      expect((screen.getByLabelText('Show maintenance banner') as HTMLInputElement).checked).toBe(
        true,
      );
      expect((screen.getByRole('textbox', { name: 'Message' }) as HTMLTextAreaElement).value).toBe(
        'B is deploying',
      );

      respondWithMerge({ ...stored, configVersion: 'v2' } as SiteConfig);
      fireEvent.click(screen.getByRole('button', { name: /Save changes/ }));
      await waitFor(() => expect(putAdminSiteConfig).toHaveBeenCalledTimes(2));
      const second = vi.mocked(putAdminSiteConfig).mock.calls[1]![0];
      expect(second).toMatchObject({ homeHeroPageSlug: 'docs', expectedVersion: 'v2' });
      expect(second).not.toHaveProperty('maintenance');
    });

    it('keeps the draft through a 409, reloads the latest, and can re-apply the draft', async () => {
      vi.mocked(getAdminSiteConfig)
        .mockResolvedValueOnce(stored)
        .mockResolvedValue({
          ...stored,
          maintenance: { enabled: false, message: 'Theirs' },
          configVersion: 'v2',
        } as SiteConfig);
      vi.mocked(putAdminSiteConfig).mockResolvedValueOnce({
        ok: false,
        status: 409,
        error: 'site config changed since it was loaded; reload and try again',
      });
      await saveMaintenanceDraft('Mine');

      const banner = within(
        await screen.findByRole('alert', { name: 'Site config save conflict' }),
      );
      expect(banner.getByText(/Nothing was saved/)).toBeTruthy();
      expect(banner.getByText('Mine')).toBeTruthy();
      // The same stale version must not be re-sent.
      const save = screen.getByRole('button', { name: /Save changes/ });
      expect(save.matches(':disabled')).toBe(true);
      expect(save.getAttribute('title')).toMatch(/reload the latest/);

      fireEvent.click(banner.getByRole('button', { name: 'Reload latest' }));
      await waitFor(() =>
        expect(
          (screen.getByRole('textbox', { name: 'Message' }) as HTMLTextAreaElement).value,
        ).toBe('Theirs'),
      );
      // The refused draft is still on screen after the reload.
      expect(banner.getByText('Mine')).toBeTruthy();

      fireEvent.click(banner.getByRole('button', { name: 'Re-apply my draft' }));
      expect((screen.getByRole('textbox', { name: 'Message' }) as HTMLTextAreaElement).value).toBe(
        'Mine',
      );
      expect(screen.queryByRole('alert', { name: 'Site config save conflict' })).toBeNull();

      respondWithMerge({ ...stored, configVersion: 'v2' } as SiteConfig);
      fireEvent.click(screen.getByRole('button', { name: /Save changes/ }));
      publish();
      await waitFor(() => expect(putAdminSiteConfig).toHaveBeenCalledTimes(2));
      expect(vi.mocked(putAdminSiteConfig).mock.calls[1]![0]).toMatchObject({
        expectedVersion: 'v2',
      });
    });
  });

  describe('legal terms and announcement banner', () => {
    const stored = () => ({
      homeHeroPageSlug: 'help',
      featureFlags: { run_attestation: false },
      maintenance: { enabled: false, message: '' },
      legalTerms: STORED_LEGAL,
      announcement: STORED_BANNER,
      configVersion: 'v1',
    });

    it('converts RFC 3339 to the datetime-local field and back without drift', () => {
      const local = rfc3339ToLocalInput(STORED_LEGAL.effectiveAt);
      expect(local).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
      expect(localInputToRfc3339(local)).toBe(STORED_LEGAL.effectiveAt);
      expect(localInputToRfc3339('')).toBe('');
      expect(rfc3339ToLocalInput('not a date')).toBe('');
    });

    it('validates the sections the way the server does', () => {
      // The limits are the Go validator's, not round numbers of our own.
      expect(LEGAL_VERSION_MAX).toBe(40);
      expect(BANNER_ID_MAX).toBe(64);
      expect(BANNER_MESSAGE_MAX).toBe(500);
      expect(URL_MAX).toBe(300);

      const legal = (over: Partial<Parameters<typeof legalTermsError>[0]>) =>
        legalTermsError({ legalVersion: 'v2', legalUrl: '', legalEffectiveAt: '', ...over });
      expect(legalTermsError({ legalVersion: '', legalUrl: '', legalEffectiveAt: '' })).toBe('');
      // Dirty section, empty version: refused rather than sent as `version: ""`.
      expect(legalTermsError({ legalVersion: '', legalUrl: '', legalEffectiveAt: '' }, true)).toBe(
        'Version is required.',
      );
      expect(legal({ legalVersion: '', legalUrl: 'https://x.test' })).toBe('Version is required.');
      expect(legal({ legalVersion: 'v'.repeat(40) })).toBe('');
      expect(legal({ legalVersion: 'v'.repeat(41) })).toMatch(/longer than 40/);
      expect(legal({ legalUrl: 'https://x.test/terms' })).toBe('');
      expect(legal({ legalUrl: '/terms' })).toBe('');
      expect(legal({ legalUrl: 'http://x.test' })).toMatch(/https:\/\//);
      expect(legal({ legalUrl: 'ftp://x.test' })).toMatch(/https:\/\//);
      expect(legal({ legalUrl: '/\\evil' })).toMatch(/https:\/\//);
      expect(legal({ legalUrl: '//evil.test' })).toMatch(/https:\/\//);
      expect(legal({ legalUrl: `https://x.test/${'a'.repeat(300)}` })).toMatch(/longer than 300/);

      expect(isSiteLink('/terms')).toBe(true);
      expect(isSiteLink('https://linearbits.com/terms')).toBe(true);
      expect(isSiteLink('http://linearbits.com/terms')).toBe(false);
      // The server matches the scheme case-sensitively; so does the console.
      expect(isSiteLink('HTTPS://example.com')).toBe(false);
      expect(isSiteLink('/\\evil')).toBe(false);
      expect(isSiteLink('//evil')).toBe(false);
      expect(isSiteLink('javascript:alert(1)')).toBe(false);
      expect(isSiteLink(`/${'a'.repeat(300)}`)).toBe(false);
      // A site path must also pass Go's url.Parse, or the whole publish is a 400.
      expect(isSiteLink('/sale/50%-off')).toBe(false);
      expect(isSiteLink('/terms#%')).toBe(false);
      expect(isSiteLink('/terms\n')).toBe(false);
      expect(isSiteLink('/sale/50%25-off#top')).toBe(true);
      expect(isSiteLink('/search?q=50%')).toBe(true);
      expect(legal({ legalUrl: '/terms%' })).toMatch(/https:\/\//);

      const banner = {
        bannerEnabled: true,
        bannerId: 'ok-id',
        bannerMessage: 'Hello',
        bannerHref: '/learn',
        bannerDismissible: true,
      };
      expect(announcementBannerError(banner)).toBe('');
      expect(announcementBannerError({ ...banner, bannerMessage: '' })).toMatch(/needs a message/);
      expect(announcementBannerError({ ...banner, bannerMessage: 'x'.repeat(500) })).toBe('');
      expect(announcementBannerError({ ...banner, bannerMessage: 'x'.repeat(501) })).toMatch(/500/);
      expect(announcementBannerError({ ...banner, bannerId: 'a'.repeat(64) })).toBe('');
      expect(announcementBannerError({ ...banner, bannerId: 'a'.repeat(65) })).toMatch(
        /longer than 64/,
      );
      expect(announcementBannerError({ ...banner, bannerId: 'bad id!' })).toMatch(/Id/);
      expect(announcementBannerError({ ...banner, bannerHref: 'https://x.test/go' })).toBe('');
      expect(announcementBannerError({ ...banner, bannerHref: 'http://x.test/go' })).toMatch(
        /Link/,
      );
      expect(announcementBannerError({ ...banner, bannerHref: '/\\evil' })).toMatch(/Link/);
      expect(announcementBannerError({ ...banner, bannerHref: '//evil' })).toMatch(/Link/);
      expect(announcementBannerError({ ...banner, bannerHref: 'javascript:alert(1)' })).toMatch(
        /Link/,
      );
      expect(announcementBannerError({ ...banner, bannerHref: `/${'a'.repeat(300)}` })).toMatch(
        /longer than 300/,
      );
      expect(bannerIdFor('New: the Graphs course is live!', new Date(2026, 9, 22, 9, 5))).toBe(
        'new-the-graphs-course-is-20261022-0905',
      );
    });

    it('refuses to send a dirty legal section without a version', async () => {
      vi.mocked(getAdminSiteConfig).mockResolvedValue({
        ...stored(),
        legalTerms: undefined,
      } as unknown as SiteConfig);
      respondWithMerge(stored() as SiteConfig);
      render(
        <ToastProvider>
          <ConfigWorkbench />
        </ToastProvider>,
      );
      const url = await screen.findByLabelText(/Terms URL/);
      fireEvent.change(url, { target: { value: '/terms' } });
      // The version field is empty, so the section is invalid and stays out.
      expect(screen.getByText('Version is required.')).toBeTruthy();
      const save = screen.getByRole('button', { name: /Save/ });
      expect(save.matches(':disabled')).toBe(true);
      expect(save.getAttribute('title')).toMatch(/Legal terms: Version is required/);

      fireEvent.change(screen.getByLabelText(/^Version/), { target: { value: '2026-10' } });
      expect(screen.queryByText('Version is required.')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: /Save changes/ }));
      await screen.findByRole('button', { name: 'Publish' });
      publish();
      await waitFor(() => expect(vi.mocked(putAdminSiteConfig)).toHaveBeenCalledTimes(1));
      const body = vi.mocked(putAdminSiteConfig).mock.calls[0]![0] as Record<string, unknown>;
      expect(body.legalTerms).toEqual({ version: '2026-10', url: '/terms', effectiveAt: '' });
    });

    it('round-trips both sections through the version-checked save', async () => {
      vi.mocked(getAdminSiteConfig).mockResolvedValue(stored() as SiteConfig);
      respondWithMerge(stored() as SiteConfig);
      render(
        <ToastProvider>
          <ConfigWorkbench />
        </ToastProvider>,
      );
      const version = await screen.findByLabelText(/^Version/);
      expect((version as HTMLInputElement).value).toBe('2026-01');
      expect((screen.getByLabelText(/Terms URL/) as HTMLInputElement).value).toBe(STORED_LEGAL.url);
      expect((screen.getByLabelText(/Banner message/) as HTMLTextAreaElement).value).toBe(
        'Welcome back',
      );
      expect((screen.getByLabelText(/Banner id/) as HTMLInputElement).value).toBe(
        'welcome-20260101-0900',
      );

      fireEvent.change(version, { target: { value: '2026-10' } });
      fireEvent.change(screen.getByLabelText(/Banner message/), {
        target: { value: 'New: the Graphs course is live' },
      });
      // The id follows the message until it is hand-edited.
      expect((screen.getByLabelText(/Banner id/) as HTMLInputElement).value).toMatch(
        /^new-the-graphs-course-is-\d{8}-\d{4}$/,
      );
      fireEvent.change(screen.getByLabelText(/Banner id/), { target: { value: 'graphs-live' } });
      fireEvent.change(screen.getByLabelText(/Banner message/), {
        target: { value: 'New: the Graphs course is live!' },
      });
      expect((screen.getByLabelText(/Banner id/) as HTMLInputElement).value).toBe('graphs-live');
      fireEvent.change(screen.getByLabelText(/^Tone/), { target: { value: 'success' } });
      fireEvent.change(screen.getByLabelText(/Link \(optional\)/), {
        target: { value: '/learn/courses/graphs' },
      });
      fireEvent.click(screen.getByRole('switch', { name: 'Show announcement banner' }));

      const preview = screen.getByRole('status', { name: 'Announcement banner preview' });
      expect(preview.textContent).toContain('New: the Graphs course is live!');
      expect(preview.textContent).toContain('Learn more');
      expect(preview.className).toContain('var(--good)');

      fireEvent.click(screen.getByRole('button', { name: /Save changes/ }));
      await screen.findByRole('button', { name: 'Publish' });
      publish();
      await waitFor(() => expect(vi.mocked(putAdminSiteConfig)).toHaveBeenCalledTimes(1));
      const body = vi.mocked(putAdminSiteConfig).mock.calls[0]![0] as Record<string, unknown>;
      expect(body.expectedVersion).toBe('v1');
      expect(body.legalTerms).toEqual({
        version: '2026-10',
        url: STORED_LEGAL.url,
        effectiveAt: STORED_LEGAL.effectiveAt,
      });
      expect(body.announcement).toEqual({
        enabled: true,
        id: 'graphs-live',
        message: 'New: the Graphs course is live!',
        href: '/learn/courses/graphs',
        tone: 'success',
        dismissible: true,
      });
      expect(body).not.toHaveProperty('maintenance');
      expect(body).not.toHaveProperty('homeHeroPageSlug');
      expect(await screen.findByRole('button', { name: 'Saved' })).toBeTruthy();
    });

    it('keeps the stored banner id when the message is edited back to the stored one', async () => {
      vi.mocked(getAdminSiteConfig).mockResolvedValue(stored() as SiteConfig);
      render(
        <ToastProvider>
          <ConfigWorkbench />
        </ToastProvider>,
      );
      const message = await screen.findByLabelText(/Banner message/);
      const id = screen.getByLabelText(/Banner id/) as HTMLInputElement;
      fireEvent.change(message, { target: { value: 'Welcome back!' } });
      expect(id.value).not.toBe(STORED_BANNER.id);
      fireEvent.change(message, { target: { value: 'Welcome back' } });
      // A new id would re-show the banner to everyone who dismissed it.
      expect(id.value).toBe(STORED_BANNER.id);
      expect(screen.getByRole('button', { name: 'Saved' })).toBeTruthy();
    });

    it('keeps an invalid section draft on screen after saving the rest', async () => {
      vi.mocked(getAdminSiteConfig).mockResolvedValue(stored() as SiteConfig);
      respondWithMerge(stored() as SiteConfig);
      render(
        <ToastProvider>
          <ConfigWorkbench />
        </ToastProvider>,
      );
      await screen.findByLabelText(/Banner message/);
      fireEvent.change(screen.getByLabelText(/Banner message/), {
        target: { value: 'Draft announcement' },
      });
      fireEvent.change(screen.getByLabelText(/Link \(optional\)/), {
        target: { value: 'http://example.com' },
      });
      fireEvent.click(screen.getByLabelText('Show maintenance banner'));

      fireEvent.click(screen.getByRole('button', { name: /Save changes/ }));
      await screen.findByRole('button', { name: 'Publish' });
      publish();
      await waitFor(() => expect(vi.mocked(putAdminSiteConfig)).toHaveBeenCalledTimes(1));
      const body = vi.mocked(putAdminSiteConfig).mock.calls[0]![0] as Record<string, unknown>;
      expect(body).not.toHaveProperty('announcement');
      expect(await screen.findByText('Configuration saved')).toBeTruthy();
      expect((screen.getByLabelText(/Banner message/) as HTMLTextAreaElement).value).toBe(
        'Draft announcement',
      );
      expect((screen.getByLabelText(/Link \(optional\)/) as HTMLInputElement).value).toBe(
        'http://example.com',
      );
    });

    it('guards an invalid banner draft against navigating away, before and after saving the rest', async () => {
      vi.mocked(getAdminSiteConfig).mockResolvedValue(stored() as SiteConfig);
      respondWithMerge(stored() as SiteConfig);
      render(
        <ToastProvider>
          <ConfigWorkbench />
        </ToastProvider>,
      );
      await screen.findByLabelText(/Banner message/);
      await waitFor(() => expect(hasAdminUnsavedChanges(testRuntime)).toBe(false));
      fireEvent.change(screen.getByLabelText(/Banner message/), {
        target: { value: 'Draft announcement' },
      });
      fireEvent.change(screen.getByLabelText(/Link \(optional\)/), {
        target: { value: 'http://example.com' },
      });
      // Held out of the patch as invalid, yet still typed text.
      await waitFor(() => expect(hasAdminUnsavedChanges(testRuntime)).toBe(true));

      fireEvent.click(screen.getByLabelText('Show maintenance banner'));
      fireEvent.click(screen.getByRole('button', { name: /Save changes/ }));
      await screen.findByRole('button', { name: 'Publish' });
      publish();
      expect(await screen.findByText('Configuration saved')).toBeTruthy();
      // The maintenance change is stored; the held-back banner draft is not.
      await waitFor(() => expect(hasAdminUnsavedChanges(testRuntime)).toBe(true));
    });

    it('keeps an invalid section out of the save and names why', async () => {
      vi.mocked(getAdminSiteConfig).mockResolvedValue(stored() as SiteConfig);
      render(
        <ToastProvider>
          <ConfigWorkbench />
        </ToastProvider>,
      );
      const version = await screen.findByLabelText(/^Version/);
      fireEvent.change(version, { target: { value: '' } });
      const save = screen.getByRole('button', { name: /Save/ });
      expect(save.matches(':disabled')).toBe(true);
      expect(save.getAttribute('title')).toMatch(/Legal terms: Version is required/);
      expect(screen.getByText(/Legal terms are invalid/)).toBeTruthy();
    });

    it('locks both sections under a view grant', async () => {
      permissions.config = false;
      permissions.configView = true;
      vi.mocked(getAdminSiteConfig).mockResolvedValue(stored() as SiteConfig);
      render(
        <ToastProvider>
          <ConfigWorkbench />
        </ToastProvider>,
      );
      const version = await screen.findByLabelText(/^Version/);
      expect(version.matches(':disabled')).toBe(true);
      expect(screen.getByLabelText(/Terms URL/).matches(':disabled')).toBe(true);
      expect(screen.getByLabelText(/Effective at/).matches(':disabled')).toBe(true);
      expect(
        screen.getByRole('switch', { name: 'Show announcement banner' }).matches(':disabled'),
      ).toBe(true);
      expect(screen.getByLabelText(/Banner message/).matches(':disabled')).toBe(true);
      expect(screen.getByLabelText(/Banner id/).matches(':disabled')).toBe(true);
      expect(screen.getByLabelText(/^Tone/).matches(':disabled')).toBe(true);
    });

    it('keeps a refused legal draft through the 409 banner and re-applies only it', async () => {
      vi.mocked(getAdminSiteConfig).mockResolvedValue(stored() as SiteConfig);
      vi.mocked(putAdminSiteConfig).mockResolvedValue({
        ok: false,
        status: 409,
        error: 'config changed',
      });
      render(
        <ToastProvider>
          <ConfigWorkbench />
        </ToastProvider>,
      );
      fireEvent.change(await screen.findByLabelText(/^Version/), { target: { value: '2026-11' } });
      fireEvent.click(screen.getByRole('button', { name: /Save changes/ }));
      await screen.findByRole('button', { name: 'Publish' });
      publish();
      const banner = await screen.findByRole('alert', { name: 'Site config save conflict' });
      expect(within(banner).getByText('2026-11')).toBeTruthy();

      vi.mocked(getAdminSiteConfig).mockResolvedValue({
        ...stored(),
        legalTerms: { ...STORED_LEGAL, version: '2026-02' },
        configVersion: 'v2',
      } as SiteConfig);
      fireEvent.click(within(banner).getByRole('button', { name: 'Reload latest' }));
      await waitFor(() =>
        expect((screen.getByLabelText(/^Version/) as HTMLInputElement).value).toBe('2026-02'),
      );
      fireEvent.click(screen.getByRole('button', { name: 'Re-apply my draft' }));
      expect((screen.getByLabelText(/^Version/) as HTMLInputElement).value).toBe('2026-11');
      expect(screen.queryByRole('alert', { name: 'Site config save conflict' })).toBeNull();
    });
  });

  describe('pro features and quotas', () => {
    const stored = () => ({
      homeHeroPageSlug: 'help',
      featureFlags: { run_attestation: false },
      maintenance: { enabled: false, message: '' },
      configVersion: 'v1',
    });

    it('round-trips free solution languages through the version-checked save', async () => {
      const configured = { ...stored(), freeSolutionLanguages: ['java'] } as SiteConfig;
      vi.mocked(getAdminSiteConfig).mockResolvedValue(configured);
      respondWithMerge(configured);

      render(
        <ToastProvider>
          <ConfigWorkbench />
        </ToastProvider>,
      );

      const java = await screen.findByRole('checkbox', { name: 'Java solutions are free' });
      expect((java as HTMLInputElement).checked).toBe(true);
      // The last free language cannot be unticked: Free always reads one.
      expect((java as HTMLInputElement).disabled).toBe(true);
      fireEvent.click(screen.getByRole('checkbox', { name: 'Python solutions are free' }));

      fireEvent.click(screen.getByRole('button', { name: /Save changes/ }));
      await screen.findByRole('button', { name: 'Publish' });
      publish();

      await waitFor(() => expect(putAdminSiteConfig).toHaveBeenCalled());
      const body = vi.mocked(putAdminSiteConfig).mock.calls.at(-1)?.[0] as Record<string, unknown>;
      expect(body).toMatchObject({
        expectedVersion: 'v1',
        freeSolutionLanguages: ['java', 'python'],
      });
      expect(body).not.toHaveProperty('proFeatures');
    });
  });

  describe('jobs', () => {
    // Admin → Jobs → Settings owns this block. An off-host listing and a role
    // the board never serves are kept here on purpose: Site Config must neither
    // normalize nor validate them, only carry them through untouched.
    const STORED_JOBS = {
      extensionStores: { chrome: '', edge: 'https://evil.example/x' },
      defaultView: 'grid',
      defaultSort: 'salary',
      featuredRoles: ['backend', 'other'],
    };
    const stored = () =>
      ({
        homeHeroPageSlug: 'help',
        featureFlags: { run_attestation: false },
        maintenance: { enabled: false, message: '' },
        configVersion: 'v1',
        freeSolutionLanguages: ['java'],
        jobs: structuredClone(STORED_JOBS),
      }) as unknown as SiteConfig;

    it('only links to the Jobs console settings', async () => {
      vi.mocked(getAdminSiteConfig).mockResolvedValue(stored());
      render(
        <ToastProvider>
          <ConfigWorkbench />
        </ToastProvider>,
      );
      const link = await screen.findByRole('link', { name: /Open Jobs settings/ });
      expect(link.getAttribute('href')).toBe('/admin/jobs?tab=settings');
      expect(screen.queryByRole('form', { name: 'Jobs configuration' })).toBeNull();
      expect(screen.queryByLabelText(/listing/)).toBeNull();
      expect(screen.queryByLabelText(/Default view|Default sort/)).toBeNull();
      expect(screen.queryByRole('button', { name: 'Backend' })).toBeNull();
    });

    it('leaves the stored jobs block out of every save', async () => {
      const configured = stored();
      vi.mocked(getAdminSiteConfig).mockResolvedValue(configured);
      respondWithMerge(configured);
      render(
        <ToastProvider>
          <ConfigWorkbench />
        </ToastProvider>,
      );

      fireEvent.click(await screen.findByRole('checkbox', { name: 'Python solutions are free' }));
      fireEvent.click(screen.getByRole('button', { name: /Save changes/ }));
      await screen.findByRole('button', { name: 'Publish' });
      publish();
      await waitFor(() => expect(putAdminSiteConfig).toHaveBeenCalledTimes(1));
      const first = vi.mocked(putAdminSiteConfig).mock.calls[0]![0] as Record<string, unknown>;
      expect(first).toEqual({ freeSolutionLanguages: ['java', 'python'], expectedVersion: 'v1' });

      // The form now holds the merged reply; a second section's save still
      // sends nothing under `jobs`, and the merged document keeps it verbatim.
      await screen.findByText('Configuration saved');
      fireEvent.click(screen.getByRole('checkbox', { name: 'Go solutions are free' }));
      fireEvent.click(screen.getByRole('button', { name: /Save changes/ }));
      await screen.findByRole('button', { name: 'Publish' });
      publish();
      await waitFor(() => expect(putAdminSiteConfig).toHaveBeenCalledTimes(2));
      const second = vi.mocked(putAdminSiteConfig).mock.calls[1]![0] as Record<string, unknown>;
      expect(second).not.toHaveProperty('jobs');
      const merged = await vi.mocked(putAdminSiteConfig).mock.results[1]!.value;
      expect(merged.data.jobs).toEqual(STORED_JOBS);
    });

    it('never builds a jobs patch from a hydrated form', () => {
      const form = hydrateConfig(stored() as ConsoleSiteConfig);
      expect(form).not.toHaveProperty('jobsStores');
      const moved = { ...form, maintenanceEnabled: true, heroSlug: 'about' };
      const patch = buildSiteConfigPatch(moved, configChanges(form, moved));
      expect(patch).not.toHaveProperty('jobs');
      expect(patch).toMatchObject({ homeHeroPageSlug: 'about', maintenance: { enabled: true } });
    });
  });

  describe('brand and runtime limits', () => {
    it('hydrates and patches brand and limits without touching unrelated keys', () => {
      const base = hydrateConfig({
        homeHeroPageSlug: 'home',
        brand: { contactEmail: 'hello@acme.test', authorName: 'Ada' },
        limits: { gamesMatchSubmitsPerHour: 60 },
        limitDefs: [
          {
            key: 'gamesMatchSubmitsPerHour',
            group: 'Games',
            label: 'Match submissions per hour',
            description: 'Hourly cap',
            unit: 'per hour',
            default: 60,
            min: 1,
            max: 10_000,
          },
        ],
      } as ConsoleSiteConfig);
      const next = {
        ...base,
        brandContactEmail: 'support@acme.test',
        limits: { gamesMatchSubmitsPerHour: 120 },
      };
      const changes = configChanges(base, next);
      expect(changes.map((c) => c.key)).toEqual([
        'brand.contactEmail',
        'limits.gamesMatchSubmitsPerHour',
      ]);
      expect(buildSiteConfigPatch(next, changes)).toEqual({
        brand: { contactEmail: 'support@acme.test', authorName: 'Ada' },
        limits: { gamesMatchSubmitsPerHour: 120 },
      });
    });
  });
});
