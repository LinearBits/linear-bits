/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminDetailHost } from '@admin/shell/detail/AdminDetailHost';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { TemplatesWorkbench } from './TemplatesWorkbench';
import {
  fetchMailPreview,
  fetchMailRegistry,
  sendMailTest,
  type MailRegistrySnapshot,
} from './templatesApi';

const auth = vi.hoisted(() => ({
  profile: {
    id: 'owner',
    email: 'admin@linearbits.com',
    is_admin: true,
    admin_role: 'owner',
  } as Record<string, unknown>,
}));

vi.mock('@admin/shell/adminAuth', () => ({
  useAuth: () => ({ profile: auth.profile }),
}));

// Partial: the module also exports the PLAINTEXT_TEMPLATE_ID sentinel the row
// builder compares against, and replacing the whole module left it undefined —
// which quietly turned every templated message into a plaintext one.
vi.mock('./templatesApi', async () => {
  const actual = await vi.importActual<typeof import('./templatesApi')>('./templatesApi');
  return {
    ...actual,
    fetchMailRegistry: vi.fn(),
    fetchMailPreview: vi.fn(),
    sendMailTest: vi.fn(),
  };
});

const snapshot: MailRegistrySnapshot = {
  templates: [
    {
      id: 'password_reset',
      name: 'Password reset',
      category: 'security',
      description: 'The reset link sent when someone asks to recover their account.',
      dataType: 'mail.PasswordResetData',
      sourcePath: 'shared/mail/templates.go',
      variables: [
        { name: 'ResetURL', type: 'string', description: 'One-time reset link.', required: true },
        { name: 'UserName', type: 'string', description: 'Display name for the greeting.' },
      ],
    },
  ],
  messages: [
    {
      id: 'password_reset',
      name: 'Reset your password',
      category: 'security',
      templateId: 'password_reset',
      audience: 'customer',
      trigger: 'Someone asks to recover an account.',
      subject: 'Reset your password',
      sourcePath: 'internal/domains/identity/auth/password_reset.go',
      notes: 'The only mail carrying a credential-bearing link.',
    },
    {
      id: 'welcome',
      name: 'Welcome mail',
      category: 'account',
      templateId: 'notification',
      audience: 'customer',
      trigger: 'First successful sign-up with an email address.',
      subject: 'Welcome to LinearBits',
      sourcePath: 'internal/domains/identity/auth/signup.go',
      notes: 'Best-effort: a send failure never fails the sign-up.',
    },
  ],
  delivery: {
    configured: true,
    provider: 'resend',
    from: 'hello@linearbits.com',
    contactTo: 'ops@linearbits.com',
    appBaseUrl: 'https://linearbits.com',
  },
};

const panel = (name: string) => within(screen.getByRole('region', { name }));
const registry = () => panel('Registry');
const details = () => panel('Details');
const preview = () => panel('Preview');
const delivery = () => panel('Delivery');
const health = () => panel('Registry health');
const openFilters = () => {
  fireEvent.click(registry().getByRole('button', { name: /^Filters/ }));
  return within(screen.getByRole('dialog', { name: 'Template filters' }));
};

/**
 * The search box appears only once the panels are past their loading branch, so
 * it is the "module is up" signal every scenario shares — including the
 * API-failure one, where the registry still lists what this build compiles in.
 * Row names cannot serve: a row renders its name and its subject as separate
 * nodes, and for a message those are often the same string.
 */
const waitForLoad = async () => {
  const search = await screen.findByRole('searchbox', { name: 'Search templates' });
  // Loading ending is not the module being ready. The auto-select effect commits
  // a tick later, and until it does the details and preview panels are still
  // showing their empty states — so an assertion here could race the commit and
  // fail only under parallel load, which is exactly what it did.
  await waitFor(() =>
    expect(screen.getByRole('region', { name: 'Details' }).querySelector('h3')).not.toBeNull(),
  );
  return search;
};

function renderWorkbench() {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <TemplatesWorkbench />
      </ToastProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  // mockReset before re-arming. vitest.config.ts sets clearMocks globally, but
  // clearing only wipes the call log — several tests below queue behaviour with
  // mockResolvedValueOnce / mockImplementationOnce, and an unconsumed `Once`
  // would survive into whichever test ran next. Resetting these two by hand
  // drains those queues; a blanket vi.resetAllMocks() would instead strip the
  // module-mock implementations and take every test in the file down with it.
  vi.mocked(fetchMailRegistry).mockReset();
  vi.mocked(fetchMailPreview).mockReset();
  vi.mocked(sendMailTest).mockReset();
  vi.mocked(fetchMailRegistry).mockResolvedValue({ ok: true, status: 200, data: snapshot });
  vi.mocked(fetchMailPreview).mockResolvedValue({
    ok: true,
    status: 200,
    data: {
      id: 'password_reset',
      html: '<!DOCTYPE html><html><body>Reset your password</body></html>',
    },
  });
});

afterEach(cleanup);

describe('TemplatesWorkbench', () => {
  it('lists email messages, email templates, and in-app templates together', async () => {
    renderWorkbench();
    await waitForLoad();
    expect(registry().getByRole('heading', { name: 'Email messages · 2' })).toBeTruthy();
    expect(registry().getByRole('heading', { name: 'Email templates · 1' })).toBeTruthy();
    expect(registry().getByRole('heading', { name: /^In-app templates · \d+$/ })).toBeTruthy();
    expect(registry().getByText('Practice plan templates')).toBeTruthy();
  });

  it('presents the registry as a semantic, selectable table', async () => {
    renderWorkbench();
    await waitForLoad();
    expect(registry().getByRole('group', { name: 'Template registry' })).toBeTruthy();
    const table = registry().getByRole('table', { name: 'Email messages' });
    expect(within(table).getByRole('columnheader', { name: 'Template' })).toBeTruthy();
    expect(within(table).getByRole('columnheader', { name: 'Kind' })).toBeTruthy();
    expect(within(table).getByRole('columnheader', { name: 'Audience' })).toBeTruthy();

    const initial = registry().getByRole('button', { name: 'Preview Reset your password' });
    expect(initial.closest('tr')?.getAttribute('aria-selected')).toBe('true');
    fireEvent.click(registry().getByRole('button', { name: 'Preview Welcome mail' }));
    expect(
      registry()
        .getByRole('button', { name: 'Preview Welcome mail' })
        .closest('tr')
        ?.getAttribute('aria-selected'),
    ).toBe('true');
  });

  it('keeps the page and wide table safely scrollable at narrow widths', async () => {
    const { container } = renderWorkbench();
    await waitForLoad();
    expect(container.querySelector('.admin-templates-page')?.className).toContain(
      'admin-workbench-shell',
    );
    expect(registry().getByRole('region', { name: 'Templates table' }).className).toContain(
      'overflow-auto',
    );
    for (const table of registry().getAllByRole('table')) {
      expect(table.style.minWidth).toBe('42rem');
    }
    // One tab stop for the scrolling list, not one per group.
    expect(
      registry().getByRole('region', { name: 'Email messages' }).hasAttribute('tabindex'),
    ).toBe(false);
  });

  it('selects the first row on arrival so the preview is useful immediately', async () => {
    renderWorkbench();
    await waitFor(() => expect(vi.mocked(fetchMailPreview)).toHaveBeenCalled());
    expect(vi.mocked(fetchMailPreview).mock.calls[0]).toEqual(['message', 'password_reset']);
    expect(await preview().findByTitle('Reset your password preview')).toBeTruthy();
  });

  it('renders the preview in a fully sandboxed frame', async () => {
    renderWorkbench();
    await waitForLoad();
    const frame = (await preview().findByTitle('Reset your password preview')) as HTMLIFrameElement;
    // No allow-* token: the preview is a whole HTML document rendered inside an
    // authenticated admin session, so it is granted no permissions at all.
    expect(frame.getAttribute('sandbox')).toBe('');
    expect(frame.getAttribute('referrerpolicy')).toBe('no-referrer');
    expect(frame.getAttribute('srcdoc')).toContain('Reset your password');
  });

  it('shows a message its subject, trigger, and inherited variables', async () => {
    renderWorkbench();
    await waitForLoad();
    expect(details().getByText('Someone asks to recover an account.')).toBeTruthy();
    // Scoped to the ResetURL row: a bare getByText('required') passes even if
    // the badge renders against the wrong variable.
    const resetUrlRow = details().getByText('ResetURL').closest('li');
    expect(resetUrlRow).toBeTruthy();
    expect(within(resetUrlRow!).getByText('required')).toBeTruthy();
    expect(within(resetUrlRow!).getByText('string')).toBeTruthy();
    const userNameRow = details().getByText('UserName').closest('li');
    expect(within(userNameRow!).queryByText('required')).toBeNull();
    expect(details().getByText(/credential-bearing link/)).toBeTruthy();
  });

  it('searches across subjects and variables, in any word order', async () => {
    renderWorkbench();
    await waitForLoad();
    const search = screen.getByRole('searchbox', { name: 'Search templates' });

    fireEvent.change(search, { target: { value: 'reset password' } });
    expect(registry().queryByText('Welcome mail')).toBeNull();
    expect(registry().getAllByText('Reset your password').length).toBeGreaterThan(0);

    fireEvent.change(search, { target: { value: 'reseturl' } });
    expect(registry().getByText('Password reset')).toBeTruthy();
  });

  it('offers a way out of a search that matches nothing', async () => {
    renderWorkbench();
    await waitForLoad();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search templates' }), {
      target: { value: 'zzzz' },
    });
    expect(registry().getByText('No template matches this search or filter.')).toBeTruthy();
    fireEvent.click(registry().getByRole('button', { name: 'Clear search and filters' }));
    expect(registry().getAllByText('Reset your password').length).toBeGreaterThan(0);
  });

  it('filters to one kind at a time', async () => {
    renderWorkbench();
    await waitForLoad();
    fireEvent.click(
      openFilters().getByRole('button', { name: 'In-app templates', pressed: false }),
    );
    expect(registry().queryByText('Welcome mail')).toBeNull();
    expect(registry().getByText('Interview rubric templates')).toBeTruthy();
  });

  it('filters by audience, the dimension that separates customer mail from our own', async () => {
    renderWorkbench();
    await waitForLoad();
    fireEvent.change(openFilters().getByRole('combobox', { name: 'Filter by audience' }), {
      target: { value: 'interviewer' },
    });
    expect(registry().queryByText('Welcome mail')).toBeNull();
    expect(registry().getByText('Interview rubric templates')).toBeTruthy();
  });

  it('returns focus to the filters trigger when the popover closes with Escape', async () => {
    renderWorkbench();
    await waitForLoad();
    const trigger = registry().getByRole('button', { name: /^Filters/ });
    const filters = openFilters();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    fireEvent.keyDown(filters.getByRole('button', { name: 'Every kind' }), { key: 'Escape' });
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Template filters' })).toBeNull(),
    );
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it('offers keyboard-operable row actions without losing the selected workspace', async () => {
    renderWorkbench();
    await waitForLoad();
    fireEvent.click(
      registry().getByRole('button', { name: 'Actions for Practice plan templates' }),
    );
    const menu = screen.getByRole('menu', { name: 'Actions for Practice plan templates' });
    expect(within(menu).getAllByRole('menuitem')).toHaveLength(2);
    fireEvent.keyDown(menu, { key: 'End' });
    expect(document.activeElement?.textContent).toContain('Open editor');
    fireEvent.keyDown(menu, { key: 'Home' });
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'View template' }));
    await waitFor(() => expect(details().getByText(/Practice plan templates/)).toBeTruthy());
    expect(screen.queryByRole('menu', { name: 'Actions for Practice plan templates' })).toBeNull();
  });

  // The registry list is the only panel that survives a mail-API failure, so it
  // has to say out loud that it is showing less than the whole system.
  it('says the list is partial when the mail half failed', async () => {
    vi.mocked(fetchMailRegistry).mockResolvedValue({ ok: false, status: 503, error: 'API down' });
    renderWorkbench();
    await waitForLoad();
    expect(registry().getByText(/only the \d+ in-app/)).toBeTruthy();
    expect(registry().getByText(/templates in this build\./)).toBeTruthy();
    expect(registry().queryByText(/across email and the app/)).toBeNull();
  });

  it('does not offer a jump to a template this API did not return', async () => {
    renderWorkbench();
    await waitForLoad();
    // The `welcome` message names templateId 'notification', which the fixture
    // snapshot deliberately does not carry.
    fireEvent.click(registry().getByText('Welcome mail'));
    expect(details().queryByRole('button', { name: /Open the notification template/ })).toBeNull();
    expect(details().getByText(/which this/)).toBeTruthy();
  });

  it('keeps focus inside the console when a cross-panel jump removes its own button', async () => {
    renderWorkbench();
    await waitForLoad();
    fireEvent.click(details().getByRole('button', { name: /Open the password_reset template/ }));
    await waitFor(() => expect(details().getByText(/mail\.PasswordResetData/)).toBeTruthy());
    await waitFor(() => expect(document.activeElement?.textContent).toBe('Password reset'));
  });

  it('returns focus to the search box after clearing an empty search', async () => {
    renderWorkbench();
    await waitForLoad();
    const search = screen.getByRole('searchbox', { name: 'Search templates' });
    fireEvent.change(search, { target: { value: 'zzzz' } });
    fireEvent.click(registry().getByRole('button', { name: 'Clear search and filters' }));
    expect(document.activeElement).toBe(search);
  });

  // Multiple panels rendering the same node must not make a screen reader read
  // the same sentence repeatedly.
  it('announces a failure from exactly one panel', async () => {
    vi.mocked(fetchMailRegistry).mockResolvedValue({ ok: false, status: 503, error: 'API down' });
    renderWorkbench();
    await waitForLoad();
    // Document-wide, not per panel: the page keeps every workspace visible, so
    // a second alert for the same outage would be announced. Scoping the
    // assertion to one panel would let that regression through.
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(delivery().getAllByRole('alert')).toHaveLength(1);
    // The registry still says the list is partial — visibly, without a second
    // announcement.
    expect(registry().getByText(/only the \d+ in-app/)).toBeTruthy();
  });

  it('reports how delivery is configured on this deploy', async () => {
    renderWorkbench();
    await waitForLoad();
    expect(delivery().getByText('Outbound email is live via resend')).toBeTruthy();
    expect(delivery().getByText('hello@linearbits.com')).toBeTruthy();
    expect(delivery().getByText('ops@linearbits.com')).toBeTruthy();
  });

  // A registry that lists a dozen messages while delivery is off is telling the
  // operator something false by omission.
  it('says plainly when no message can reach anyone', async () => {
    vi.mocked(fetchMailRegistry).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        ...snapshot,
        delivery: { ...snapshot.delivery, configured: false, provider: 'none' },
      },
    });
    renderWorkbench();
    await waitForLoad();
    expect(delivery().getByText('Outbound email is not configured')).toBeTruthy();
    expect(health().getByText(/can reach anyone on this deploy/)).toBeTruthy();
  });

  it('flags a template no message renders', async () => {
    vi.mocked(fetchMailRegistry).mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...snapshot, messages: [] },
    });
    renderWorkbench();
    await waitForLoad();
    expect(health().getByText('Password reset is not used by any message')).toBeTruthy();
  });

  it('opens a health note in the details sidebar and jumps to its template', async () => {
    vi.mocked(fetchMailRegistry).mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...snapshot, messages: [] },
    });
    render(
      <MemoryRouter>
        <ToastProvider>
          <AdminDetailHost resetKey="t">
            <TemplatesWorkbench />
          </AdminDetailHost>
        </ToastProvider>
      </MemoryRouter>,
    );
    await waitForLoad();

    fireEvent.click(health().getByText('Password reset is not used by any message'));
    const sidebar = await screen.findByRole('complementary', {
      name: 'Password reset is not used by any message',
    });
    expect(within(sidebar).getByText(/nothing in this service renders it/)).toBeTruthy();
    fireEvent.click(within(sidebar).getByRole('button', { name: 'Show the template' }));
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 2, name: 'Password reset' })).toBeTruthy(),
    );
  });

  it('summarises the registry in metric cards', async () => {
    renderWorkbench();
    await waitForLoad();
    expect(screen.getByText('Outbound mail')).toBeTruthy();
    expect(screen.getByText('Health notes')).toBeTruthy();
    expect(
      screen.getByRole('img', { name: /Messages rendered through a template: \d+%/ }),
    ).toBeTruthy();
  });

  it('keeps the in-app half usable when the mail API fails', async () => {
    vi.mocked(fetchMailRegistry).mockResolvedValue({ ok: false, status: 503, error: 'API down' });
    renderWorkbench();
    await waitForLoad();
    expect(delivery().getByText('API down')).toBeTruthy();
    // The registry panel still lists what this build compiles in.
    expect(registry().getByText('Practice plan templates')).toBeTruthy();
    expect(vi.mocked(fetchMailPreview)).not.toHaveBeenCalled();
  });

  it('retries the registry from the failure state', async () => {
    vi.mocked(fetchMailRegistry).mockResolvedValueOnce({
      ok: false,
      status: 503,
      error: 'API down',
    });
    renderWorkbench();
    await waitForLoad();
    fireEvent.click(delivery().getByRole('button', { name: /Try again/ }));
    await waitFor(() =>
      expect(delivery().getByText('Outbound email is live via resend')).toBeTruthy(),
    );
  });

  it('surfaces a preview that failed to render, and retries it', async () => {
    vi.mocked(fetchMailPreview).mockResolvedValueOnce({
      ok: false,
      status: 500,
      error: 'render failed',
    });
    renderWorkbench();
    await waitForLoad();
    await waitFor(() => expect(preview().getByText('render failed')).toBeTruthy());
    fireEvent.click(preview().getByRole('button', { name: /Try again/ }));
    expect(await preview().findByTitle('Reset your password preview')).toBeTruthy();
  });

  it('does not offer an editor for compiled memory-scene starters', async () => {
    renderWorkbench();
    await waitForLoad();
    expect(
      registry().queryByRole('button', { name: 'Actions for Memory scene starters' }),
    ).toBeNull();
    fireEvent.click(registry().getByRole('button', { name: 'Preview Memory scene starters' }));
    await waitFor(() => expect(details().getByText(/Memory scene starters/)).toBeTruthy());
    expect(screen.queryByRole('link', { name: 'Open the editor' })).toBeNull();
  });

  // Every editor link lands in Content Studio; a viewer the route guard would
  // turn away from it gets no link to click.
  it('hides the editor handoff from operators who cannot open Content Studio', async () => {
    auth.profile = {
      id: 'support',
      email: 'support@linearbits.com',
      is_admin: false,
      admin_role: 'support',
    };
    try {
      renderWorkbench();
      await waitForLoad();
      expect(
        registry().queryByRole('button', { name: 'Actions for Practice plan templates' }),
      ).toBeNull();
      fireEvent.click(registry().getByText('Practice plan templates'));
      await waitFor(() => expect(details().getByText(/Practice plan templates/)).toBeTruthy());
      expect(screen.queryByRole('link', { name: /Open the editor/ })).toBeNull();
    } finally {
      auth.profile = {
        id: 'owner',
        email: 'admin@linearbits.com',
        is_admin: true,
        admin_role: 'owner',
      };
    }
  });

  it('explains why an in-app group has no rendered form', async () => {
    renderWorkbench();
    await waitForLoad();
    fireEvent.click(registry().getByText('Interview rubric templates'));
    expect(preview().getByText(/no rendered form/)).toBeTruthy();
    expect(preview().getByText(/not a render of a template/)).toBeTruthy();
    expect(preview().getAllByText('balanced').length).toBeGreaterThan(0);
  });

  // The registry list scrolls, and the details/preview panels can move the
  // selection, so the selected row has to be brought into view or the console
  // silently disagrees with itself about what is selected. This lives as a test
  // because the first attempt passed a `ref` prop to a function component —
  // React 18 swallows that — and the scroll was dead code nothing noticed.
  it('scrolls the selected row into view without warning about refs', async () => {
    const scrolled: Element[] = [];
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
      scrolled.push(this);
    };
    const errors: string[] = [];
    const spy = vi.spyOn(console, 'error').mockImplementation((...args) => {
      errors.push(String(args[0]));
    });
    try {
      renderWorkbench();
      await waitForLoad();
      await waitFor(() => expect(scrolled.length).toBeGreaterThan(0));
      expect(scrolled.some((node) => node.textContent?.includes('Reset your password'))).toBe(true);
      expect(errors.filter((message) => /ref/i.test(message))).toEqual([]);
    } finally {
      spy.mockRestore();
      Element.prototype.scrollIntoView = original;
    }
  });

  it('walks from a message to the template it renders through', async () => {
    renderWorkbench();
    await waitForLoad();
    fireEvent.click(details().getByRole('button', { name: /Open the password_reset template/ }));
    await waitFor(() => expect(details().getByText(/mail\.PasswordResetData/)).toBeTruthy());
    expect(vi.mocked(fetchMailPreview).mock.calls.at(-1)).toEqual(['template', 'password_reset']);
  });

  it('walks from a template back to a message that uses it', async () => {
    renderWorkbench();
    await waitForLoad();
    fireEvent.click(registry().getByText('Password reset'));
    fireEvent.click(await details().findByRole('button', { name: 'password_reset' }));
    await waitFor(() =>
      expect(details().getByText('Someone asks to recover an account.')).toBeTruthy(),
    );
  });

  // A preview in flight when a refresh lands belongs to the previous catalog.
  // It used to write its pre-refresh HTML back into the freshly cleared slot,
  // and because the slot was then populated nothing ever corrected it — the
  // operator read the old deploy's copy of an email with nothing to say so.
  it('never lets a preview that outlives its catalog become the shown render', async () => {
    let releaseFirst: (() => void) | undefined;
    vi.mocked(fetchMailPreview)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            releaseFirst = () =>
              resolve({ ok: true, status: 200, data: { id: 'password_reset', html: 'STALE' } });
          }),
      )
      .mockResolvedValue({
        ok: true,
        status: 200,
        data: { id: 'password_reset', html: 'FRESH' },
      });

    renderWorkbench();
    await waitForLoad();
    await waitFor(() => expect(vi.mocked(fetchMailPreview)).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(vi.mocked(fetchMailRegistry)).toHaveBeenCalledTimes(2));
    // Wait for the post-refresh fetch to be ISSUED before releasing the stale
    // one. Releasing earlier would let plain microtask ordering decide the
    // winner, and the test could then pass against the very bug it pins.
    await waitFor(() => expect(vi.mocked(fetchMailPreview)).toHaveBeenCalledTimes(2));

    // The pre-refresh request now answers, after the catalog moved on.
    releaseFirst?.();

    const frame = (await preview().findByTitle('Reset your password preview')) as HTMLIFrameElement;
    await waitFor(() => expect(frame.getAttribute('srcdoc')).toBe('FRESH'));
    expect(preview().queryByTitle('Reset your password preview')?.getAttribute('srcdoc')).not.toBe(
      'STALE',
    );
  });

  // Refresh is deliberately always enabled, which means a blip on a manual
  // refresh must not cost the operator the list they were reading.
  it('keeps the last good registry when a refresh fails', async () => {
    renderWorkbench();
    await waitForLoad();
    expect(registry().getAllByText('Reset your password').length).toBeGreaterThan(0);

    vi.mocked(fetchMailRegistry).mockResolvedValue({ ok: false, status: 503, error: 'API down' });
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));

    await waitFor(() => expect(registry().getByText(/did not refresh/)).toBeTruthy());
    expect(registry().getAllByText('Reset your password').length).toBeGreaterThan(0);
    expect(registry().queryByText(/only the \d+ in-app/)).toBeNull();
    expect(registry().getByText(/across email and the app/)).toBeTruthy();
  });

  it('re-reads the registry and drops stale previews on refresh', async () => {
    renderWorkbench();
    await waitForLoad();
    expect(vi.mocked(fetchMailRegistry)).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    // Two chained async hops — the reload resolves, which clears the preview
    // cache, which re-fires the preview effect. The default 1s window is enough
    // for this file alone and not enough when the whole admin suite runs in
    // parallel, which made this the one flaky test in the module.
    const settle = { timeout: 5000 };
    await waitFor(
      () => expect(vi.mocked(fetchMailRegistry).mock.calls.length, 'registry reload').toBe(2),
      settle,
    );
    await waitFor(
      () => expect(vi.mocked(fetchMailPreview).mock.calls.length, 'preview refetch').toBe(2),
      settle,
    );
  });

  it('keeps the workspace on screen while a refresh is in flight', async () => {
    renderWorkbench();
    await waitForLoad();
    vi.mocked(fetchMailRegistry).mockReturnValue(new Promise(() => {}));
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));

    // The old full-page spinner unmounted the list, its scroll and the preview.
    expect(screen.queryByText('Loading the template registry…')).toBeNull();
    expect(screen.getByRole('searchbox', { name: 'Search templates' })).toBeTruthy();
    expect(await preview().findByTitle('Reset your password preview')).toBeTruthy();
  });

  it('still explains the selected in-app group when the mail API fails', async () => {
    vi.mocked(fetchMailRegistry).mockResolvedValue({ ok: false, status: 503, error: 'API down' });
    renderWorkbench();
    await waitForLoad();
    // Only in-app rows exist, so one is selected; it needs no mail API at all.
    expect(preview().getByText(/has no rendered form/)).toBeTruthy();
    expect(preview().queryByText('Could not load the mail registry.')).toBeNull();
  });

  describe('send test to me', () => {
    const sendButton = async () => {
      await waitForLoad();
      await preview().findByTitle('Reset your password preview');
      return preview().getByRole('button', { name: 'Send test to me' }) as HTMLButtonElement;
    };

    it('confirms with the operator address and sends only the selected entry', async () => {
      vi.mocked(sendMailTest).mockResolvedValue({
        ok: true,
        status: 200,
        data: {
          id: 'password_reset',
          kind: 'message',
          to: 'admin@linearbits.com',
          subject: '[Test] Reset your password',
        },
      });
      renderWorkbench();
      fireEvent.click(await sendButton());
      const dialog = within(await screen.findByRole('dialog', { name: 'Send a test email?' }));
      fireEvent.click(dialog.getByRole('button', { name: 'Send to admin@linearbits.com' }));
      await waitFor(() =>
        expect(vi.mocked(sendMailTest)).toHaveBeenCalledWith('message', 'password_reset'),
      );
      expect(await screen.findByText('Test sent to admin@linearbits.com')).toBeTruthy();
    });

    it('keeps the confirm open with a refusal instead of closing as if it sent', async () => {
      vi.mocked(sendMailTest).mockResolvedValue({
        ok: false,
        status: 429,
        error: 'wait 12s before sending another test',
      });
      renderWorkbench();
      fireEvent.click(await sendButton());
      const dialog = within(await screen.findByRole('dialog', { name: 'Send a test email?' }));
      fireEvent.click(dialog.getByRole('button', { name: /^Send to / }));
      expect(
        await dialog.findByText('Slow down — wait 12s before sending another test'),
      ).toBeTruthy();
      expect(screen.getByRole('dialog', { name: 'Send a test email?' })).toBeTruthy();
    });

    it('is disabled with the reason when delivery is not configured', async () => {
      vi.mocked(fetchMailRegistry).mockResolvedValue({
        ok: true,
        status: 200,
        data: { ...snapshot, delivery: { ...snapshot.delivery, configured: false } },
      });
      renderWorkbench();
      const button = await sendButton();
      expect(button.disabled).toBe(true);
      expect(button.title).toMatch(/not configured/);
    });

    it('is disabled for a view-only Templates grant', async () => {
      auth.profile = {
        id: 'viewer',
        email: 'viewer@linearbits.com',
        is_admin: true,
        admin_role: 'admin',
        admin_modules: { templates: 'view' },
      };
      try {
        renderWorkbench();
        const button = await sendButton();
        expect(button.disabled).toBe(true);
        expect(button.title).toMatch(/manage access/);
      } finally {
        auth.profile = {
          id: 'owner',
          email: 'admin@linearbits.com',
          is_admin: true,
          admin_role: 'owner',
        };
      }
    });
  });
});
