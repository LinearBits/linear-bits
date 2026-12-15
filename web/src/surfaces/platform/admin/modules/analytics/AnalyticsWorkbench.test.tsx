/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AdminDetailHost } from '@admin/shell/detail/AdminDetailHost';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { AnalyticsWorkbench } from './AnalyticsWorkbench';
import { fetchEngagementReport, type EngagementReport } from './engagementApi';
import { downloadCsv } from '@admin/lib/csv';
import { recordConsoleExport } from '@admin/lib/exportAudit';

const auth = vi.hoisted(() => ({
  profile: {
    id: 'admin-1',
    admin_role: 'admin',
    admin_modules: { analytics: 'view', feedback: 'view' },
  } as Record<string, unknown>,
}));
vi.mock('@admin/shell/adminAuth', () => ({ useAuth: () => ({ profile: auth.profile }) }));
vi.mock('./engagementApi', () => ({ fetchEngagementReport: vi.fn() }));
vi.mock('@admin/lib/csv', async () => ({
  ...(await vi.importActual<typeof import('@admin/lib/csv')>('@admin/lib/csv')),
  downloadCsv: vi.fn(),
}));
vi.mock('@admin/lib/exportAudit', () => ({ recordConsoleExport: vi.fn(async () => undefined) }));
vi.mock('./FeedbackDigestSettings', () => ({ FeedbackDigestSettings: () => null }));
// An uncontrolled field: its typed value survives only while the composer stays mounted.
vi.mock('./ProductUpdateComposer', async () => {
  const { createElement } = await import('react');
  return {
    ProductUpdateComposer: () =>
      createElement('textarea', { 'aria-label': 'Product update draft' }),
  };
});

const report: EngagementReport = {
  window: {
    period: 'weekly',
    from: '2026-10-15T00:00:00Z',
    to: '2026-10-22T00:00:00Z',
    previousFrom: '2026-10-08T00:00:00Z',
    previousTo: '2026-10-15T00:00:00Z',
  },
  overview: {
    registeredUsers: 20,
    newUsers: 3,
    previousNewUsers: 2,
    activeUsers: 10,
    consentedActiveUsers: 10,
    previousActiveUsers: 8,
    returningUsers: 7,
    dau: 2,
    wau: 10,
    mau: 15,
    sessions: 5,
    observedSessionMinutes: 3.5,
    logins: 4,
    retainedUsers: 6,
    inactiveUsers30d: 3,
    consistentPracticeUsers: 2,
    signupReturners: 1,
    sessionsPerConsentedUser: 0.5,
    loginsPerConsentedUser: 0.4,
  },
  trends: {
    codeRuns: 3,
    previousCodeRuns: 2,
    roomVisits: 4,
    previousRoomVisits: 1,
    featureActivations: 4,
    previousActivations: 2,
    verifiedSolves: 1,
    previousVerifiedSolves: 0,
  },
  events: [
    {
      name: 'run_completed',
      feature: 'code_editor',
      action: '',
      outcome: 'accepted',
      uses: 3,
      users: 2,
      sessions: 2,
    },
  ],
  features: [
    {
      name: 'room_3d_activated',
      action: '*',
      uses: 4,
      users: 2,
      eligibleUsers: 10,
      eligibleAdopters: 2,
    },
  ],
  featureJourneys: [
    {
      name: 'room_3d_activated',
      contexts: 2,
      problemLinked: 0,
      laterAttempts: 1,
      laterVerifiedSolves: 0,
      completedContexts: 0,
      returningUsers: 1,
    },
  ],
  featureResources: [
    {
      name: 'room_3d_activated',
      context: 'big-o-city',
      action: '',
      contentId: 'palace-room',
      uses: 4,
      users: 2,
      laterProblemUsers: 1,
      laterRunUsers: 1,
    },
  ],
  coding: {
    executions: 3,
    successfulExecutions: 3,
    failedExecutions: 0,
    runnerErrors: 0,
    ungradedExecutions: 0,
    uniqueRunners: 2,
    executionsPerActiveUser: 0.3,
    averageReportedAttemptsBeforeFirstSolve: 1,
    repeatWithoutProgressUsers: 0,
  },
  problems: [
    {
      id: 'two-sum',
      opens: 5,
      uniqueVisitors: 4,
      attempts: 3,
      reportedPasses: 2,
      failedAttempts: 1,
      verifiedSolves: 1,
      revisitUsers: 1,
      completedOpeners: 1,
      maturedOpeners: 2,
      abandonedOpeners: 1,
    },
  ],
  rooms: [
    {
      id: 'room-one',
      sceneId: 'scene-one',
      visits: 4,
      uniqueVisitors: 2,
      repeatVisits: 2,
      interactions: 3,
      codingAfterRoomUsers: 1,
      verifiedSolvesAfterRoom: 1,
    },
  ],
  plans: [],
  patterns: [],
  navigation: [],
  sections: [],
  navigationPaths: [],
  scheduling: {
    bookingsCreated: 1,
    bookingsCompleted: 0,
    bookingsDue: 1,
    bookingsCanceled: 0,
    noShows: 0,
    upcomingConfirmed: 1,
    uniqueKnownBookers: 1,
    returningKnownBookers: 0,
  },
  collaboration: {
    created: 1,
    ended: 1,
    sessionsJoined: 1,
    uniqueParticipants: 2,
    sessionsWithTwoOrMore: 1,
    repeatParticipants: 0,
    averageEndedMinutes: 30,
  },
  interviews: {
    created: 1,
    ended: 0,
    sessionsJoined: 1,
    uniqueParticipants: 1,
    sessionsWithTwoOrMore: 0,
    repeatParticipants: 0,
    averageEndedMinutes: 0,
  },
  email: {
    eligibleAccounts: 10,
    categories: [
      {
        category: 'product_updates',
        subscribers: 2,
        optIns: 1,
        optOuts: 0,
        unsubscribes: 0,
        delivered: 2,
        failed: 0,
        suppressed: 0,
      },
    ],
  },
  feedback: {
    total: 2,
    previousTotal: 1,
    critical: 0,
    unresolved: 2,
    kinds: [],
    themes: [{ label: 'Performance', count: 2 }],
    signals: [
      {
        topic: 'Performance',
        feature: 'Memory Rooms',
        kind: 'Bug',
        count: 2,
        previousCount: 1,
        unresolvedCount: 2,
        severity: 'high',
        potentiallyCritical: false,
        references: [{ id: 'feedback-id', reference: 'FB-1' }],
      },
    ],
    issues: [],
    actions: [],
    method: 'Rule-based triage.',
  },
  daily: [{ day: '2026-10-21', activeUsers: 2, newUsers: 1, verifiedSolves: 1, feedback: 0 }],
  funnel: [],
  cohorts: [],
  definitions: {},
};

beforeEach(() => {
  auth.profile = {
    id: 'admin-1',
    admin_role: 'admin',
    admin_modules: { analytics: 'view', feedback: 'view' },
  };
  vi.mocked(fetchEngagementReport).mockResolvedValue({ ok: true, status: 200, data: report });
});

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname + location.search}</output>;
}

function renderCloudsInConsole() {
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/admin/analytics?tab=clouds']}>
        <AnalyticsWorkbench />
        <LocationProbe />
      </MemoryRouter>
    </ToastProvider>,
  );
}

it('opens a normalized feedback theme from its word cloud', async () => {
  renderCloudsInConsole();
  const theme = await screen.findByRole('button', { name: 'Performance: 2 reports' });
  fireEvent.click(theme);
  expect(
    screen.getByRole('heading', { name: 'Normalized complaints, requests, and praise' }),
  ).toBeTruthy();
  const link = screen.getByRole('link', { name: 'FB-1' });
  expect(link.getAttribute('href')).toBe('/admin/feedback?open=feedback-id');
  expect(screen.getByText('Theme:')).toBeTruthy();

  fireEvent.click(link);
  expect(screen.getByTestId('location').textContent).toBe('/admin/feedback?open=feedback-id');
});

it('shows feedback references as plain text to a viewer who cannot open Feedback', async () => {
  auth.profile = { id: 'admin-2', admin_role: 'admin', admin_modules: { analytics: 'view' } };
  renderCloudsInConsole();
  fireEvent.click(await screen.findByRole('button', { name: 'Performance: 2 reports' }));
  expect(screen.getByText('FB-1')).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'FB-1' })).toBeNull();
});

it('filters the coding report from a pattern word cloud term', async () => {
  vi.mocked(fetchEngagementReport).mockResolvedValue({
    ok: true,
    status: 200,
    data: {
      ...report,
      patterns: [{ id: 'two-pointers', users: 2, opens: 3, attempts: 1 }],
    },
  });
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/admin/analytics?tab=clouds']}>
        <AnalyticsWorkbench />
      </MemoryRouter>
    </ToastProvider>,
  );
  fireEvent.click(await screen.findByRole('button', { name: 'two-pointers: 2 users' }));
  await waitFor(() => {
    expect(screen.getByRole('tab', { name: 'Coding' }).getAttribute('aria-selected')).toBe('true');
    expect(vi.mocked(fetchEngagementReport).mock.calls.at(-1)?.[0].get('pattern')).toBe(
      'two-pointers',
    );
  });
});

it('shows optional email subscriptions and delivery status', async () => {
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/admin/analytics?tab=email']}>
        <AnalyticsWorkbench />
      </MemoryRouter>
    </ToastProvider>,
  );
  await screen.findByRole('heading', { name: 'Optional notification categories' });
  expect(screen.getByText('Product updates')).toBeTruthy();
  expect(screen.getByText('20.0%')).toBeTruthy();
});

it('shows period retention and inactive users with their denominator', async () => {
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/admin/analytics?tab=users']}>
        <AnalyticsWorkbench />
      </MemoryRouter>
    </ToastProvider>,
  );
  await screen.findByText('Period-to-period retention');
  expect(screen.getByText('75.0%')).toBeTruthy();
  expect(screen.getByText('6 of 8 previously active learners returned')).toBeTruthy();
  expect(screen.getByText('Inactive for 30 days')).toBeTruthy();
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it('renders measured coding outcomes and feature share from the report', async () => {
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/admin/analytics?tab=coding']}>
        <AnalyticsWorkbench />
      </MemoryRouter>
    </ToastProvider>,
  );
  await screen.findByText('Observed accepted runs');
  expect(screen.getByRole('button', { name: 'two-sum' })).toBeTruthy();
  fireEvent.click(screen.getByRole('tab', { name: 'Features' }));
  await screen.findByText('Share of eligible active users');
  expect(screen.getByText('3D rooms')).toBeTruthy();
  expect(screen.getByText('20%')).toBeTruthy();
  await waitFor(() => expect(fetchEngagementReport).toHaveBeenCalledTimes(1));
});

it('exports a report table as CSV after recording the export', async () => {
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/admin/analytics?tab=coding']}>
        <AnalyticsWorkbench />
      </MemoryRouter>
    </ToastProvider>,
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Export Coding problems as CSV' }));
  await waitFor(() => expect(downloadCsv).toHaveBeenCalledTimes(1));
  expect(recordConsoleExport).toHaveBeenCalledWith('analytics_report', expect.any(Number), {
    table: 'Coding problems',
  });
  const [name, columns, rows] = vi.mocked(downloadCsv).mock.calls[0]!;
  expect(name).toBe('analytics-coding-problems');
  expect(columns.length).toBeGreaterThan(1);
  expect(rows.length).toBe(vi.mocked(recordConsoleExport).mock.calls[0]![1]);
});

it('opens a coding problem row in the details sidebar with its rates and filter action', async () => {
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/admin/analytics?tab=coding']}>
        <AdminDetailHost resetKey="t">
          <AnalyticsWorkbench />
        </AdminDetailHost>
      </MemoryRouter>
    </ToastProvider>,
  );
  const table = await screen.findByRole('region', { name: 'Coding problems' });
  // A plain cell, not the id button: the row opens the sidebar.
  fireEvent.click(within(table).getAllByText('5')[0]!);
  const sidebar = await screen.findByRole('complementary', { name: 'two-sum' });
  expect(within(sidebar).getByText('Reported failure share')).toBeTruthy();
  expect(within(sidebar).getByText('33.3%')).toBeTruthy();
  fireEvent.click(within(sidebar).getByRole('button', { name: 'Filter to this problem' }));
  await waitFor(() =>
    expect(vi.mocked(fetchEngagementReport).mock.calls.at(-1)?.[0].get('problem')).toBe('two-sum'),
  );
});

it('explains every view behind the eye button and lists the server definitions', async () => {
  vi.mocked(fetchEngagementReport).mockResolvedValue({
    ok: true,
    status: 200,
    data: { ...report, definitions: { retention: 'Same-length preceding period.' } },
  });
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/admin/analytics?tab=users']}>
        <AnalyticsWorkbench />
      </MemoryRouter>
    </ToastProvider>,
  );
  fireEvent.click(await screen.findByRole('button', { name: 'About the Users tab' }));
  expect(await screen.findByText(/Retention and habit/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'About these numbers' }));
  expect(await screen.findByText('Same-length preceding period.')).toBeTruthy();
});

it('keeps an unsent product update draft while another tab is open', async () => {
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/admin/analytics?tab=feedback']}>
        <AnalyticsWorkbench />
      </MemoryRouter>
    </ToastProvider>,
  );
  const draft = (await screen.findByLabelText('Product update draft')) as HTMLTextAreaElement;
  fireEvent.change(draft, { target: { value: 'New rooms are live' } });
  expect(draft.closest('[role="tabpanel"]')).toBeTruthy();

  fireEvent.click(screen.getByRole('tab', { name: /^Overview/ }));
  expect(draft.isConnected).toBe(true);
  fireEvent.click(screen.getByRole('tab', { name: /^Feedback/ }));
  expect(screen.getByLabelText<HTMLTextAreaElement>('Product update draft').value).toBe(
    'New rooms are live',
  );
});

it('keeps an unsent product update draft through a report refresh', async () => {
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/admin/analytics?tab=feedback']}>
        <AnalyticsWorkbench />
      </MemoryRouter>
    </ToastProvider>,
  );
  const draft = (await screen.findByLabelText('Product update draft')) as HTMLTextAreaElement;
  fireEvent.change(draft, { target: { value: 'New rooms are live' } });
  await screen.findByRole('heading', { name: 'Feedback categories' });
  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
  await waitFor(() => expect(fetchEngagementReport).toHaveBeenCalledTimes(2));
  await screen.findByRole('heading', { name: 'Feedback categories' });
  expect(draft.isConnected).toBe(true);
  expect(screen.getByLabelText<HTMLTextAreaElement>('Product update draft').value).toBe(
    'New rooms are live',
  );
});
