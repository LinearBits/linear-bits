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
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminDetailHost } from '@admin/shell/detail/AdminDetailHost';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { hasAdminUnsavedChanges } from '@admin/shell/forms/adminFormUi';
import { FlagsWorkbench } from './FlagsWorkbench';
import { FEATURE_FLAG_CATALOG } from './featureFlagCatalog';
import { makeFlagSnapshot, serveFlagSnapshot } from './__fixtures__/flagSnapshot';
import {
  fetchAdminFeatureFlags,
  patchAdminFeatureFlags,
  type AdminFeatureFlagChange,
} from './featureFlagsApi';
import { fetchFlagHistory, fetchFlagHistoryEntry } from './flagsHistoryApi';

const { mockRefreshSiteConfig } = vi.hoisted(() => ({ mockRefreshSiteConfig: vi.fn() }));

vi.mock('@/platform/config/siteConfigContext', () => ({
  useSiteConfig: () => ({ refresh: mockRefreshSiteConfig }),
}));

const authState = vi.hoisted(() => ({
  profile: {
    id: 'owner-1',
    email: 'admin@linearbits.com',
    is_admin: true,
    admin_role: 'owner',
  } as Record<string, unknown>,
}));

vi.mock('@admin/shell/adminAuth', () => ({
  useAuth: () => ({ profile: authState.profile }),
}));

// Partial: the module also exports pure helpers the components call directly,
// and a mock that replaced the whole module left them undefined — which took
// the render down rather than failing a single assertion.
vi.mock('./featureFlagsApi', async () => {
  const actual = await vi.importActual<typeof import('./featureFlagsApi')>('./featureFlagsApi');
  return { ...actual, fetchAdminFeatureFlags: vi.fn(), patchAdminFeatureFlags: vi.fn() };
});

vi.mock('./flagsHistoryApi', async () => {
  const actual = await vi.importActual<typeof import('./flagsHistoryApi')>('./flagsHistoryApi');
  return { ...actual, fetchFlagHistory: vi.fn(), fetchFlagHistoryEntry: vi.fn() };
});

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

function renderWorkbench(path = '/admin/flags') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ToastProvider>
        <FlagsWorkbench />
      </ToastProvider>
    </MemoryRouter>,
  );
}

const changesOf = (call = 0): AdminFeatureFlagChange[] =>
  vi.mocked(patchAdminFeatureFlags).mock.calls[call]![1] as AdminFeatureFlagChange[];
const reasonOf = (call = 0): string => vi.mocked(patchAdminFeatureFlags).mock.calls[call]![0];

async function stage(label: string) {
  fireEvent.click(await screen.findByLabelText(label));
}

async function openFlagActions(label: string) {
  fireEvent.click(await screen.findByRole('button', { name: `Actions for ${label}` }));
}

async function resetFlag(label: string) {
  await openFlagActions(label);
  fireEvent.click(screen.getByRole('menuitem', { name: `Reset ${label} to default` }));
}

function typeReason(text: string) {
  fireEvent.change(screen.getByLabelText('Reason'), { target: { value: text } });
}

// The switchboard also has a "Staged" FILTER chip, which is a <button>. Only the
// per-row chip is a <span>, and only it claims that this row has work pending.
const rowStagedChips = () =>
  screen.queryAllByText('Staged').filter((element) => element.tagName === 'SPAN');

/** Bar action — not the confirm dialog's Publish. */
function toolbarPublishButton(): HTMLElement {
  const counted = screen.queryByRole('button', { name: /^Publish \(\d+\)$/ });
  if (counted) return counted;
  return screen.getByRole('button', { name: 'Publish' });
}

async function publish() {
  fireEvent.click(toolbarPublishButton());
  const dialogButtons = await screen.findAllByRole('button', { name: 'Publish' });
  fireEvent.click(dialogButtons[dialogButtons.length - 1]!);
}

describe('FlagsWorkbench', () => {
  beforeEach(() => {
    serveFlagSnapshot(makeFlagSnapshot());
    vi.mocked(fetchFlagHistory).mockResolvedValue({ ok: true, data: { rows: [], total: 0 } });
    vi.mocked(fetchFlagHistoryEntry).mockImplementation(async (id) => ({
      ok: true,
      data: { id, before: [] },
    }));
  });

  afterEach(() => {
    cleanup();
    testRuntime.dispose();
    testRuntime = createTestRuntime();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('turns a default-on flag off with its expected version', async () => {
    renderWorkbench();
    await stage('Problem scenes');
    typeReason('Scene art regression');
    await publish();

    await waitFor(() => expect(vi.mocked(patchAdminFeatureFlags)).toHaveBeenCalled());
    expect(changesOf()).toEqual([{ key: 'scenes', expectedVersion: 1, enabled: false }]);
  });

  it('opens the one switch named by a module configuration link', async () => {
    renderWorkbench('/admin/flags?flag=scenes');
    expect(await screen.findByLabelText('Problem scenes')).toBeTruthy();
    expect(screen.queryByLabelText('Mobile deck')).toBeNull();
    const search = screen.getByRole('searchbox', { name: 'Search feature flags' });
    expect(search).toHaveProperty('value', 'scenes');
    fireEvent.change(search, { target: { value: 'Mobile deck' } });
    expect(await screen.findByLabelText('Mobile deck')).toBeTruthy();
    expect(screen.queryByLabelText('Problem scenes')).toBeNull();
  });

  it('publishes the reason the operator typed, never a generated one', async () => {
    renderWorkbench();
    await stage('Mobile deck');
    typeReason('Enabling for the beta cohort');
    await publish();

    await waitFor(() => expect(vi.mocked(patchAdminFeatureFlags)).toHaveBeenCalled());
    expect(reasonOf()).toBe('Enabling for the beta cohort');
  });

  it('refuses to publish without a reason the server would accept', async () => {
    renderWorkbench();
    await stage('Mobile deck');
    typeReason('no');

    expect(toolbarPublishButton()).toHaveProperty('disabled', true);
    expect(screen.getByText(/at least 3 characters/)).toBeTruthy();
    expect(vi.mocked(patchAdminFeatureFlags)).not.toHaveBeenCalled();
  });

  it('resets an ordinary flag to its shipped default instead of pinning a value', async () => {
    serveFlagSnapshot(
      makeFlagSnapshot({
        scenes: {
          enabled: false,
          effective: false,
          source: 'override',
          overridden: true,
          version: 4,
        },
      }),
    );
    renderWorkbench();
    await resetFlag('Problem scenes');
    typeReason('Back to the shipped default');
    await publish();

    await waitFor(() => expect(vi.mocked(patchAdminFeatureFlags)).toHaveBeenCalled());
    expect(changesOf()).toEqual([{ key: 'scenes', expectedVersion: 4, reset: true }]);
  });

  it('has nothing to reset on a flag that already tracks its default', async () => {
    serveFlagSnapshot(makeFlagSnapshot({ scenes: { version: 0, source: 'default' } }));
    renderWorkbench();
    await openFlagActions('Problem scenes');
    const reset = screen.getByRole('menuitem', { name: 'Reset Problem scenes to default' });
    expect(reset.getAttribute('aria-disabled')).toBe('true');
    expect(reset.getAttribute('title')).toContain('No override to reset');
  });

  it('offers a capability-derived flag as a kill switch, and clears rather than forces it on', async () => {
    serveFlagSnapshot(
      makeFlagSnapshot({
        run_attestation: {
          available: true,
          enabled: false,
          effective: false,
          overridden: true,
          version: 7,
        },
      }),
    );
    renderWorkbench();
    await stage('Trusted-run attestation');
    typeReason('Attestation secret is provisioned');
    await publish();

    await waitFor(() => expect(vi.mocked(patchAdminFeatureFlags)).toHaveBeenCalled());
    expect(changesOf()).toEqual([{ key: 'run_attestation', expectedVersion: 7, reset: true }]);
  });

  it('never sends a key the operator did not touch', async () => {
    renderWorkbench();
    await stage('Mind maps');
    typeReason('Mind map data refresh');
    await publish();

    await waitFor(() => expect(vi.mocked(patchAdminFeatureFlags)).toHaveBeenCalled());
    expect(changesOf().map((change) => change.key)).toEqual(['mind_maps']);
  });

  it('recovers a version conflict by re-reading rather than republishing blind', async () => {
    renderWorkbench();
    await stage('Problem scenes');
    typeReason('Scene art regression');

    const moved = makeFlagSnapshot({
      scenes: {
        enabled: false,
        effective: false,
        source: 'override',
        version: 9,
        reason: 'Already off for the same incident',
        updatedAt: '2026-08-21T10:00:00Z',
      },
    });
    vi.mocked(patchAdminFeatureFlags).mockResolvedValueOnce({
      ok: false,
      status: 409,
      error: 'feature flag changed; reload and try again',
    });
    vi.mocked(fetchAdminFeatureFlags).mockResolvedValueOnce({ ok: true, status: 200, data: moved });

    await publish();

    expect(await screen.findByText('Someone else changed these flags.')).toBeTruthy();
    expect(screen.getByText(/Nothing was published/)).toBeTruthy();
    expect(screen.getAllByText(/Already off for the same incident/).length).toBeGreaterThan(0);
    // Exactly one write attempt: the recovery reads, it does not retry.
    expect(vi.mocked(patchAdminFeatureFlags)).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Keep mine' })).toBeTruthy();
  });

  it('lets Refresh retry a conflict whose re-read failed instead of deadlocking', async () => {
    renderWorkbench();
    await stage('Problem scenes');
    typeReason('Scene art regression');

    vi.mocked(patchAdminFeatureFlags).mockResolvedValueOnce({
      ok: false,
      status: 409,
      error: 'feature flag changed; reload and try again',
    });
    vi.mocked(fetchAdminFeatureFlags).mockResolvedValueOnce({
      ok: false,
      status: 503,
      error: 'unavailable',
    });
    await publish();
    // A failed re-read is an ordinary failure: it stays in the confirm dialog.
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));

    const refresh = await screen.findByRole('button', { name: /Refresh/ });
    await waitFor(() => expect(refresh).toHaveProperty('disabled', false));
    expect(toolbarPublishButton()).toHaveProperty('disabled', true);

    vi.mocked(fetchAdminFeatureFlags).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: makeFlagSnapshot({ scenes: { enabled: false, version: 9, reason: 'Moved meanwhile' } }),
    });
    fireEvent.click(refresh);
    expect(await screen.findByText('Someone else changed these flags.')).toBeTruthy();
    expect(vi.mocked(patchAdminFeatureFlags)).toHaveBeenCalledTimes(1);
  });

  it('holds Publish behind an unresolved conflict and releases it on resolve', async () => {
    renderWorkbench();
    await stage('Problem scenes');
    typeReason('Scene art regression');

    vi.mocked(patchAdminFeatureFlags).mockResolvedValueOnce({
      ok: false,
      status: 409,
      error: 'feature flag changed; reload and try again',
    });
    vi.mocked(fetchAdminFeatureFlags).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: makeFlagSnapshot({ scenes: { enabled: true, version: 9 } }),
    });
    await publish();

    await screen.findByText('Someone else changed these flags.');
    // The panel says "decide what to do with each conflict"; the button must
    // not stay live behind it.
    expect(toolbarPublishButton()).toHaveProperty('disabled', true);

    fireEvent.click(screen.getByRole('button', { name: 'Keep all mine' }));
    await waitFor(() => expect(toolbarPublishButton()).toHaveProperty('disabled', false));

    // Re-based, not replayed: the second attempt carries the version the
    // conflicting write left behind.
    await publish();
    await waitFor(() => expect(vi.mocked(patchAdminFeatureFlags)).toHaveBeenCalledTimes(2));
    expect(changesOf(1)).toEqual([{ key: 'scenes', expectedVersion: 9, enabled: false }]);
  });

  it('does not leave a zombie draft behind when Keep mine is a no-op', async () => {
    renderWorkbench();
    await stage('Problem scenes');
    typeReason('Scene art regression');

    // The other operator got there first and made the very change we staged.
    // Our draft is now a no-op, and the conflict panel steers the operator onto
    // "Keep mine" — the branch that used to acknowledge the row and leave the
    // dead draft in the map.
    vi.mocked(patchAdminFeatureFlags).mockResolvedValueOnce({
      ok: false,
      status: 409,
      error: 'feature flag changed; reload and try again',
    });
    vi.mocked(fetchAdminFeatureFlags).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: makeFlagSnapshot({
        scenes: {
          enabled: false,
          effective: false,
          source: 'override',
          version: 9,
          reason: 'Already off for the same incident',
        },
      }),
    });
    await publish();

    await screen.findByText('Someone else changed these flags.');
    fireEvent.click(screen.getByRole('button', { name: 'Keep mine' }));

    // Nothing is a change any more, so no row may still claim to be staged —
    // the amber chip beside a staged list that reads empty is the tell.
    await waitFor(() => expect(rowStagedChips()).toHaveLength(0));

    // Refresh is live precisely because the staged list reads empty, and a
    // surviving draft re-arms against the newer snapshot: `scenes → off` again,
    // under a reason typed for an incident that is already over.
    serveFlagSnapshot(
      makeFlagSnapshot({
        scenes: { enabled: true, effective: true, source: 'override', version: 10 },
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: /Refresh/ }));

    expect((await screen.findAllByText(/Nothing staged/)).length).toBeGreaterThan(0);
    expect(rowStagedChips()).toHaveLength(0);
    expect(toolbarPublishButton()).toHaveProperty('disabled', true);
  });

  it('drops every staged change when the operator takes theirs in bulk', async () => {
    renderWorkbench();
    await stage('Problem scenes');
    typeReason('Scene art regression');

    vi.mocked(patchAdminFeatureFlags).mockResolvedValueOnce({
      ok: false,
      status: 409,
      error: 'feature flag changed; reload and try again',
    });
    vi.mocked(fetchAdminFeatureFlags).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: makeFlagSnapshot({ scenes: { enabled: true, version: 9 } }),
    });
    await publish();

    await screen.findByText('Someone else changed these flags.');
    fireEvent.click(screen.getByRole('button', { name: 'Take all theirs' }));

    expect(await screen.findAllByText(/Nothing staged/)).toBeTruthy();
    expect(toolbarPublishButton()).toHaveProperty('disabled', true);
    expect(vi.mocked(patchAdminFeatureFlags)).toHaveBeenCalledTimes(1);
  });

  // The payload `buildSnapshot` really sends during an outage: fail-closed
  // flags keep their configured `enabled` and come back `effective: false`
  // with `source: 'store_unavailable'`. The console read only `enabled`, so it
  // painted the green "on" chip on three flags the backend was already
  // refusing, and the "Off" state filter hid them.
  it('paints fail-closed flags as off when the server reports a storage outage', async () => {
    serveFlagSnapshot(makeFlagSnapshot({}, { storeAvailable: false }));
    renderWorkbench();

    await screen.findByText(/Feature-flag storage is unavailable/);
    const billing = screen.getByLabelText('Billing surfaces').closest('tr') as HTMLElement | null;
    expect(billing).toBeTruthy();
    // Not "Effective on", and not the green chip that goes with `state: 'on'`.
    expect(billing?.textContent).toContain('Storage outage');
    expect(billing?.querySelector('.text-good')).toBeNull();
  });

  it('does not file a store-unavailable flag under the On state filter', async () => {
    serveFlagSnapshot(makeFlagSnapshot({}, { storeAvailable: false }));
    renderWorkbench();

    await screen.findByText(/Feature-flag storage is unavailable/);
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'On' }));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    // `billing` fails closed and the store is down: the server is enforcing it
    // off, so an operator filtering for what is ON must not be handed it.
    await waitFor(() => expect(screen.queryByLabelText('Billing surfaces')).toBeNull());
    // Learner surfaces fail open, so they really are on and must still be listed.
    expect(screen.getByLabelText('Learning catalog')).toBeTruthy();
    expect(screen.getByLabelText('Problem scenes')).toBeTruthy();
  });

  it('keeps every switch read-only while the override store is unavailable', async () => {
    serveFlagSnapshot(makeFlagSnapshot({}, { storeAvailable: false }));
    renderWorkbench();

    expect(await screen.findByText(/Feature-flag storage is unavailable/)).toBeTruthy();
    expect(screen.getByLabelText('Problem scenes')).toHaveProperty('disabled', true);
    expect(toolbarPublishButton()).toHaveProperty('disabled', true);
  });

  it('keeps every switch read-only for a view-only flags grant', async () => {
    const owner = authState.profile;
    authState.profile = {
      id: 'admin-1',
      is_admin: false,
      admin_role: 'admin',
      admin_modules: { flags: 'view' },
    };
    try {
      serveFlagSnapshot(makeFlagSnapshot({}));
      renderWorkbench();
      expect(await screen.findByLabelText('Problem scenes')).toHaveProperty('disabled', true);
      expect(toolbarPublishButton()).toHaveProperty('disabled', true);
      // Storage is healthy: the lock is the grant, and the switch must say so
      // rather than blame an outage that is not happening.
      const control = screen.getByLabelText('Problem scenes');
      expect(control.getAttribute('title')).toMatch(/View only/);
      expect(control.getAttribute('title')).not.toMatch(/storage/i);
      expect(screen.queryByText(/Feature-flag storage is unavailable/)).toBeNull();
      expect(screen.getByRole('note').textContent).toMatch(/needs Feature Flags manage access/);
    } finally {
      authState.profile = owner;
    }
  });

  // Three distinct storage states, not two. `storeAvailable` is what the server
  // RESOLVED against; `storeDegraded` says the newest override read failed and
  // these are last-known values. Conflating degraded with healthy reported
  // green storage right through an outage.
  it('reports degraded storage in its own words, not as healthy or unavailable', async () => {
    serveFlagSnapshot(makeFlagSnapshot({}, { storeAvailable: true, storeDegraded: true }));
    renderWorkbench();

    expect(await screen.findByText('degraded')).toBeTruthy();
    expect(screen.queryByText('available')).toBeNull();
    expect(screen.queryByText('unavailable')).toBeNull();
    // The operator has to be told what degraded costs them, not just labelled.
    expect(screen.getByText(/may not stick/)).toBeTruthy();
    expect(screen.queryByText(/Feature-flag storage is unavailable/)).toBeNull();
    // Resolution still runs off the last-known availability, so the switches
    // stay live: this is a staleness warning, not a lockout.
    expect(screen.getByLabelText('Problem scenes')).toHaveProperty('disabled', false);
  });

  it('reports healthy storage without any degraded copy', async () => {
    serveFlagSnapshot(makeFlagSnapshot());
    renderWorkbench();

    expect(await screen.findByText('available')).toBeTruthy();
    expect(screen.queryByText('degraded')).toBeNull();
    expect(screen.queryByText(/may not stick/)).toBeNull();
  });

  it('reports unavailable storage without any degraded copy', async () => {
    serveFlagSnapshot(makeFlagSnapshot({}, { storeAvailable: false }));
    renderWorkbench();

    expect(await screen.findByText('unavailable')).toBeTruthy();
    expect(screen.queryByText('degraded')).toBeNull();
    expect(screen.queryByText(/may not stick/)).toBeNull();
  });

  it('reports a flag this build gates on that the API has never heard of', async () => {
    serveFlagSnapshot(makeFlagSnapshot({}, { omit: ['memory_rooms'] }));
    renderWorkbench();

    expect(await screen.findByText('Switch does nothing')).toBeTruthy();
    expect(screen.getByText(/memory_rooms/)).toBeTruthy();
    // No half-working control: an inoperable key never appears in the switchboard.
    expect(screen.queryByLabelText('Memory rooms')).toBeNull();
  });

  it('filters the switchboard and says how much it is hiding', async () => {
    renderWorkbench();
    await screen.findByLabelText('Problem scenes');

    // "mind" alone also matches interview "reminders" in the Jobs group.
    fireEvent.change(screen.getByLabelText('Search feature flags'), {
      target: { value: 'mind maps' },
    });

    expect(screen.getByText(/Showing 1 of/)).toBeTruthy();
    expect(screen.getByLabelText('Mind maps')).toBeTruthy();
    expect(screen.queryByLabelText('Problem scenes')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByLabelText('Problem scenes')).toBeTruthy();
  });

  it('renders a scoped switchboard table with selected-row and Popover semantics', async () => {
    renderWorkbench();
    const control = await screen.findByLabelText('Problem scenes');
    const table = screen.getByRole('table', { name: 'Feature flag switchboard' });

    expect(table.querySelectorAll('thead th[scope="col"]')).toHaveLength(5);
    expect(screen.getByRole('columnheader', { name: 'Source' }).className).toContain(
      'min-[1800px]:table-cell',
    );
    expect(screen.getByRole('columnheader', { name: 'Last change' }).className).toContain(
      'min-[2200px]:table-cell',
    );
    const row = control.closest('tr');
    expect(row?.querySelector('th[scope="row"]')?.textContent).toContain('Problem scenes');
    expect(row?.getAttribute('aria-selected')).toBe('false');

    fireEvent.click(control);
    expect(row?.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('table', { name: 'Staged feature flag changes' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    expect(screen.getByRole('dialog', { name: 'Feature flag filters' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));

    await openFlagActions('Problem scenes');
    expect(screen.getByRole('menu', { name: 'Actions for Problem scenes' })).toBeTruthy();
  });

  it('uses compact flag cards on phones without duplicating the desktop switchboard', async () => {
    const media = {
      matches: true,
      media: '(max-width: 639px)',
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    } as unknown as MediaQueryList;
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => media),
    );

    renderWorkbench();
    const card = await screen.findByRole('article', { name: 'Problem scenes' });

    expect(screen.queryByRole('table', { name: 'Feature flag switchboard' })).toBeNull();
    // The card carries the same provenance line as the wide table: the compact
    // pass dropped enforcement and lifecycle from phones only.
    const entry = FEATURE_FLAG_CATALOG.find((flag) => flag.label === 'Problem scenes')!;
    expect(card.textContent).toContain(`${entry.enforcement} · ${entry.lifecycle}`);
    fireEvent.click(within(card).getByRole('switch', { name: 'Problem scenes' }));
    expect(screen.getByRole('button', { name: 'Publish (1)' })).toBeTruthy();
  });

  it('names what a switch takes down before it is thrown', async () => {
    renderWorkbench();
    await openFlagActions('Learning catalog');
    fireEvent.click(screen.getByRole('menuitem', { name: 'Open Learning catalog details' }));

    expect(await screen.findByText(/Turning it off also darkens/)).toBeTruthy();
    expect(screen.getByText('/learn/memory')).toBeTruthy();
    expect(screen.getByText(/advertised in sitemap.xml/)).toBeTruthy();
  });

  it('opens a flag from a click anywhere on its row, but not from its switch', async () => {
    renderWorkbench();
    const control = await screen.findByLabelText('Problem scenes');
    const scenes = control.closest('tr') as HTMLElement;
    fireEvent.click(control);
    expect(screen.queryByRole('dialog')).toBeNull();

    const catalog = screen.getByLabelText('Learning catalog').closest('tr') as HTMLElement;
    fireEvent.click(catalog.querySelector('th[scope="row"]')!);
    expect(await screen.findByText(/Turning it off also darkens/)).toBeTruthy();
    expect(catalog.getAttribute('aria-current')).toBe('true');
    expect(scenes.getAttribute('aria-current')).toBeNull();
  });

  it('opens a flag from the keyboard on its focused row', async () => {
    renderWorkbench();
    const catalog = (await screen.findByLabelText('Learning catalog')).closest('tr') as HTMLElement;
    expect(catalog.tabIndex).toBe(0);
    fireEvent.keyDown(catalog, { key: 'Enter' });
    expect(await screen.findByText(/Turning it off also darkens/)).toBeTruthy();
  });

  it('arms the navigation guard at module level, not per panel', async () => {
    renderWorkbench();
    await stage('Mind maps');
    expect(hasAdminUnsavedChanges(testRuntime)).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /Discard/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Discard staged changes' }));
    await waitFor(() => expect(hasAdminUnsavedChanges(testRuntime)).toBe(false));
  });

  it('stages a whole group off without touching an unavailable capability', async () => {
    renderWorkbench();
    await screen.findByLabelText('Trusted-run attestation');
    fireEvent.click(screen.getAllByRole('button', { name: 'Stage group off' })[0]!);

    // `learn` is the only Core flag; the derived platform flag is in another group
    // and is unavailable, so no draft may exist for it.
    typeReason('Full product pause');
    await publish();
    await waitFor(() => expect(vi.mocked(patchAdminFeatureFlags)).toHaveBeenCalled());
    expect(changesOf().map((change) => change.key)).toEqual(['learn']);
  });

  it('disables only the group rows the filter is actually showing', async () => {
    // mind_maps ships on, so the `beforeEach` snapshot already has it enabled
    // and staging the filtered group off below is a real change rather than a
    // no-op the workbench silently drops.
    renderWorkbench();
    await screen.findByLabelText('Problem scenes');
    fireEvent.change(screen.getByLabelText('Search feature flags'), {
      target: { value: 'mind' },
    });

    // The header, its count and its rows are all the filtered set, so the button
    // beside them must act on that set — staging flags the operator cannot see
    // put changes in the batch they had no way to review.
    fireEvent.click(screen.getAllByRole('button', { name: 'Stage group off' })[0]!);
    fireEvent.change(screen.getByLabelText('Search feature flags'), { target: { value: '' } });
    typeReason('Mind map data refresh');
    await publish();

    await waitFor(() => expect(vi.mocked(patchAdminFeatureFlags)).toHaveBeenCalled());
    expect(changesOf().map((change) => change.key)).toEqual(['mind_maps']);
  });

  it('does not leave an alert behind after a successful publish', async () => {
    renderWorkbench();
    await stage('Mind maps');
    typeReason('Mind map data refresh');
    await publish();

    await waitFor(() => expect(vi.mocked(patchAdminFeatureFlags)).toHaveBeenCalled());
    await waitFor(() =>
      expect(screen.queryByText('Nothing staged', { exact: false })).toBeTruthy(),
    );
    expect(screen.queryAllByRole('alert').map((node) => node.textContent)).not.toContain(
      'Published',
    );
  });

  it('reloads the change history after a successful publish', async () => {
    renderWorkbench();
    await stage('Mind maps');
    typeReason('Mind map data refresh');
    await publish();

    await waitFor(() => expect(vi.mocked(fetchFlagHistory).mock.calls.length).toBeGreaterThan(1));
    expect(mockRefreshSiteConfig).toHaveBeenCalled();
  });

  it('does not describe a failed history read as an empty audit trail and can retry it', async () => {
    vi.mocked(fetchFlagHistory)
      .mockResolvedValueOnce({ ok: false, error: 'Audit history is offline' })
      .mockResolvedValueOnce({ ok: true, data: { rows: [], total: 0 } });
    renderWorkbench();

    await screen.findByText('Audit history is offline');
    expect(screen.queryByText('No flag changes recorded yet.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => expect(screen.getByText('No flag changes recorded yet.')).toBeTruthy());
    expect(fetchFlagHistory).toHaveBeenCalledTimes(2);
  });

  it('retries the failed history page while keeping the last successful page label truthful', async () => {
    const firstPage = {
      id: 1,
      actor_email: 'ops@example.test',
      actor_role: 'admin',
      action: 'config_change',
      resource: 'feature_flags',
      record_id: 'scenes',
      summary: 'First page flag change',
      ip: null,
      created_at: '2026-08-21T09:00:00Z',
    };
    const secondPage = { ...firstPage, id: 2, summary: 'Second page flag change' };
    vi.mocked(fetchFlagHistory)
      .mockResolvedValueOnce({ ok: true, data: { rows: [firstPage], total: 50 } })
      .mockResolvedValueOnce({ ok: false, error: 'Next page unavailable' })
      .mockResolvedValueOnce({ ok: true, data: { rows: [secondPage], total: 50 } });
    renderWorkbench();

    await screen.findByText('First page flag change');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('Next page unavailable');
    expect(screen.getByText(/1–25 of 50/)).toBeTruthy();
    expect(screen.getByText('First page flag change')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await screen.findByText('Second page flag change');
    expect(fetchFlagHistory).toHaveBeenNthCalledWith(2, 25, 25);
    expect(fetchFlagHistory).toHaveBeenNthCalledWith(3, 25, 25);
  });

  it('shows recorded flag changes with who made them', async () => {
    vi.mocked(fetchFlagHistory).mockResolvedValue({
      ok: true,
      data: {
        rows: [
          {
            id: 1,
            actor_email: 'ops@example.test',
            actor_role: 'admin',
            action: 'config_change',
            resource: 'feature_flags',
            record_id: 'scenes',
            summary: 'Changed feature flags: scenes — incident',
            ip: null,
            created_at: '2026-08-21T09:00:00Z',
          },
        ],
        total: 1,
      },
    });
    renderWorkbench();

    expect(await screen.findByText('Changed feature flags: scenes — incident')).toBeTruthy();
    expect(screen.getByText(/ops@example.test/)).toBeTruthy();
  });

  it('retries a failed load instead of stranding every panel', async () => {
    vi.mocked(fetchAdminFeatureFlags).mockResolvedValueOnce({
      ok: false,
      status: 500,
      error: 'flags 500',
    });
    renderWorkbench();

    expect((await screen.findAllByText('flags 500')).length).toBeGreaterThan(0);
    serveFlagSnapshot(makeFlagSnapshot());
    fireEvent.click(screen.getAllByRole('button', { name: 'Retry' })[0]!);
    expect(await screen.findByLabelText('Problem scenes')).toBeTruthy();
  });

  describe('revert from history', () => {
    const historyRow = (id: number) => ({
      id,
      actor_email: 'ops@example.test',
      actor_role: 'admin',
      action: 'config_change',
      resource: 'feature_flags',
      record_id: 'scenes',
      summary: `Changed feature flags: scenes — incident ${id}`,
      ip: null,
      created_at: '2026-08-21T09:00:00Z',
    });

    beforeEach(() => {
      vi.mocked(fetchFlagHistory).mockResolvedValue({
        ok: true,
        data: { rows: [historyRow(7)], total: 1 },
      });
      vi.mocked(fetchFlagHistoryEntry).mockResolvedValue({
        ok: true,
        data: { id: 7, before: [{ key: 'scenes', enabled: true, overridden: false }] },
      });
    });

    const findRevert = async (id = 7) =>
      (await screen.findByRole('button', { name: `Revert change #${id}` })) as HTMLButtonElement;

    it('opens a history entry in the details sidebar with Revert beside it', async () => {
      render(
        <MemoryRouter>
          <ToastProvider>
            <AdminDetailHost resetKey="t">
              <FlagsWorkbench />
            </AdminDetailHost>
          </ToastProvider>
        </MemoryRouter>,
      );
      const table = await screen.findByRole('table', { name: 'Feature flag change history' });
      fireEvent.click(within(table).getByRole('row', { name: /incident 7/ }));
      const sidebar = await screen.findByTestId('admin-detail-sidebar');
      expect(
        within(sidebar).getByRole('heading', {
          name: 'Changed feature flags: scenes — incident 7',
        }),
      ).toBeTruthy();
      expect(within(sidebar).getByText('ops@example.test')).toBeTruthy();
      expect(within(sidebar).getByRole('button', { name: 'Revert change #7' })).toBeTruthy();
    });

    it('reads no snapshot until the operator reaches for Revert', async () => {
      renderWorkbench();
      await findRevert();
      expect(screen.getByRole('columnheader', { name: 'Revert' })).toBeTruthy();
      await screen.findByLabelText('Problem scenes');
      expect(vi.mocked(fetchFlagHistoryEntry)).not.toHaveBeenCalled();
    });

    it('stages the previous value into the batch with an editable, pre-filled reason', async () => {
      serveFlagSnapshot(
        makeFlagSnapshot({ scenes: { enabled: false, overridden: true, version: 2 } }),
      );
      renderWorkbench();
      const revert = await findRevert();
      expect(revert.disabled).toBe(false);
      // The first click reads the snapshot and stages in one go.
      fireEvent.click(revert);
      await waitFor(() =>
        expect((screen.getByLabelText('Reason') as HTMLTextAreaElement).value).toBe(
          'Revert change #7',
        ),
      );
      expect(vi.mocked(fetchFlagHistoryEntry)).toHaveBeenCalledTimes(1);
      typeReason('Revert change #7 after the scene fix shipped');
      await publish();
      await waitFor(() => expect(vi.mocked(patchAdminFeatureFlags)).toHaveBeenCalled());
      expect(changesOf()).toEqual([{ key: 'scenes', expectedVersion: 2, reset: true }]);
      expect(reasonOf()).toBe('Revert change #7 after the scene fix shipped');
    });

    it('says when a later change to the same flag is undone too', async () => {
      vi.mocked(fetchFlagHistory).mockResolvedValue({
        ok: true,
        data: { rows: [historyRow(9), historyRow(7)], total: 2 },
      });
      serveFlagSnapshot(
        makeFlagSnapshot({ scenes: { enabled: false, overridden: true, version: 3 } }),
      );
      renderWorkbench();
      fireEvent.click(await findRevert(7));
      expect(await screen.findByText(/also undoes change #9/)).toBeTruthy();
      expect(screen.getAllByText('Reverts #7 · also undoes #9').length).toBeGreaterThan(0);
    });

    it('is disabled after a hover finds the flag already back at its previous value', async () => {
      serveFlagSnapshot(makeFlagSnapshot({ scenes: { overridden: false, version: 3 } }));
      renderWorkbench();
      const revert = await findRevert();
      fireEvent.focus(revert);
      await waitFor(() => expect(revert.title).toMatch(/already at its previous value/));
      expect(revert.disabled).toBe(true);
    });

    it('retries a failed snapshot read on the next click instead of locking Revert', async () => {
      vi.mocked(fetchFlagHistoryEntry).mockResolvedValueOnce({
        ok: false,
        error: 'Network down',
        transient: true,
      });
      serveFlagSnapshot(
        makeFlagSnapshot({ scenes: { enabled: false, overridden: true, version: 2 } }),
      );
      renderWorkbench();
      const revert = await findRevert();
      fireEvent.focus(revert);
      await waitFor(() => expect(revert.title).toBe('Network down — click to try again'));
      expect(revert.disabled).toBe(false);
      fireEvent.click(revert);
      await waitFor(() =>
        expect((screen.getByLabelText('Reason') as HTMLTextAreaElement).value).toBe(
          'Revert change #7',
        ),
      );
      expect(vi.mocked(fetchFlagHistoryEntry)).toHaveBeenCalledTimes(2);
    });

    it('keeps Revert locked when the entry itself is missing, without re-reading it', async () => {
      vi.mocked(fetchFlagHistoryEntry).mockResolvedValue({
        ok: false,
        error: 'audit entry not found',
        transient: false,
      });
      serveFlagSnapshot(
        makeFlagSnapshot({ scenes: { enabled: false, overridden: true, version: 2 } }),
      );
      renderWorkbench();
      const revert = await findRevert();
      fireEvent.focus(revert);
      await waitFor(() => expect(revert.title).toBe('audit entry not found'));
      expect(revert.disabled).toBe(true);
      fireEvent.focus(revert);
      expect(vi.mocked(fetchFlagHistoryEntry)).toHaveBeenCalledTimes(1);
    });

    it('names a change that recorded no snapshot instead of calling it a no-op', async () => {
      vi.mocked(fetchFlagHistoryEntry).mockResolvedValue({ ok: true, data: { id: 7, before: [] } });
      renderWorkbench();
      const revert = await findRevert();
      fireEvent.focus(revert);
      await waitFor(() => expect(revert.title).toBe('No snapshot recorded for this change.'));
      expect(revert.disabled).toBe(true);
    });

    it('is disabled for a view-only Flags grant and never reads the snapshot', async () => {
      authState.profile = {
        id: 'viewer',
        is_admin: true,
        admin_role: 'admin',
        admin_modules: { flags: 'view' },
      };
      try {
        serveFlagSnapshot(
          makeFlagSnapshot({ scenes: { enabled: false, overridden: true, version: 2 } }),
        );
        renderWorkbench();
        const revert = await findRevert();
        expect(revert.title).toMatch(/manage access/);
        expect(revert.disabled).toBe(true);
        fireEvent.focus(revert);
        expect(vi.mocked(fetchFlagHistoryEntry)).not.toHaveBeenCalled();
      } finally {
        authState.profile = {
          id: 'owner-1',
          email: 'admin@linearbits.com',
          is_admin: true,
          admin_role: 'owner',
        };
      }
    });
  });
});
