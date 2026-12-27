// @vitest-environment happy-dom
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppHeaderProvider, useAppHeaderExtraNotificationHost } from '@/shell/AppHeaderContext';
import { NotificationCenter } from './NotificationCenter';
import * as api from '@/platform/api/notificationsApi';

vi.mock('@/platform/api/notificationsApi', () => ({
  fetchNotifications: vi.fn(),
  fetchNotificationSources: vi.fn(),
  markNotificationRead: vi.fn(),
  markAllNotificationsRead: vi.fn(),
  fetchNotificationPreferences: vi.fn(),
  upsertNotificationPreference: vi.fn(),
}));

describe('NotificationCenter', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.fetchNotifications).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        unreadCount: 1,
        total: 1,
        notifications: [
          {
            id: 'notif-1',
            tenantId: '00000000-0000-4000-8000-000000000001',
            profileId: 'p1',
            sourceModule: 'learn',
            eventType: 'credential.issued',
            title: 'Verifiable credential issued',
            message: 'Synced to Acme HR compliance.',
            isRead: false,
            actionUrl: '/credentials',
            createdAt: new Date().toISOString(),
          },
        ],
      },
    });
    vi.mocked(api.markNotificationRead).mockResolvedValue({
      ok: true,
      status: 200,
      data: { ok: true, unreadCount: 0 },
    });
    vi.mocked(api.markAllNotificationsRead).mockResolvedValue({
      ok: true,
      status: 200,
      data: { ok: true, updated: 1, unreadCount: 0 },
    });
    vi.mocked(api.fetchNotificationPreferences).mockResolvedValue({
      ok: true,
      status: 200,
      data: [],
    });
    vi.mocked(api.upsertNotificationPreference).mockResolvedValue({
      ok: true,
      status: 200,
      data: [],
    });
    vi.mocked(api.fetchNotificationSources).mockResolvedValue({
      ok: true,
      status: 200,
      data: [],
    });
  });

  it('shows unread badge, opens inbox, marks read, and navigates on click', async () => {
    const onNavigate = vi.fn();
    render(<NotificationCenter onNavigate={onNavigate} pollBadge />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Notifications \(1 unread\)/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Notifications \(1 unread\)/i }));

    await waitFor(() => {
      expect(screen.getByText('Verifiable credential issued')).toBeTruthy();
    });

    fireEvent.click(screen.getByText('Verifiable credential issued'));

    await waitFor(() => {
      expect(api.markNotificationRead).toHaveBeenCalledWith('notif-1');
      expect(onNavigate).toHaveBeenCalledWith('/credentials');
    });
  });

  it('opens the link at once, without waiting for the read to be saved', async () => {
    vi.mocked(api.markNotificationRead).mockReturnValueOnce(new Promise(() => {}));
    const onNavigate = vi.fn();
    render(<NotificationCenter onNavigate={onNavigate} />);
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    fireEvent.click(await screen.findByText('Verifiable credential issued'));
    expect(onNavigate).toHaveBeenCalledExactlyOnceWith('/credentials');
    expect(api.markNotificationRead).toHaveBeenCalledWith('notif-1');
    expect(screen.queryByRole('dialog', { name: 'Notification center' })).toBeNull();
  });

  it('realigns to the right edge when the inbox expands beyond its previous phone width', async () => {
    vi.stubGlobal('visualViewport', undefined);
    vi.stubGlobal('innerWidth', 320);
    try {
      render(<NotificationCenter onNavigate={vi.fn()} />);
      const bell = screen.getByRole('button', { name: 'Notifications' });
      vi.spyOn(bell, 'getBoundingClientRect').mockImplementation(
        () => new DOMRect(window.innerWidth - 40, 0, 32, 32),
      );
      fireEvent.click(bell);
      const panel = screen.getByRole<HTMLElement>('dialog', { name: 'Notification center' });
      expect(panel.style.width).toBe('296px');
      vi.stubGlobal('innerWidth', 1040);
      fireEvent(window, new Event('resize'));
      await waitFor(() => expect(panel.style.width).toBe('400px'));
      expect(parseFloat(panel.style.left) + parseFloat(panel.style.width)).toBe(1028);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('supports marking all notifications read', async () => {
    render(<NotificationCenter onNavigate={vi.fn()} pollBadge />);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Notifications \(1 unread\)/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Notifications \(1 unread\)/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Mark all read/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Mark all read/i }));
    await waitFor(() => {
      expect(api.markAllNotificationsRead).toHaveBeenCalledWith('all');
    });
  });

  it('takes focus when opened and returns it to the bell on Escape from preferences', async () => {
    render(<NotificationCenter onNavigate={vi.fn()} />);
    const bell = screen.getByRole('button', { name: 'Notifications' });
    fireEvent.click(bell);
    const panel = screen.getByRole('dialog', { name: 'Notification center' });
    expect(document.activeElement).toBe(panel);

    fireEvent.click(screen.getByRole('button', { name: 'Notification preferences' }));
    const courseSwitch = await screen.findByRole('switch', {
      name: 'Course completions & credentials',
    });
    courseSwitch.focus();
    fireEvent.keyDown(courseSwitch, { key: 'Escape' });

    expect(screen.queryByRole('dialog', { name: 'Notification center' })).toBeNull();
    expect(document.activeElement).toBe(bell);
  });

  it('gives the source strip one tab stop and follows keyboard selection in the activity panel', async () => {
    render(<NotificationCenter onNavigate={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    await screen.findByText('Verifiable credential issued');
    const all = screen.getByRole('tab', { name: 'All' });
    const learn = screen.getByRole('tab', { name: 'Learn' });
    expect(learn.tabIndex).toBe(-1);
    fireEvent.keyDown(all, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(learn);
    expect(all.tabIndex).toBe(-1);
    expect(screen.getByRole('tabpanel', { name: 'Learn' }).id).toBe(
      learn.getAttribute('aria-controls'),
    );
    await waitFor(() =>
      expect(api.fetchNotifications).toHaveBeenLastCalledWith(
        { sourceModule: 'learn', unreadOnly: false, limit: 25 },
        expect.anything(),
      ),
    );
    const tabs = screen.getAllByRole('tab');
    fireEvent.keyDown(learn, { key: 'End' });
    expect(document.activeElement).toBe(tabs.at(-1));
    fireEvent.keyDown(screen.getByRole('tab', { selected: true }), { key: 'ArrowRight' });
    expect(document.activeElement).toBe(all);
    fireEvent.keyDown(all, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(tabs.at(-1));
    fireEvent.keyDown(screen.getByRole('tab', { selected: true }), { key: 'Home' });
    expect(document.activeElement).toBe(all);
    expect(screen.getAllByRole('tab').filter((tab) => tab.tabIndex === 0)).toEqual([all]);
    await screen.findByText('Verifiable credential issued');
  });

  it('merges dynamic server notification sources and preference events', async () => {
    vi.mocked(api.fetchNotificationSources).mockResolvedValue({
      ok: true,
      status: 200,
      data: [
        {
          module: 'study-journal',
          label: 'Study Journal',
          events: [
            {
              event: 'journal_reminder',
              label: 'Journal reminders',
              description: 'Prompts after verified solves',
              defaultEnabled: true,
            },
          ],
        },
      ],
    });
    render(<NotificationCenter onNavigate={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    expect(await screen.findByRole('tab', { name: 'Study Journal' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Notification preferences' }));
    expect(await screen.findByRole('switch', { name: 'Journal reminders' })).toBeTruthy();
  });

  it('distinguishes an inbox failure from an empty inbox and retries it', async () => {
    vi.mocked(api.fetchNotifications).mockRejectedValueOnce(new Error('Network unavailable'));
    render(<NotificationCenter onNavigate={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    expect((await screen.findByRole('alert')).textContent).toContain('couldn’t load');
    expect(screen.queryByText('You are all caught up')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Retry notifications' }));
    expect(await screen.findByText('Verifiable credential issued')).toBeTruthy();
  });

  it('requests unread notifications from the API and explains an empty unread view', async () => {
    render(<NotificationCenter onNavigate={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    await screen.findByText('Verifiable credential issued');
    vi.mocked(api.fetchNotifications).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { unreadCount: 0, total: 0, notifications: [] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Unread only' }));

    expect(await screen.findByText('No unread notifications')).toBeTruthy();
    expect(api.fetchNotifications).toHaveBeenLastCalledWith(
      { sourceModule: 'all', unreadOnly: true, limit: 25 },
      expect.anything(),
    );
  });

  it('navigates to older notifications, resets filters to page one, and keeps global unread separate', async () => {
    const fetch = vi.mocked(api.fetchNotifications);
    fetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { total: 26, unreadCount: 6, notifications: [] },
    });
    render(<NotificationCenter onNavigate={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Older notifications' }));
    await screen.findByText('Verifiable credential issued');
    expect(fetch.mock.calls.some(([params]) => params?.offset === 25)).toBe(true);
    expect(fetch.mock.calls.at(-1)?.[0]).toEqual({
      sourceModule: 'all',
      unreadOnly: false,
      limit: 25,
    });
    expect(screen.queryByRole('navigation', { name: 'Notification pages' })).toBeNull();
    fetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { total: 55, unreadCount: 3, notifications: [] },
    });
    fireEvent.click(screen.getByRole('tab', { name: 'Support' }));
    const older = await screen.findByRole('button', { name: 'Older notifications' });
    expect(screen.getByText('3 unread')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Notifications (1 unread)' })).toBeTruthy();
    fetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { total: 55, unreadCount: 3, notifications: [] },
    });
    fireEvent.click(older);
    expect(document.activeElement).toBe(screen.getByRole('tabpanel', { name: 'Support' }));
    await waitFor(() =>
      expect(fetch).toHaveBeenLastCalledWith(
        { sourceModule: 'support', unreadOnly: false, limit: 25, offset: 25 },
        expect.anything(),
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Unread only' }));
    await waitFor(() =>
      expect(fetch).toHaveBeenLastCalledWith(
        { sourceModule: 'support', unreadOnly: true, limit: 25 },
        expect.anything(),
      ),
    );
    expect(screen.queryByRole('navigation', { name: 'Notification pages' })).toBeNull();
  });

  it('keeps a different source unread and moves focus after a module is cleared', async () => {
    render(<NotificationCenter onNavigate={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    await screen.findByText('Verifiable credential issued');
    fireEvent.click(screen.getByRole('tab', { name: 'Learn' }));
    const mark = await screen.findByRole('button', { name: 'Mark Learn read' });
    vi.mocked(api.markAllNotificationsRead).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { ok: true, updated: 1, unreadCount: 2 },
    });
    mark.focus();
    fireEvent.click(mark);
    await screen.findByRole('button', { name: 'Notifications (2 unread)' });
    expect(screen.queryByRole('button', { name: 'Mark Learn read' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Unread only' }));
    expect(api.markAllNotificationsRead).toHaveBeenCalledWith('learn');
  });

  it('keeps the inbox open when an informational notification is marked read', async () => {
    vi.mocked(api.fetchNotifications).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        unreadCount: 1,
        total: 1,
        notifications: [
          {
            id: 'notice-only',
            tenantId: 'tenant-1',
            profileId: 'p1',
            sourceModule: 'learn',
            eventType: 'credential.issued',
            title: 'Update received',
            message: '',
            isRead: false,
            createdAt: new Date().toISOString(),
          },
        ],
      },
    });
    const onNavigate = vi.fn();
    render(<NotificationCenter onNavigate={onNavigate} />);
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    const notice = await screen.findByRole('button', { name: /Unread\. Update received/ });
    notice.focus();
    fireEvent.click(notice);

    await waitFor(() => expect(notice.getAttribute('aria-disabled')).toBe('true'));
    await waitFor(() => expect(notice.textContent).not.toContain('Unread.'));
    expect(screen.getByRole('dialog', { name: 'Notification center' })).toBeTruthy();
    expect(document.activeElement).toBe(notice);
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('leaves unread notifications intact when marking all read fails', async () => {
    vi.mocked(api.markAllNotificationsRead).mockRejectedValueOnce(new Error('Offline'));
    render(<NotificationCenter onNavigate={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Mark all read' }));
    expect((await screen.findByRole('alert')).textContent).toContain('couldn’t be marked');
    expect(
      screen.getByRole('button', { name: /Unread\. Verifiable credential issued/ }),
    ).toBeTruthy();
  });

  it('does not display writable preferences until they load, then offers a retry', async () => {
    vi.mocked(api.fetchNotificationPreferences).mockRejectedValueOnce(new Error('Offline'));
    render(<NotificationCenter onNavigate={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    fireEvent.click(screen.getByRole('button', { name: 'Notification preferences' }));
    expect((await screen.findByRole('alert')).textContent).toContain('preferences couldn’t load');
    expect(screen.queryByRole('switch')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Retry preferences' }));
    expect(
      await screen.findByRole('switch', { name: 'Course completions & credentials' }),
    ).toBeTruthy();
    expect(screen.queryByRole('switch', { name: 'ERP workspace activity' })).toBeNull();
  });

  it('scopes source tabs, inbox notifications, and preferences strictly to erp and jobs modes', async () => {
    window.history.replaceState(null, '', '/erp/workspace');
    vi.mocked(api.fetchNotifications).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        unreadCount: 1,
        total: 1,
        notifications: [
          {
            id: 'notif-erp',
            tenantId: 't1',
            profileId: 'p1',
            sourceModule: 'erp',
            eventType: 'erp.activity',
            title: 'Purchase order approved',
            message: '',
            isRead: false,
            createdAt: new Date().toISOString(),
          },
          {
            id: 'notif-learn-leak',
            tenantId: 't1',
            profileId: 'p1',
            sourceModule: 'learn',
            eventType: 'credential.issued',
            title: 'Leaked learn notice',
            message: '',
            isRead: false,
            createdAt: new Date().toISOString(),
          },
        ],
      },
    });
    const erpView = render(<NotificationCenter onNavigate={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    expect(await screen.findByText('Purchase order approved')).toBeTruthy();
    expect(screen.queryByText('Leaked learn notice')).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Learn' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Jobs' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'ERP' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Notification preferences' }));
    expect(await screen.findByRole('switch', { name: 'ERP workspace activity' })).toBeTruthy();
    expect(screen.queryByRole('switch', { name: 'Course completions' })).toBeNull();
    erpView.unmount();

    window.history.replaceState(null, '', '/jobs/pipeline');
    render(<NotificationCenter onNavigate={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));
    await waitFor(() =>
      expect(api.fetchNotifications).toHaveBeenLastCalledWith(
        expect.objectContaining({ scope: 'jobs' }),
        expect.anything(),
      ),
    );
    expect(screen.queryByRole('tab', { name: 'Learn' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'ERP' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'Jobs' })).toBeTruthy();
    window.history.replaceState(null, '', '/');
  });

  it('ignores a stale badge refresh that finishes after the read was confirmed', async () => {
    render(<NotificationCenter onNavigate={vi.fn()} pollBadge />);
    fireEvent.click(await screen.findByRole('button', { name: /Notifications \(1 unread\)/ }));
    const markAll = await screen.findByRole('button', { name: 'Mark all read' });
    let release!: (result: Awaited<ReturnType<typeof api.fetchNotifications>>) => void;
    vi.mocked(api.fetchNotifications).mockImplementationOnce(
      () => new Promise((resolve) => (release = resolve)),
    );
    const later = Date.now() + 60_000;
    vi.spyOn(Date, 'now').mockReturnValue(later);
    fireEvent.focus(window);
    fireEvent.click(markAll);
    await screen.findByRole('button', { name: 'Notifications' });
    await act(async () =>
      release({ ok: true, status: 200, data: { total: 1, unreadCount: 1, notifications: [] } }),
    );
    expect(screen.getByRole('button', { name: 'Notifications' })).toBeTruthy();
    vi.mocked(Date.now).mockRestore();
  });

  it('asks only for the count, and not again when focus flicks back within seconds', async () => {
    vi.mocked(api.fetchNotifications).mockClear();
    render(<NotificationCenter onNavigate={vi.fn()} pollBadge />);
    await screen.findByRole('button', { name: /Notifications \(1 unread\)/ });
    expect(api.fetchNotifications).toHaveBeenCalledWith(
      expect.objectContaining({ countOnly: true }),
      expect.anything(),
    );
    fireEvent.focus(window);
    expect(api.fetchNotifications).toHaveBeenCalledTimes(1);
  });

  it('merges workspace extra alerts into the single header bell on Jobs routes', async () => {
    window.history.replaceState(null, '', '/jobs');
    function FakeJobsPortal() {
      const { host, setCount } = useAppHeaderExtraNotificationHost();
      useEffect(() => {
        setCount?.(3);
        return () => setCount?.(0);
      }, [setCount]);
      return host ? createPortal(<div>Jobs alert portal body</div>, host) : null;
    }

    render(
      <AppHeaderProvider>
        <NotificationCenter onNavigate={vi.fn()} pollBadge />
        <FakeJobsPortal />
      </AppHeaderProvider>,
    );

    const bell = await screen.findByRole('button', { name: 'Notifications (4 unread)' });
    fireEvent.click(bell);
    expect(await screen.findByText('Jobs alert portal body')).toBeTruthy();
    expect(screen.getByText(/4 unread/i)).toBeTruthy();
    const systemTab = screen.queryByRole('tab', { name: /System/i });
    if (systemTab) {
      fireEvent.click(systemTab);
      expect(screen.queryByText('Jobs alert portal body')).toBeNull();
    }
    window.history.replaceState(null, '', '/');
  });
});
