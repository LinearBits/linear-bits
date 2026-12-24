/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement, ReactNode } from 'react';
import {
  act,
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
import { MemoryRouter, useLocation } from 'react-router-dom';
import { type Profile } from '@linearbits/shared/api/types';
import {
  adminFeedbackScreenshotUrl,
  bulkPatchAdminFeedback,
  deleteAdminFeedback,
  fetchAdminFeedbackCsv,
  fetchAdminFeedbackStats,
  getAdminFeedback,
  listAdminFeedback,
  listFeedbackActivity,
  listFeedbackAssignees,
  listFeedbackDuplicates,
  listFeedbackSavedReplies,
  listFeedbackTags,
  markFeedbackSavedReplyUsed,
  mergeAdminFeedback,
  patchAdminFeedback,
  saveFeedbackSavedReply,
} from '@linearbits/shared/feedback/adminFeedbackApi';
import { type AdminFeedbackRecord } from '@linearbits/shared/feedback/types';
import { hasAdminUnsavedChanges } from '@admin/shell/forms/adminFormUi';
import { ToastProvider } from '@admin/shell/ToastProvider';
import {
  LIVE_FEEDBACK_ROWS,
  LIVE_FEEDBACK_STATS,
  LIVE_FEEDBACK_TOTAL,
} from './__fixtures__/liveFeedbackPayload';
import { FeedbackWorkbench } from './FeedbackWorkbench';
import { feedbackAppLabel } from './feedbackPresentation';

let mockProfile: Profile;
const supportThreadApi = vi.hoisted(() => ({
  getAdminFeedback: vi.fn(),
  replyToAdminFeedback: vi.fn(),
}));
const mlApi = vi.hoisted(() => ({
  fetchFeedbackTriage: vi.fn(),
  fetchFeedbackDuplicates: vi.fn(),
}));

vi.mock('@admin/shell/adminAuth', () => ({
  useAuth: () => ({ profile: mockProfile }),
}));

vi.mock('@linearbits/shared/feedback/adminFeedbackApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/feedback/adminFeedbackApi')>(
    '@linearbits/shared/feedback/adminFeedbackApi',
  )),
  listAdminFeedback: vi.fn(),
  patchAdminFeedback: vi.fn(),
  deleteAdminFeedback: vi.fn(),
  fetchAdminFeedbackStats: vi.fn(),
  getAdminFeedback: vi.fn(),
  listFeedbackAssignees: vi.fn(),
  listFeedbackTags: vi.fn(),
  bulkPatchAdminFeedback: vi.fn(),
  mergeAdminFeedback: vi.fn(),
  listFeedbackDuplicates: vi.fn(),
  listFeedbackActivity: vi.fn(),
  fetchAdminFeedbackCsv: vi.fn(),
  listFeedbackSavedReplies: vi.fn(),
  saveFeedbackSavedReply: vi.fn(),
  deleteFeedbackSavedReply: vi.fn(),
  markFeedbackSavedReplyUsed: vi.fn(),
}));

vi.mock('./supportThreadApi', () => supportThreadApi);

// The model suggestions are advisory and network-bound: unavailable by default
// (as on a console without ML); the "model suggestions" block below feeds them.
vi.mock('@admin/modules/ml/mlLabApi', async () => ({
  ...(await vi.importActual<typeof import('@admin/modules/ml/mlLabApi')>(
    '@admin/modules/ml/mlLabApi',
  )),
  fetchFeedbackTriage: mlApi.fetchFeedbackTriage,
  fetchFeedbackDuplicates: mlApi.fetchFeedbackDuplicates,
}));

function makeProfile(adminRole: string): Profile {
  return {
    id: 'admin-1',
    email: 'ops@example.com',
    display_name: 'Ops',
    avatar_seed: 'x',
    personal_room_code: 'ABCD',
    is_admin: adminRole === 'admin',
    admin_role: adminRole,
    admin_modules: adminRole === 'admin' ? { feedback: 'manage' } : undefined,
    is_anonymous: false,
    xp: 0,
    level: 1,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  } as Profile;
}

function makeRecord(overrides: Partial<AdminFeedbackRecord> = {}): AdminFeedbackRecord {
  return {
    id: 'fb-1',
    reference: 'FB-7K2QMX',
    kind: 'bug',
    severity: 'high',
    subject: 'Run button spins forever',
    message: 'I clicked run on Two Sum and it never finished.',
    status: 'new',
    priority: 'normal',
    app: 'pad',
    route: 'workspace',
    path: '/learn/two-sum',
    pageTitle: 'Two Sum — LinearBits',
    allowContact: false,
    profileEmail: 'ada@example.com',
    userAgent: 'Mozilla/5.0 TestAgent',
    context: {
      viewport: '1440×900',
      locale: 'en-GB',
      errors: [
        { message: 'TypeError: run is not a function', source: 'studio.js:12', agoMs: 4000 },
      ],
    },
    createdAt: '2026-07-28T09:00:00Z',
    updatedAt: '2026-07-28T09:00:00Z',
    tags: [],
    duplicateCount: 0,
    ...overrides,
  };
}

function bulkOk(updated: AdminFeedbackRecord[], missing: string[] = [], failed: string[] = []) {
  return { ok: true as const, status: 200, data: { updated, missing, failed } };
}

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.search}</output>;
}

function renderWorkbench(route = '/feedback') {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <ToastProvider>
        <FeedbackWorkbench />
      </ToastProvider>
      <LocationProbe />
    </MemoryRouter>,
  );
}

async function openFilters() {
  const trigger = screen.getByRole('button', { name: /Advanced filters/i });
  if (trigger.getAttribute('aria-expanded') !== 'true') fireEvent.click(trigger);
  return screen.findByTestId('panel-filters');
}

beforeEach(() => {
  mockProfile = makeProfile('admin');
  mlApi.fetchFeedbackTriage.mockResolvedValue(new Map());
  mlApi.fetchFeedbackDuplicates.mockResolvedValue(null);
  vi.mocked(listAdminFeedback).mockResolvedValue({ rows: [makeRecord()], total: 1 });
  // The assignee picker fetches its roster on mount. Two operators, so a test
  // can tell "assigned to me" apart from "assigned to somebody else".
  vi.mocked(listFeedbackAssignees).mockResolvedValue([
    { id: 'admin-1', name: 'Ops', email: 'ops@example.com', role: 'owner' },
    { id: 'admin-2', name: 'Robin', email: 'robin@example.com', role: 'support' },
  ]);
  vi.mocked(getAdminFeedback).mockResolvedValue(null);
  vi.mocked(listFeedbackTags).mockResolvedValue([
    { tag: 'billing', count: 3 },
    { tag: 'editor', count: 1 },
  ]);
  vi.mocked(listFeedbackActivity).mockResolvedValue({ ok: true, status: 200, data: { rows: [] } });
  vi.mocked(listFeedbackDuplicates).mockResolvedValue({
    ok: true,
    status: 200,
    data: { rows: [] },
  });
  vi.mocked(listFeedbackSavedReplies).mockResolvedValue({
    ok: true,
    status: 200,
    data: { rows: [] },
  });
  supportThreadApi.getAdminFeedback.mockResolvedValue(makeRecord({ replies: [] }));
  supportThreadApi.replyToAdminFeedback.mockResolvedValue({
    ok: false,
    status: 500,
    error: 'Reply failed',
  });
  vi.mocked(fetchAdminFeedbackStats).mockResolvedValue({
    total: 12,
    open: 5,
    last7Days: 4,
    byStatus: { new: 5, resolved: 7 },
    byKind: { bug: 8, idea: 4 },
    byApp: { pad: 9, jobs: 3 },
    byPriority: { normal: 12 },
    daily: Array.from({ length: 14 }, (_, i) => ({ day: `2026-07-${15 + i}`, count: i % 3 })),
  });
});

afterEach(() => {
  cleanup();
  testRuntime.dispose();
  testRuntime = createTestRuntime();
  vi.clearAllMocks();
});

describe('FeedbackWorkbench', () => {
  it('defaults to the reports that still need action', async () => {
    renderWorkbench();
    await waitFor(() => expect(listAdminFeedback).toHaveBeenCalled());
    expect(vi.mocked(listAdminFeedback).mock.calls[0]?.[0]).toMatchObject({ unresolved: true });
  });

  it('keeps the open section in the address', async () => {
    renderWorkbench('/feedback?section=insights');
    const tab = (name: string) => screen.getByRole('tab', { name });
    expect(tab('Insights').getAttribute('aria-selected')).toBe('true');

    fireEvent.click(tab('Inbox'));
    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).not.toContain('section='),
    );
    fireEvent.click(tab('Insights'));
    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toContain('section=insights'),
    );
  });

  it('renders accessible page tabs and a semantic selectable inbox table', async () => {
    renderWorkbench();
    expect(screen.queryByRole('main')).toBeNull();

    const workspaceTabs = screen.getByRole('tablist', { name: 'Feedback workspace' });
    const inboxTab = within(workspaceTabs).getByRole('tab', { name: 'Inbox' });
    const insightsTab = within(workspaceTabs).getByRole('tab', { name: 'Insights' });
    const inboxPanel = document.getElementById('feedback-page-panel-inbox') as HTMLElement;
    const insightsPanel = document.getElementById('feedback-page-panel-insights') as HTMLElement;
    expect(inboxTab.getAttribute('aria-selected')).toBe('true');
    expect(insightsTab.getAttribute('tabindex')).toBe('-1');
    expect(insightsPanel.style.display).toBe('none');

    fireEvent.keyDown(inboxTab, { key: 'ArrowRight' });
    expect(insightsTab.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tabpanel', { name: 'Insights' }).hasAttribute('hidden')).toBe(false);
    expect(inboxPanel.style.display).toBe('none');
    expect(insightsPanel.style.display).toBe('');
    fireEvent.click(inboxTab);

    const table = await screen.findByRole('table', { name: 'Feedback inbox' });
    const subject = await within(table).findByText('Run button spins forever');
    const row = subject.closest('tr');
    expect(row?.getAttribute('aria-selected')).toBe('false');

    fireEvent.click(within(row as HTMLTableRowElement).getByRole('button', { name: /Open FB-/ }));
    expect(row?.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tablist', { name: 'Report detail' })).toBeTruthy();
  });

  it('opens a report in the workspace from anywhere on its row', async () => {
    renderWorkbench();
    const table = await screen.findByRole('table', { name: 'Feedback inbox' });
    const row = (await within(table).findByText('Run button spins forever')).closest('tr')!;
    expect(row.getAttribute('aria-selected')).toBe('false');
    // A plain cell, not the title button: the row itself opens the report.
    fireEvent.click(row.lastElementChild as HTMLElement);
    expect(row.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tablist', { name: 'Report detail' })).toBeTruthy();
    // Every workspace and report tab explains itself behind an eye button.
    expect(screen.getByRole('button', { name: 'About the Inbox tab' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'About the Conversation tab' })).toBeTruthy();
  });

  it('returns from stacked report details to the active row without losing a reply or committing composition', async () => {
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    const panel = await screen.findByTestId('panel-report');
    const position = vi
      .spyOn(panel, 'getBoundingClientRect')
      .mockReturnValue(new DOMRect(0, 500, 320, 480));
    try {
      const open = await within(inbox).findByRole('button', { name: /Open FB-/ });
      fireEvent.click(open);
      expect(document.activeElement).toBe(panel);
      const field = await within(panel).findByLabelText('Reply to the reporter');
      fireEvent.change(field, { target: { value: 'Draft' } });
      expect(within(panel).getByText('5 / 8000')).toBeTruthy();
      fireEvent.keyDown(field, { ctrlKey: true, key: 'Enter', isComposing: true });
      expect(supportThreadApi.replyToAdminFeedback).not.toHaveBeenCalled();
      fireEvent.click(within(panel).getByRole('button', { name: 'Back to inbox' }));
      expect(document.activeElement).toBe(open);
      fireEvent.click(open);
      expect(document.activeElement).toBe(panel);
      expect(within(panel).getByDisplayValue('Draft')).toBeTruthy();
    } finally {
      position.mockRestore();
    }
  });

  it('supports keyboard tab navigation without discarding a reply draft', async () => {
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByText('Run button spins forever'));

    const composer = await within(screen.getByTestId('panel-report')).findByLabelText(
      'Reply to the reporter',
    );
    fireEvent.change(composer, { target: { value: 'Which browser were you on?' } });

    const detailTabs = screen.getByRole('tablist', { name: 'Report detail' });
    const conversation = within(detailTabs).getByRole('tab', { name: 'Conversation' });
    fireEvent.keyDown(conversation, { key: 'ArrowRight' });
    expect(
      within(detailTabs).getByRole('tab', { name: 'Workflow' }).getAttribute('aria-selected'),
    ).toBe('true');
    expect(screen.getByDisplayValue('Which browser were you on?')).toBeTruthy();
  });

  it('anchors advanced filters and restores trigger focus on Escape', async () => {
    renderWorkbench();
    await screen.findByTestId('panel-inbox');
    const trigger = screen.getByRole('button', { name: /Advanced filters/i });

    fireEvent.click(trigger);
    const dialog = await screen.findByRole('dialog', { name: 'Advanced feedback filters' });
    expect(within(dialog).getByLabelText('Status')).toBeTruthy();
    await waitFor(() =>
      expect(document.activeElement).toBe(within(dialog).getByLabelText('Status')),
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Advanced feedback filters' })).toBeNull(),
    );
    await waitFor(() => expect(document.activeElement).toBe(trigger));

    fireEvent.click(trigger);
    const reopened = await screen.findByRole('dialog', { name: 'Advanced feedback filters' });
    fireEvent.click(within(reopened).getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it('lists a report with its surface and reporter', async () => {
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    expect(await within(inbox).findByText('Run button spins forever')).toBeTruthy();
    expect(within(inbox).getByText(/pad · workspace · ada@example.com/)).toBeTruthy();
  });

  it('shows the page context and captured client errors for the selected report', async () => {
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByText('Run button spins forever'));

    const context = screen.getByTestId('panel-context');
    expect(within(context).getByText('/learn/two-sum')).toBeTruthy();
    expect(within(context).getByText('1440×900')).toBeTruthy();
    expect(within(context).getByText(/TypeError: run is not a function/)).toBeTruthy();
  });

  it('renders structured diagnostic values instead of object coercion text', async () => {
    vi.mocked(listAdminFeedback).mockResolvedValue({
      rows: [
        makeRecord({
          context: {
            viewport: '1440×900',
            network: { effectiveType: '4g', downlink: 8 },
            featureFlags: ['memory-room', 'studio'],
          },
        }),
      ],
      total: 1,
    });
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByText('Run button spins forever'));

    const context = screen.getByTestId('panel-context');
    expect(within(context).getByText('{"effectiveType":"4g","downlink":8}')).toBeTruthy();
    expect(within(context).getByText('["memory-room","studio"]')).toBeTruthy();
    expect(within(context).queryByText('[object Object]')).toBeNull();
  });

  it('survives captured client errors the reporter sent in the wrong shape', async () => {
    // The server only checks that the context is an object; `errors` is
    // whatever the reporter's browser (or a hand-made POST) put there.
    vi.mocked(listAdminFeedback).mockResolvedValue({
      rows: [
        makeRecord({
          context: {
            errors: [null, { message: { code: 7 }, source: ['bundle.js', 3] }, 'plain text'],
          } as unknown as NonNullable<AdminFeedbackRecord['context']>,
        }),
        makeRecord({
          id: 'fb-2',
          reference: 'FB-2',
          subject: 'Second',
          context: { errors: 'not a list' } as unknown as NonNullable<
            AdminFeedbackRecord['context']
          >,
        }),
      ],
      total: 2,
    });
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByText('Run button spins forever'));

    const context = screen.getByTestId('panel-context');
    expect(within(context).getByText('{"code":7}')).toBeTruthy();
    expect(within(context).getByText('["bundle.js",3]')).toBeTruthy();
    expect(within(context).getByText('plain text')).toBeTruthy();

    fireEvent.click(within(inbox).getByText('Second'));
    await waitFor(() =>
      expect(within(screen.getByTestId('panel-report')).getByText('Second')).toBeTruthy(),
    );
    expect(within(screen.getByTestId('panel-context')).getByText('not a list')).toBeTruthy();
  });

  it('patches the status without reloading the whole inbox', async () => {
    vi.mocked(patchAdminFeedback).mockResolvedValue({
      ok: true,
      status: 200,
      data: makeRecord({ status: 'triaged' }),
    });
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByText('Run button spins forever'));

    const report = screen.getByTestId('panel-report');
    fireEvent.change(within(report).getByDisplayValue('New'), { target: { value: 'triaged' } });

    await waitFor(() =>
      expect(patchAdminFeedback).toHaveBeenCalledWith('fb-1', { status: 'triaged' }),
    );
    expect(vi.mocked(listAdminFeedback).mock.calls).toHaveLength(1);
  });

  it('removes a resolved report from the needs-action inbox', async () => {
    vi.mocked(patchAdminFeedback).mockResolvedValue({
      ok: true,
      status: 200,
      data: makeRecord({ status: 'resolved' }),
    });
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByText('Run button spins forever'));

    const report = screen.getByTestId('panel-report');
    fireEvent.change(within(report).getByDisplayValue('New'), { target: { value: 'resolved' } });

    expect(await within(inbox).findByText('No reports match needs action only.')).toBeTruthy();
    expect(within(inbox).queryByText('Run button spins forever')).toBeNull();
    expect(within(screen.getByTestId('panel-report')).getByText('Select a report')).toBeTruthy();
  });

  it('keeps an unsent reply on screen when resolving drops the report from the queue', async () => {
    // Resolving cleared the selection, which unmounted the composer and threw
    // the half-written customer reply away without asking.
    vi.mocked(patchAdminFeedback).mockResolvedValue({
      ok: true,
      status: 200,
      data: makeRecord({ status: 'resolved' }),
    });
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByText('Run button spins forever'));
    const report = screen.getByTestId('panel-report');
    fireEvent.change(within(report).getByLabelText('Reply to the reporter'), {
      target: { value: 'Half a reply' },
    });
    fireEvent.click(screen.getByRole('tab', { name: 'Workflow' }));
    fireEvent.change(within(report).getByDisplayValue('New'), { target: { value: 'resolved' } });

    expect(await within(inbox).findByText('No reports match needs action only.')).toBeTruthy();
    expect(within(report).queryByText('Select a report')).toBeNull();
    expect(within(report).getByDisplayValue('Resolved')).toBeTruthy();
    expect(
      (within(report).getByLabelText('Reply to the reporter') as HTMLTextAreaElement).value,
    ).toBe('Half a reply');
  });

  it('keeps an unsent reply on screen when an inbox refresh fails', async () => {
    vi.mocked(listAdminFeedback)
      .mockResolvedValueOnce({ rows: [makeRecord()], total: 1 })
      .mockRejectedValue(new Error('Inbox is offline'));
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByText('Run button spins forever'));
    const report = screen.getByTestId('panel-report');
    fireEvent.change(within(report).getByLabelText('Reply to the reporter'), {
      target: { value: 'Half a reply' },
    });

    fireEvent.click(screen.getByTitle('Reload the inbox and the pulse'));
    expect(await within(inbox).findByRole('alert')).toBeTruthy();
    expect(
      (within(report).getByLabelText('Reply to the reporter') as HTMLTextAreaElement).value,
    ).toBe('Half a reply');
  });

  it('re-enables report controls when a mutation rejects', async () => {
    vi.mocked(patchAdminFeedback).mockRejectedValue(new Error('Network unavailable'));
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByText('Run button spins forever'));

    const report = screen.getByTestId('panel-report');
    const status = within(report).getByDisplayValue('New') as HTMLSelectElement;
    fireEvent.change(status, { target: { value: 'triaged' } });

    await waitFor(() => expect(status.disabled).toBe(false));
    expect(await screen.findByText('Network unavailable')).toBeTruthy();
  });

  it('saves an internal note only when it actually changed', async () => {
    vi.mocked(patchAdminFeedback).mockResolvedValue({
      ok: true,
      status: 200,
      data: makeRecord({ adminNote: 'Reproduced on Safari' }),
    });
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByText('Run button spins forever'));

    const note = within(screen.getByTestId('panel-report')).getByPlaceholderText(
      'Context for whoever picks this up',
    );
    fireEvent.blur(note);
    expect(patchAdminFeedback).not.toHaveBeenCalled();

    fireEvent.change(note, { target: { value: 'Reproduced on Safari' } });
    fireEvent.blur(note);
    await waitFor(() =>
      expect(patchAdminFeedback).toHaveBeenCalledWith('fb-1', {
        adminNote: 'Reproduced on Safari',
      }),
    );
  });

  it('confirms a single delete through the shared dialog and backfills the page', async () => {
    vi.mocked(deleteAdminFeedback).mockResolvedValue({ ok: true, status: 204, data: null });
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByText('Run button spins forever'));

    fireEvent.click(within(screen.getByTestId('panel-report')).getByText('Delete report'));
    expect(deleteAdminFeedback).not.toHaveBeenCalled();

    const dialog = await screen.findByRole('dialog', { name: 'Delete FB-7K2QMX?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete permanently' }));
    expect(deleteAdminFeedback).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'FB-7K2QMX' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete permanently' }));

    await waitFor(() => expect(deleteAdminFeedback).toHaveBeenCalledWith('fb-1'));
    // A shrunken page is refilled rather than left with a hole under a full header.
    await waitFor(() => expect(vi.mocked(listAdminFeedback).mock.calls).toHaveLength(2));
  });

  it('steps back a page when a delete empties the last one', async () => {
    let deleted = false;
    vi.mocked(listAdminFeedback).mockImplementation(async (params) => {
      if (params?.start === 50)
        return { rows: deleted ? [] : [makeRecord()], total: deleted ? 50 : 51 };
      return {
        rows: [makeRecord({ id: 'fb-first', reference: 'FB-FIRST', subject: 'First page row' })],
        total: deleted ? 50 : 51,
      };
    });
    vi.mocked(deleteAdminFeedback).mockImplementation(async () => {
      deleted = true;
      return { ok: true, status: 204, data: null };
    });
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByRole('button', { name: 'Next' }));
    fireEvent.click(await within(inbox).findByText('Run button spins forever'));
    fireEvent.click(within(screen.getByTestId('panel-report')).getByText('Delete report'));
    const dialog = await screen.findByRole('dialog', { name: 'Delete FB-7K2QMX?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete permanently' }));
    expect(deleteAdminFeedback).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'FB-7K2QMX' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete permanently' }));

    expect(await within(inbox).findByText('First page row')).toBeTruthy();
    expect(vi.mocked(listAdminFeedback).mock.calls.at(-1)?.[0]).toMatchObject({ start: 0 });
  });

  it('hides deletion from support, matching the server-side guard', async () => {
    mockProfile = makeProfile('support');
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByText('Run button spins forever'));

    const report = screen.getByTestId('panel-report');
    await within(report).findByText('FB-7K2QMX');
    expect(within(report).queryByText('Delete report')).toBeNull();
  });

  it('hides deletion from an admin with a view-only feedback grant', async () => {
    mockProfile = { ...makeProfile('admin'), admin_modules: { feedback: 'view' } };
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByText('Run button spins forever'));

    const report = screen.getByTestId('panel-report');
    await within(report).findByText('FB-7K2QMX');
    expect(within(report).queryByText('Delete report')).toBeNull();
  });

  it('tells a view-only grant why triage is off and hides the bulk bar', async () => {
    mockProfile = { ...makeProfile('admin'), admin_modules: { feedback: 'view' } };
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    await within(inbox).findByText('Run button spins forever');
    expect(within(inbox).getByText('Read-only: triage requires Feedback manage.')).toBeTruthy();
    expect(within(inbox).queryByLabelText('Select FB-7K2QMX')).toBeNull();
    expect(within(inbox).queryByLabelText('Select every report on this page')).toBeNull();

    fireEvent.click(within(inbox).getByText('Run button spins forever'));
    const report = screen.getByTestId('panel-report');
    await within(report).findByText('FB-7K2QMX');
    expect(within(report).getByText('Read-only: triage requires Feedback manage.')).toBeTruthy();
    expect((within(report).getByDisplayValue('New') as HTMLSelectElement).disabled).toBe(true);
    const composer = within(report).getByLabelText('Reply to the reporter') as HTMLTextAreaElement;
    expect(composer.disabled).toBe(true);
    expect(composer.placeholder).toBe('Replying needs Feedback manage access');
    expect(within(report).getByText('Read-only: replying requires Feedback manage')).toBeTruthy();
  });

  it('saves the customer-visible resolution only on an explicit Save', async () => {
    vi.mocked(patchAdminFeedback).mockResolvedValue({
      ok: true,
      status: 200,
      data: makeRecord({ resolution: 'Fixed in 1.2' }),
    });
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByText('Run button spins forever'));

    const report = screen.getByTestId('panel-report');
    await within(report).findByText('FB-7K2QMX');
    fireEvent.click(screen.getByRole('tab', { name: 'Workflow' }));
    const resolution = within(report).getByPlaceholderText(
      "What changed, in the reporter's language",
    ) as HTMLTextAreaElement;
    const save = within(report).getByRole('button', {
      name: 'Save resolution',
    }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);

    fireEvent.change(resolution, { target: { value: 'Fixed in 1.2' } });
    fireEvent.blur(resolution);
    expect(patchAdminFeedback).not.toHaveBeenCalled();
    expect(hasAdminUnsavedChanges(testRuntime)).toBe(true);

    fireEvent.click(within(report).getByRole('button', { name: 'Cancel' }));
    expect(resolution.value).toBe('');
    expect(hasAdminUnsavedChanges(testRuntime)).toBe(false);

    fireEvent.change(resolution, { target: { value: 'Fixed in 1.2' } });
    fireEvent.click(save);
    await waitFor(() =>
      expect(patchAdminFeedback).toHaveBeenCalledWith('fb-1', { resolution: 'Fixed in 1.2' }),
    );
    await waitFor(() => expect(hasAdminUnsavedChanges(testRuntime)).toBe(false));
  });

  it('names the operator a report is assigned to', async () => {
    vi.mocked(listFeedbackAssignees).mockResolvedValue([
      { id: 'admin-2', name: 'Grace Hopper', email: 'grace@example.com' },
    ]);
    vi.mocked(listAdminFeedback).mockResolvedValue({
      rows: [makeRecord({ assigneeProfileId: 'admin-2' })],
      total: 1,
    });
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByText('Run button spins forever'));
    const report = screen.getByTestId('panel-report');
    // Once on the chip and once as the assignee picker's option.
    expect((await within(report).findAllByText('Grace Hopper')).length).toBeGreaterThan(0);
    expect(within(report).queryByText('Assigned')).toBeNull();
  });

  it('confirms a patch that keeps the row and one that drops it', async () => {
    vi.mocked(patchAdminFeedback).mockResolvedValue({
      ok: true,
      status: 200,
      data: makeRecord({ status: 'triaged' }),
    });
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByText('Run button spins forever'));

    fireEvent.change(within(screen.getByTestId('panel-report')).getByDisplayValue('New'), {
      target: { value: 'triaged' },
    });
    expect(await screen.findByText('Report updated')).toBeTruthy();

    vi.mocked(patchAdminFeedback).mockResolvedValue({
      ok: true,
      status: 200,
      data: makeRecord({ status: 'resolved' }),
    });
    fireEvent.change(within(screen.getByTestId('panel-report')).getByDisplayValue('Triaged'), {
      target: { value: 'resolved' },
    });
    expect(await screen.findByText('Report updated — no longer matches your filters')).toBeTruthy();
  });

  it('seeds priority and unresolved from a dashboard deep link', async () => {
    renderWorkbench('/feedback?priority=high&unresolved=1');
    await waitFor(() => expect(listAdminFeedback).toHaveBeenCalled());
    expect(vi.mocked(listAdminFeedback).mock.calls[0]?.[0]).toMatchObject({
      priority: 'high',
      unresolved: true,
    });
  });

  it('opens a report named by ?open= even when it is not on the page', async () => {
    vi.mocked(getAdminFeedback).mockResolvedValue(
      makeRecord({ id: 'fb-9', reference: 'FB-DEEPLINK', subject: 'Linked from the dashboard' }),
    );
    renderWorkbench('/feedback?open=fb-9');
    await waitFor(() => expect(getAdminFeedback).toHaveBeenCalledWith('fb-9'));
    expect(await within(screen.getByTestId('panel-report')).findByText('FB-DEEPLINK')).toBeTruthy();
  });

  it('distinguishes partial page selection without opening the report or changing its status', async () => {
    vi.mocked(listAdminFeedback).mockResolvedValue({
      rows: [makeRecord(), makeRecord({ id: 'fb-2', reference: 'FB-2', subject: 'Second' })],
      total: 2,
    });
    renderWorkbench();
    const inbox = within(await screen.findByTestId('panel-inbox'));
    const second = await inbox.findByRole('checkbox', { name: 'Select FB-2' });
    const all = inbox.getByRole('checkbox', {
      name: 'Select every report on this page',
    }) as HTMLInputElement;
    fireEvent.click(second);
    expect(all.indeterminate).toBe(true);
    expect(inbox.getByText('Second').closest('tr')?.getAttribute('aria-selected')).toBe('false');
    fireEvent.click(all);
    expect(all.checked).toBe(true);
    expect(all.indeterminate).toBe(false);
    fireEvent.click(all);
    expect(all.checked).toBe(false);
    expect(all.indeterminate).toBe(false);
    expect(bulkPatchAdminFeedback).not.toHaveBeenCalled();
  });

  it('bulk-sets the status of every selected row in one request with one stats refresh', async () => {
    vi.mocked(listAdminFeedback).mockResolvedValue({
      rows: [makeRecord(), makeRecord({ id: 'fb-2', reference: 'FB-2', subject: 'Second' })],
      total: 2,
    });
    vi.mocked(bulkPatchAdminFeedback).mockResolvedValue(
      bulkOk([
        makeRecord({ status: 'triaged' }),
        makeRecord({ id: 'fb-2', reference: 'FB-2', status: 'triaged' }),
      ]),
    );
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    await within(inbox).findByText('Run button spins forever');

    fireEvent.click(within(inbox).getByLabelText('Select every report on this page'));
    fireEvent.change(within(inbox).getByLabelText('Set status for the selected reports'), {
      target: { value: 'triaged' },
    });

    await waitFor(() => expect(bulkPatchAdminFeedback).toHaveBeenCalledTimes(1));
    expect(bulkPatchAdminFeedback).toHaveBeenCalledWith(['fb-1', 'fb-2'], { status: 'triaged' });
    expect(patchAdminFeedback).not.toHaveBeenCalled();
    // One refresh for the whole batch, not one per row.
    await waitFor(() => expect(fetchAdminFeedbackStats).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('2 reports updated')).toBeTruthy();
  });

  it('claims a report for the signed-in operator', async () => {
    vi.mocked(patchAdminFeedback).mockResolvedValue({
      ok: true,
      status: 200,
      data: makeRecord({ assigneeProfileId: 'admin-1' }),
    });
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByText('Run button spins forever'));

    fireEvent.click(within(screen.getByTestId('panel-report')).getByText('Take it'));
    await waitFor(() =>
      expect(patchAdminFeedback).toHaveBeenCalledWith('fb-1', { assigneeProfileId: 'admin-1' }),
    );
    expect(await within(screen.getByTestId('panel-report')).findByText('Mine')).toBeTruthy();
  });

  it('flags every open report waiting on an operator', async () => {
    vi.mocked(listAdminFeedback).mockResolvedValue({
      rows: [
        makeRecord({ lastReplyRole: 'reporter' }),
        makeRecord({ id: 'fb-2' }),
        makeRecord({ id: 'fb-3', lastReplyRole: 'operator' }),
      ],
      total: 3,
    });
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    expect(await within(inbox).findAllByText('Awaiting us')).toHaveLength(2);
  });

  it('asks the server for threads awaiting our reply, and offers email search', async () => {
    renderWorkbench();
    const filters = await openFilters();
    expect(screen.getByPlaceholderText(/email/i)).toBeTruthy();

    fireEvent.click(within(filters).getByLabelText('Awaiting our reply'));
    await waitFor(() =>
      expect(vi.mocked(listAdminFeedback).mock.calls.at(-1)?.[0]).toMatchObject({ awaiting: true }),
    );

    // Off again means the param is absent, not `awaiting: false`.
    fireEvent.click(within(filters).getByLabelText('Awaiting our reply'));
    await waitFor(() =>
      expect(vi.mocked(listAdminFeedback).mock.calls.at(-1)?.[0]).not.toHaveProperty('awaiting'),
    );
  });

  it('keeps a never-answered report in the awaiting queue after an in-place patch', async () => {
    // last_reply_role is '' until someone replies, and that is still our ball.
    vi.mocked(patchAdminFeedback).mockResolvedValue({
      ok: true,
      status: 200,
      data: makeRecord({ status: 'triaged', lastReplyRole: '' }),
    });
    renderWorkbench();
    const filters = await openFilters();
    fireEvent.click(within(filters).getByLabelText('Awaiting our reply'));
    await waitFor(() =>
      expect(vi.mocked(listAdminFeedback).mock.calls.at(-1)?.[0]).toMatchObject({ awaiting: true }),
    );

    const inbox = screen.getByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByText('Run button spins forever'));
    fireEvent.change(within(screen.getByTestId('panel-report')).getByDisplayValue('New'), {
      target: { value: 'triaged' },
    });

    expect(await screen.findByText('Report updated')).toBeTruthy();
    expect(within(inbox).getByText('Run button spins forever')).toBeTruthy();
  });

  it('keeps a closed report the awaiting filter still matches server-side', async () => {
    // The server's `awaiting` clause is last_reply_role only — no status
    // condition — so narrowing it here would evict a row Apply brings back.
    vi.mocked(listAdminFeedback).mockResolvedValue({
      rows: [makeRecord({ status: 'resolved', lastReplyRole: 'reporter' })],
      total: 1,
    });
    vi.mocked(patchAdminFeedback).mockResolvedValue({
      ok: true,
      status: 200,
      data: makeRecord({ status: 'resolved', lastReplyRole: 'reporter', priority: 'high' }),
    });
    renderWorkbench();
    const filters = await openFilters();
    fireEvent.click(within(filters).getByLabelText('Needs action only'));
    fireEvent.click(within(filters).getByLabelText('Awaiting our reply'));
    await waitFor(() =>
      expect(vi.mocked(listAdminFeedback).mock.calls.at(-1)?.[0]).toMatchObject({ awaiting: true }),
    );

    const inbox = screen.getByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByText('Run button spins forever'));
    fireEvent.change(within(screen.getByTestId('panel-report')).getByDisplayValue('Normal'), {
      target: { value: 'high' },
    });

    expect(await screen.findByText('Report updated')).toBeTruthy();
    expect(within(inbox).getByText('Run button spins forever')).toBeTruthy();
  });

  it('keeps the report on screen when a reply drops it out of the queue', async () => {
    supportThreadApi.replyToAdminFeedback.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        id: 'reply-9',
        feedbackId: 'fb-1',
        authorRole: 'operator',
        body: 'Fix is on the way',
        createdAt: '2026-07-28T11:00:00Z',
      },
    });
    vi.mocked(listAdminFeedback)
      .mockResolvedValueOnce({ rows: [makeRecord({ lastReplyRole: 'reporter' })], total: 1 })
      .mockResolvedValue({ rows: [], total: 0 });
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByText('Run button spins forever'));

    const report = screen.getByTestId('panel-report');
    fireEvent.change(within(report).getByLabelText('Reply to the reporter'), {
      target: { value: 'Fix is on the way' },
    });
    fireEvent.click(within(report).getByRole('button', { name: /Send reply/ }));

    expect(await within(inbox).findByText('No reports match needs action only.')).toBeTruthy();
    // The thread the operator just wrote into must survive the refetch.
    const after = screen.getByTestId('panel-report');
    expect(within(after).getByText('Fix is on the way')).toBeTruthy();
    expect(within(after).queryByText('Select a report')).toBeNull();
    expect(await screen.findByText('Replied — this thread left your current queue')).toBeTruthy();
  });

  it('reports the saved reply honestly when email delivery fails', async () => {
    const contact = makeRecord({
      allowContact: true,
      contactEmail: 'ada@example.com',
      replies: [],
    });
    vi.mocked(listAdminFeedback).mockResolvedValue({ rows: [contact], total: 1 });
    supportThreadApi.replyToAdminFeedback.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        id: 'reply-9',
        feedbackId: 'fb-1',
        authorRole: 'operator',
        body: 'Fix is on the way',
        createdAt: '2026-07-28T11:00:00Z',
        emailSent: false,
        emailError: 'mailer unavailable',
      },
    });
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByText('Run button spins forever'));
    const report = screen.getByTestId('panel-report');
    fireEvent.change(within(report).getByLabelText('Reply to the reporter'), {
      target: { value: 'Fix is on the way' },
    });
    fireEvent.click(within(report).getByRole('button', { name: /Send reply/ }));

    expect(
      await screen.findByText('Reply saved; email delivery failed: mailer unavailable'),
    ).toBeTruthy();
    expect(within(report).getByText('not delivered')).toBeTruthy();
    expect(within(report).getByText('Email delivery failed: mailer unavailable')).toBeTruthy();
    expect(screen.queryByText(/Replied — emailed to/)).toBeNull();
  });

  it('shows email success only when the returned reply confirms delivery', async () => {
    const contact = makeRecord({
      allowContact: true,
      contactEmail: 'ada@example.com',
      replies: [],
    });
    vi.mocked(listAdminFeedback).mockResolvedValue({ rows: [contact], total: 1 });
    supportThreadApi.replyToAdminFeedback.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        id: 'reply-10',
        feedbackId: 'fb-1',
        authorRole: 'operator',
        body: 'Delivered answer',
        createdAt: '2026-07-28T11:05:00Z',
        emailSent: true,
      },
    });
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByText('Run button spins forever'));
    const report = screen.getByTestId('panel-report');
    fireEvent.change(within(report).getByLabelText('Reply to the reporter'), {
      target: { value: 'Delivered answer' },
    });
    fireEvent.click(within(report).getByRole('button', { name: /Send reply/ }));

    expect(await screen.findByText('Replied — emailed to ada@example.com')).toBeTruthy();
    expect(within(report).getByLabelText('Delivered by email')).toBeTruthy();
  });

  it('drops the awaiting-us chip from the pinned report once the reply lands', async () => {
    supportThreadApi.replyToAdminFeedback.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        id: 'reply-9',
        feedbackId: 'fb-1',
        authorRole: 'operator',
        body: 'Fix is on the way',
        createdAt: '2026-07-28T11:00:00Z',
      },
    });
    vi.mocked(listAdminFeedback)
      .mockResolvedValueOnce({ rows: [makeRecord({ lastReplyRole: 'reporter' })], total: 1 })
      .mockResolvedValue({ rows: [], total: 0 });
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByText('Run button spins forever'));

    const report = screen.getByTestId('panel-report');
    expect(within(report).getByText('Awaiting us')).toBeTruthy();
    fireEvent.change(within(report).getByLabelText('Reply to the reporter'), {
      target: { value: 'Fix is on the way' },
    });
    fireEvent.click(within(report).getByRole('button', { name: /Send reply/ }));

    await waitFor(() =>
      expect(within(screen.getByTestId('panel-report')).queryByText('Awaiting us')).toBeNull(),
    );
  });

  it('asks before a row switch throws away an unsent reply', async () => {
    vi.mocked(listAdminFeedback).mockResolvedValue({
      rows: [makeRecord(), makeRecord({ id: 'fb-2', reference: 'FB-2', subject: 'Second' })],
      total: 2,
    });
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByText('Run button spins forever'));
    fireEvent.change(
      within(screen.getByTestId('panel-report')).getByLabelText('Reply to the reporter'),
      { target: { value: 'Half a reply' } },
    );

    fireEvent.click(within(inbox).getByText('Second'));
    const dialog = await screen.findByRole('dialog', { name: 'Discard unsaved changes?' });
    expect(
      within(screen.getByTestId('panel-report')).getByText('Run button spins forever'),
    ).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Discard and switch' }));
    await waitFor(() =>
      expect(within(screen.getByTestId('panel-report')).getByText('Second')).toBeTruthy(),
    );
  });

  it('asks before a row switch throws away an unsaved resolution', async () => {
    vi.mocked(listAdminFeedback).mockResolvedValue({
      rows: [makeRecord(), makeRecord({ id: 'fb-2', reference: 'FB-2', subject: 'Second' })],
      total: 2,
    });
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByText('Run button spins forever'));
    fireEvent.click(screen.getByRole('tab', { name: 'Workflow' }));
    fireEvent.change(
      within(screen.getByTestId('panel-report')).getByPlaceholderText(
        "What changed, in the reporter's language",
      ),
      { target: { value: 'Half a resolution' } },
    );

    fireEvent.click(within(inbox).getByText('Second'));
    expect(await screen.findByRole('dialog', { name: 'Discard unsaved changes?' })).toBeTruthy();
    expect(screen.getByDisplayValue('Half a resolution')).toBeTruthy();
  });

  it('keeps a resolution draft when the internal note save lands', async () => {
    let releaseNote!: (value: Awaited<ReturnType<typeof patchAdminFeedback>>) => void;
    vi.mocked(patchAdminFeedback).mockReturnValue(
      new Promise((resolve) => {
        releaseNote = resolve;
      }),
    );
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByText('Run button spins forever'));
    fireEvent.click(screen.getByRole('tab', { name: 'Workflow' }));
    const report = screen.getByTestId('panel-report');
    const note = within(report).getByPlaceholderText('Context for whoever picks this up');
    fireEvent.change(note, { target: { value: 'Seen on Safari' } });
    fireEvent.blur(note);
    const resolution = within(report).getByPlaceholderText(
      "What changed, in the reporter's language",
    ) as HTMLTextAreaElement;
    fireEvent.change(resolution, { target: { value: 'Typed while the note saved' } });

    await act(async () => {
      releaseNote({ ok: true, status: 200, data: makeRecord({ adminNote: 'Seen on Safari' }) });
    });
    expect(resolution.value).toBe('Typed while the note saved');
  });

  it('drops a report handed to a colleague from the assigned-to-me view', async () => {
    const mine = makeRecord({ assigneeProfileId: 'admin-1' });
    vi.mocked(listAdminFeedback).mockResolvedValue({ rows: [mine], total: 1 });
    vi.mocked(patchAdminFeedback).mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...mine, assigneeProfileId: 'admin-2' },
    });
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    await within(inbox).findByText('Run button spins forever');
    fireEvent.click(within(await openFilters()).getByLabelText('Assigned to me'));
    await waitFor(() =>
      expect(listAdminFeedback).toHaveBeenLastCalledWith(
        expect.objectContaining({ assignee: 'me' }),
      ),
    );
    fireEvent.click(await within(inbox).findByText('Run button spins forever'));
    fireEvent.click(screen.getByRole('tab', { name: 'Workflow' }));
    fireEvent.change(within(screen.getByTestId('panel-report')).getByLabelText('Assignee'), {
      target: { value: 'admin-2' },
    });

    await waitFor(() => expect(within(inbox).queryByText('Run button spins forever')).toBeNull());
  });

  it('keeps the open report and its queue in the URL', async () => {
    renderWorkbench('/feedback?queue=internal');
    const inbox = await screen.findByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByText('Run button spins forever'));
    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe('?queue=internal&open=fb-1'),
    );

    fireEvent.change(within(await openFilters()).getByLabelText('Queue'), {
      target: { value: 'customer' },
    });
    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe('?queue=customer&open=fb-1'),
    );
  });

  it('tells an empty page apart from an empty inbox', async () => {
    vi.mocked(listAdminFeedback).mockResolvedValue({ rows: [], total: 30 });
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    expect(await within(inbox).findByText('0 of 30 on this page')).toBeTruthy();
    expect(within(inbox).queryByText('0 reports')).toBeNull();
  });

  it('clears every narrowing filter from the empty inbox', async () => {
    vi.mocked(listAdminFeedback).mockResolvedValue({ rows: [], total: 0 });
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    fireEvent.change(within(await openFilters()).getByLabelText('Priority'), {
      target: { value: 'urgent' },
    });
    expect(
      await within(inbox).findByText('No reports match priority urgent + needs action only.'),
    ).toBeTruthy();

    fireEvent.click(within(inbox).getByRole('button', { name: 'Clear filters' }));
    await waitFor(() =>
      expect(vi.mocked(listAdminFeedback).mock.calls.at(-1)?.[0]).not.toMatchObject({
        priority: 'urgent',
      }),
    );
    expect(await within(inbox).findByText('Nothing in the inbox.')).toBeTruthy();
  });

  it('changes a filter off page one with a single request for the first page', async () => {
    vi.mocked(listAdminFeedback).mockResolvedValue({ rows: [makeRecord()], total: 120 });
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByRole('button', { name: 'Next' }));
    await waitFor(() =>
      expect(vi.mocked(listAdminFeedback).mock.calls.at(-1)?.[0]).toMatchObject({ start: 50 }),
    );

    vi.mocked(listAdminFeedback).mockClear();
    fireEvent.change(within(await openFilters()).getByLabelText('Priority'), {
      target: { value: 'urgent' },
    });
    await waitFor(() => expect(listAdminFeedback).toHaveBeenCalled());

    // The reset used to land an effect later, after a request for the old page.
    expect(vi.mocked(listAdminFeedback).mock.calls).toHaveLength(1);
    expect(vi.mocked(listAdminFeedback).mock.calls[0]?.[0]).toMatchObject({
      start: 0,
      priority: 'urgent',
    });
  });

  it('keeps the bulk selection across a refetch that returns the same rows', async () => {
    vi.mocked(listAdminFeedback).mockResolvedValue({
      rows: [makeRecord(), makeRecord({ id: 'fb-2', reference: 'FB-2', subject: 'Second' })],
      total: 2,
    });
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByLabelText('Select FB-2'));
    expect(within(inbox).getByText('1 selected')).toBeTruthy();

    const filters = await openFilters();
    fireEvent.click(within(filters).getByText('Done'));
    await waitFor(() => expect(vi.mocked(listAdminFeedback).mock.calls).toHaveLength(2));
    expect(within(inbox).getByText('1 selected')).toBeTruthy();
  });

  it('seeds the awaiting queue from a dashboard tile link', async () => {
    renderWorkbench('/feedback?awaiting=1');
    await waitFor(() => expect(listAdminFeedback).toHaveBeenCalled());
    expect(vi.mocked(listAdminFeedback).mock.calls[0]?.[0]).toMatchObject({ awaiting: true });
    const toggle = within(await openFilters()).getByLabelText(
      'Awaiting our reply',
    ) as HTMLInputElement;
    expect(toggle.checked).toBe(true);
  });

  it('drops hidden bulk selections when the assigned-to-me view changes', async () => {
    vi.mocked(listAdminFeedback).mockResolvedValue({
      rows: [
        makeRecord({ assigneeProfileId: 'admin-1' }),
        makeRecord({ id: 'fb-2', reference: 'FB-2' }),
      ],
      total: 2,
    });
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByLabelText('Select FB-2'));
    expect(within(inbox).getByText('1 selected')).toBeTruthy();

    fireEvent.click(within(await openFilters()).getByLabelText('Assigned to me'));
    await waitFor(() => expect(within(inbox).queryByText('1 selected')).toBeNull());
  });

  it('says a deep-linked report could not be opened, and retries it', async () => {
    vi.mocked(getAdminFeedback)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(makeRecord({ id: 'fb-9', reference: 'FB-DEEPLINK' }));
    renderWorkbench('/feedback?open=fb-9');

    const report = await screen.findByTestId('panel-report');
    expect(await within(report).findByText(/could not be opened/)).toBeTruthy();

    fireEvent.click(within(report).getByRole('button', { name: 'Retry' }));
    expect(await within(screen.getByTestId('panel-report')).findByText('FB-DEEPLINK')).toBeTruthy();
  });

  it('makes a rejected deep-link read retryable', async () => {
    vi.mocked(getAdminFeedback)
      .mockRejectedValueOnce(new Error('report transport failed'))
      .mockResolvedValueOnce(makeRecord({ id: 'fb-9', reference: 'FB-RETRIED' }));
    renderWorkbench('/feedback?open=fb-9');

    const report = await screen.findByTestId('panel-report');
    const failure = await within(report).findByRole('alert');
    expect(failure.textContent).toContain('could not be opened');
    fireEvent.click(within(report).getByRole('button', { name: 'Retry' }));
    expect(await within(report).findByText('FB-RETRIED')).toBeTruthy();
  });

  it('asks the server for the assigned-to-me view and explains an empty one', async () => {
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    await within(inbox).findByText('Run button spins forever');
    vi.mocked(listAdminFeedback).mockResolvedValueOnce({ rows: [], total: 0 });

    fireEvent.click(within(await openFilters()).getByLabelText('Assigned to me'));
    await waitFor(() =>
      expect(listAdminFeedback).toHaveBeenLastCalledWith(
        expect.objectContaining({ assignee: 'me', start: 0 }),
      ),
    );
    expect(await within(inbox).findByText(/Nothing in this queue is assigned to you/)).toBeTruthy();

    fireEvent.click(within(inbox).getByRole('button', { name: 'Show all' }));
    expect(await within(inbox).findByText('Run button spins forever')).toBeTruthy();
  });

  it('names an anonymous reporter who left a reachable address', async () => {
    vi.mocked(listAdminFeedback).mockResolvedValue({
      rows: [makeRecord({ profileEmail: '', allowContact: true, contactEmail: 'ada@example.com' })],
      total: 1,
    });
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    expect(await within(inbox).findByText(/pad · workspace · ada@example.com/)).toBeTruthy();
  });

  it('announces the inbox reload instead of showing a bare spinner', async () => {
    let release!: (value: { rows: AdminFeedbackRecord[]; total: number }) => void;
    vi.mocked(listAdminFeedback).mockReturnValue(
      new Promise((resolve) => {
        release = resolve;
      }),
    );
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    expect(within(inbox).getByRole('status').textContent).toContain('Loading reports…');

    await act(async () => {
      release({ rows: [makeRecord()], total: 1 });
    });
    expect(within(inbox).queryByText('Loading reports…')).toBeNull();
  });

  it('reloads the inbox and the pulse from the console bar', async () => {
    renderWorkbench();
    await waitFor(() => expect(listAdminFeedback).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByTitle('Reload the inbox and the pulse'));
    await waitFor(() => expect(listAdminFeedback).toHaveBeenCalledTimes(2));
    expect(fetchAdminFeedbackStats).toHaveBeenCalledTimes(2);
  });

  it('recovers the inbox inline after its initial request fails', async () => {
    vi.mocked(listAdminFeedback)
      .mockRejectedValueOnce(new Error('Inbox is offline'))
      .mockResolvedValueOnce({ rows: [makeRecord()], total: 1 });
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');

    const failure = await within(inbox).findByRole('alert');
    expect(failure.textContent).toContain('Inbox is offline');
    fireEvent.click(within(failure).getByRole('button', { name: 'Retry' }));

    expect(await within(inbox).findByText('Run button spins forever')).toBeTruthy();
  });

  it('shows a failed support-thread read and retries it without a network leak', async () => {
    supportThreadApi.getAdminFeedback.mockResolvedValueOnce(null).mockResolvedValueOnce(
      makeRecord({
        replies: [
          {
            id: 'reply-1',
            feedbackId: 'fb-1',
            authorRole: 'reporter',
            body: 'One more detail',
            createdAt: '2026-07-28T10:00:00Z',
          },
        ],
      }),
    );
    renderWorkbench();
    fireEvent.click(
      await within(screen.getByTestId('panel-inbox')).findByText('Run button spins forever'),
    );

    expect(await screen.findByText('Could not load the conversation.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('One more detail')).toBeTruthy();
  });

  it('does not leave a carried thread spinning behind an abandoned read', async () => {
    vi.mocked(listAdminFeedback).mockResolvedValue({
      rows: [
        makeRecord(),
        makeRecord({
          id: 'fb-2',
          reference: 'FB-2',
          subject: 'Second report',
          replies: [
            {
              id: 'reply-2',
              feedbackId: 'fb-2',
              authorRole: 'reporter',
              body: 'Carried reply',
              createdAt: '2026-07-28T10:00:00Z',
            },
          ],
        }),
      ],
      total: 2,
    });
    // The first report's thread read never answers.
    supportThreadApi.getAdminFeedback.mockReturnValueOnce(new Promise(() => undefined));
    renderWorkbench();
    const inbox = screen.getByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByText('Run button spins forever'));
    expect(await screen.findByText('Loading thread…')).toBeTruthy();

    fireEvent.click(within(inbox).getByText('Second report'));
    expect(await screen.findByText('Carried reply')).toBeTruthy();
    expect(screen.queryByText('Loading thread…')).toBeNull();
  });

  it('turns a rejected support-thread read into the same retryable error state', async () => {
    supportThreadApi.getAdminFeedback
      .mockRejectedValueOnce(new Error('thread transport failed'))
      .mockResolvedValueOnce(makeRecord({ replies: [] }));
    renderWorkbench();
    fireEvent.click(
      await within(screen.getByTestId('panel-inbox')).findByText('Run button spins forever'),
    );

    const failure = await screen.findByRole('alert');
    expect(failure.textContent).toContain('Could not load the conversation.');
    fireEvent.click(within(failure).getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText(/Nothing sent yet/)).toBeTruthy();
  });

  it('says the pulse failed instead of spinning forever', async () => {
    vi.mocked(fetchAdminFeedbackStats).mockResolvedValue(null);
    renderWorkbench();
    const pulse = await screen.findByTestId('panel-pulse');
    expect(await within(pulse).findByText('Could not load the pulse.')).toBeTruthy();

    vi.mocked(fetchAdminFeedbackStats).mockResolvedValue({
      total: 1,
      open: 1,
      last7Days: 1,
      byStatus: { new: 1 },
      byKind: { bug: 1 },
      byApp: { pad: 1 },
      byPriority: { normal: 1 },
      daily: [{ day: '2026-07-28', count: 1 }],
    });
    fireEvent.click(within(pulse).getByText('Retry'));
    expect(await within(pulse).findByText('Bug 1')).toBeTruthy();
  });

  it('summarizes the inbox pulse', async () => {
    renderWorkbench();
    const pulse = await screen.findByTestId('panel-pulse');
    await waitFor(() => expect(within(pulse).getByText('5')).toBeTruthy());
    expect(within(pulse).getByText('Bug 8')).toBeTruthy();
  });

  it('shows the attached capture, pointed at the operator-only endpoint', async () => {
    vi.mocked(listAdminFeedback).mockResolvedValue({
      rows: [makeRecord({ hasScreenshot: true })],
      total: 1,
    });
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    // The inbox flags a capture in the same chip vocabulary as every other signal.
    expect(await within(inbox).findByText('Capture')).toBeTruthy();

    fireEvent.click(within(inbox).getByText('Run button spins forever'));
    const context = screen.getByTestId('panel-context');
    const capture = (await within(context).findByAltText(
      'Screen capture attached to FB-7K2QMX',
    )) as HTMLImageElement;

    expect(capture.getAttribute('src')).toBe(adminFeedbackScreenshotUrl('fb-1'));
    expect(capture.getAttribute('src')).toContain('/api/admin/feedback/fb-1/screenshot');
    expect(capture.getAttribute('loading')).toBe('lazy');
    // Enter/Space come free from a real button rather than a keydown handler.
    expect(capture.closest('button')).toBeTruthy();
  });

  it('renders no capture for a report that never carried one', async () => {
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByText('Run button spins forever'));

    const context = screen.getByTestId('panel-context');
    // The base record leaves hasScreenshot undefined; false must read the same.
    expect(within(context).queryByAltText(/Screen capture attached/)).toBeNull();
    expect(within(context).queryByText('Capture')).toBeNull();
    expect(within(inbox).queryByText('Capture')).toBeNull();

    cleanup();
    testRuntime.dispose();
    testRuntime = createTestRuntime();
    vi.mocked(listAdminFeedback).mockResolvedValue({
      rows: [makeRecord({ hasScreenshot: false })],
      total: 1,
    });
    renderWorkbench();
    const inbox2 = await screen.findByTestId('panel-inbox');
    fireEvent.click(await within(inbox2).findByText('Run button spins forever'));
    expect(
      within(screen.getByTestId('panel-context')).queryByAltText(/Screen capture attached/),
    ).toBeNull();
  });

  it('does not carry a failed capture over to the next report', async () => {
    vi.mocked(listAdminFeedback).mockResolvedValue({
      rows: [
        makeRecord({ id: 'fb-1', reference: 'FB-ONE', subject: 'First', hasScreenshot: true }),
        makeRecord({ id: 'fb-2', reference: 'FB-TWO', subject: 'Second', hasScreenshot: true }),
      ],
      total: 2,
    });
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');

    fireEvent.click(await within(inbox).findByText('First'));
    const context = screen.getByTestId('panel-context');
    fireEvent.error(await within(context).findByAltText('Screen capture attached to FB-ONE'));
    expect(await within(context).findByText('Capture could not be loaded')).toBeTruthy();

    // A second report's capture has not failed and must be requested afresh.
    fireEvent.click(within(inbox).getByText('Second'));
    expect(await within(context).findByAltText('Screen capture attached to FB-TWO')).toBeTruthy();
    expect(within(context).queryByText('Capture could not be loaded')).toBeNull();
  });

  it('says the capture could not be loaded instead of showing a broken image', async () => {
    vi.mocked(listAdminFeedback).mockResolvedValue({
      rows: [makeRecord({ hasScreenshot: true })],
      total: 1,
    });
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByText('Run button spins forever'));

    const context = screen.getByTestId('panel-context');
    fireEvent.error(await within(context).findByAltText('Screen capture attached to FB-7K2QMX'));

    expect(await within(context).findByText('Capture could not be loaded')).toBeTruthy();
    expect(within(context).queryByAltText(/Screen capture attached/)).toBeNull();
  });

  describe('the internal queue', () => {
    it('splits the inbox server-side, and clears back to both', async () => {
      renderWorkbench();
      await waitFor(() => expect(listAdminFeedback).toHaveBeenCalled());

      const filters = await openFilters();
      fireEvent.change(within(filters).getByDisplayValue('both'), {
        target: { value: 'internal' },
      });
      await waitFor(() =>
        expect(vi.mocked(listAdminFeedback).mock.calls.at(-1)?.[0]).toMatchObject({
          internal: true,
        }),
      );

      fireEvent.change(within(filters).getByDisplayValue('Team tasks'), {
        target: { value: 'customer' },
      });
      // Explicitly false, not absent: absent means "both", and a tri-state that
      // collapsed to a boolean would make one of the three unreachable.
      await waitFor(() =>
        expect(vi.mocked(listAdminFeedback).mock.calls.at(-1)?.[0]).toMatchObject({
          internal: false,
        }),
      );
    });

    it('marks a team task in the inbox and in the report', async () => {
      vi.mocked(listAdminFeedback).mockResolvedValue({
        rows: [makeRecord({ isInternal: true })],
        total: 1,
      });
      renderWorkbench();
      const inbox = await screen.findByTestId('panel-inbox');
      expect(await within(inbox).findByText('Task')).toBeTruthy();

      fireEvent.click(within(inbox).getByText('Run button spins forever'));
      expect(within(screen.getByTestId('panel-report')).getByText('Team task')).toBeTruthy();
    });

    it('moves a report between the queues', async () => {
      vi.mocked(patchAdminFeedback).mockResolvedValue({
        ok: true,
        status: 200,
        data: makeRecord({ isInternal: true }),
      });
      renderWorkbench();
      const inbox = await screen.findByTestId('panel-inbox');
      fireEvent.click(await within(inbox).findByText('Run button spins forever'));

      fireEvent.click(within(screen.getByTestId('panel-report')).getByText('Move to team queue'));
      await waitFor(() =>
        expect(patchAdminFeedback).toHaveBeenCalledWith('fb-1', { isInternal: true }),
      );
      expect(
        await within(screen.getByTestId('panel-report')).findByText('Move to customer queue'),
      ).toBeTruthy();
    });
  });

  describe('re-classification', () => {
    it('corrects the kind a reporter picked', async () => {
      vi.mocked(patchAdminFeedback).mockResolvedValue({
        ok: true,
        status: 200,
        data: makeRecord({ kind: 'improvement', severity: '' }),
      });
      renderWorkbench();
      const inbox = await screen.findByTestId('panel-inbox');
      fireEvent.click(await within(inbox).findByText('Run button spins forever'));

      fireEvent.change(within(screen.getByTestId('panel-report')).getByDisplayValue('Bug'), {
        target: { value: 'improvement' },
      });
      await waitFor(() =>
        expect(patchAdminFeedback).toHaveBeenCalledWith('fb-1', { kind: 'improvement' }),
      );
    });

    it('offers severity only while the report is a bug', async () => {
      vi.mocked(listAdminFeedback).mockResolvedValue({
        rows: [makeRecord({ kind: 'idea', severity: '' })],
        total: 1,
      });
      renderWorkbench();
      const inbox = await screen.findByTestId('panel-inbox');
      fireEvent.click(await within(inbox).findByText('Run button spins forever'));

      // The server clears severity on a re-classification away from `bug`;
      // a live control here would offer a value about to be discarded.
      const report = screen.getByTestId('panel-report');
      expect((within(report).getByDisplayValue('none') as HTMLSelectElement).disabled).toBe(true);
    });

    it('sets a severity on a bug', async () => {
      vi.mocked(patchAdminFeedback).mockResolvedValue({
        ok: true,
        status: 200,
        data: makeRecord({ severity: 'critical' }),
      });
      renderWorkbench();
      const inbox = await screen.findByTestId('panel-inbox');
      fireEvent.click(await within(inbox).findByText('Run button spins forever'));

      fireEvent.change(within(screen.getByTestId('panel-report')).getByDisplayValue('Blocking'), {
        target: { value: 'critical' },
      });
      await waitFor(() =>
        expect(patchAdminFeedback).toHaveBeenCalledWith('fb-1', { severity: 'critical' }),
      );
    });
  });

  describe('the assignee picker', () => {
    it('assigns a report to another operator by name', async () => {
      vi.mocked(patchAdminFeedback).mockResolvedValue({
        ok: true,
        status: 200,
        data: makeRecord({ assigneeProfileId: 'admin-2' }),
      });
      renderWorkbench();
      const inbox = await screen.findByTestId('panel-inbox');
      fireEvent.click(await within(inbox).findByText('Run button spins forever'));

      const report = screen.getByTestId('panel-report');
      await within(report).findByText('Robin');
      fireEvent.change(within(report).getByDisplayValue('Unassigned'), {
        target: { value: 'admin-2' },
      });
      await waitFor(() =>
        expect(patchAdminFeedback).toHaveBeenCalledWith('fb-1', { assigneeProfileId: 'admin-2' }),
      );
      // The inbox chip names the holder rather than saying only "Assigned".
      expect(await within(screen.getByTestId('panel-inbox')).findByText('Robin')).toBeTruthy();
    });

    it('keeps a holder who is no longer on the roster selectable', async () => {
      vi.mocked(listAdminFeedback).mockResolvedValue({
        rows: [makeRecord({ assigneeProfileId: 'admin-gone' })],
        total: 1,
      });
      renderWorkbench();
      const inbox = await screen.findByTestId('panel-inbox');
      fireEvent.click(await within(inbox).findByText('Run button spins forever'));

      // Without the extra option the select would silently show "Unassigned"
      // and reassign the ticket on the operator's next change.
      const report = screen.getByTestId('panel-report');
      expect(await within(report).findByText(/former operator/)).toBeTruthy();
      expect(within(report).queryByDisplayValue('Unassigned')).toBeNull();
    });

    it('still works when the roster cannot be loaded', async () => {
      vi.mocked(listFeedbackAssignees).mockResolvedValue([]);
      vi.mocked(patchAdminFeedback).mockResolvedValue({
        ok: true,
        status: 200,
        data: makeRecord({ assigneeProfileId: 'admin-1' }),
      });
      renderWorkbench();
      const inbox = await screen.findByTestId('panel-inbox');
      fireEvent.click(await within(inbox).findByText('Run button spins forever'));

      fireEvent.click(within(screen.getByTestId('panel-report')).getByText('Take it'));
      await waitFor(() =>
        expect(patchAdminFeedback).toHaveBeenCalledWith('fb-1', { assigneeProfileId: 'admin-1' }),
      );
    });
  });

  it('files a task from the console and opens what it filed', async () => {
    // The dialog posts through the shared feedback client, which reaches fetch
    // directly rather than through one of the mocked barrel exports.
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              ok: true,
              id: 'fb-new',
              reference: 'FB-TASK01',
              status: 'triaged',
              createdAt: '2026-08-27T09:00:00Z',
              isInternal: true,
            }),
            { status: 201, headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    );
    vi.mocked(getAdminFeedback).mockResolvedValue(makeRecord({ id: 'fb-new', isInternal: true }));
    renderWorkbench();
    await waitFor(() => expect(listAdminFeedback).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('button', { name: /report a task/i }));
    expect(screen.getByRole('dialog', { name: 'Report a task' })).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Task title'), {
      target: { value: 'Rotate the staging runner token' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'File task' }));

    // The console links back into itself by selecting the row, not by a link to
    // the page the operator is already standing on.
    await waitFor(() => expect(getAdminFeedback).toHaveBeenCalledWith('fb-new'));
    expect(screen.queryByRole('link', { name: /Open in inbox/ })).toBeNull();
    vi.unstubAllGlobals();
  });

  describe('bulk triage', () => {
    async function selectFirstRow() {
      renderWorkbench();
      const inbox = await screen.findByTestId('panel-inbox');
      fireEvent.click(await within(inbox).findByLabelText('Select FB-7K2QMX'));
      return inbox;
    }

    it('re-prioritises a selection in one pass', async () => {
      vi.mocked(bulkPatchAdminFeedback).mockResolvedValue(
        bulkOk([makeRecord({ priority: 'urgent' })]),
      );
      const inbox = await selectFirstRow();

      fireEvent.change(within(inbox).getByLabelText('Set priority for the selected reports'), {
        target: { value: 'urgent' },
      });
      await waitFor(() =>
        expect(bulkPatchAdminFeedback).toHaveBeenCalledWith(['fb-1'], { priority: 'urgent' }),
      );
    });

    it('hands a selection to another operator', async () => {
      vi.mocked(bulkPatchAdminFeedback).mockResolvedValue(
        bulkOk([makeRecord({ assigneeProfileId: 'admin-2' })]),
      );
      const inbox = await selectFirstRow();
      await within(inbox).findByText('Robin');

      fireEvent.change(within(inbox).getByLabelText('Assign the selected reports'), {
        target: { value: 'admin-2' },
      });
      await waitFor(() =>
        expect(bulkPatchAdminFeedback).toHaveBeenCalledWith(['fb-1'], {
          assigneeProfileId: 'admin-2',
        }),
      );
    });

    it('clears an assignment through its own row, not through the prompt', async () => {
      vi.mocked(bulkPatchAdminFeedback).mockResolvedValue(bulkOk([makeRecord()]));
      const inbox = await selectFirstRow();
      const picker = within(inbox).getByLabelText('Assign the selected reports');

      // Re-selecting the prompt is "changed nothing", not "unassign five rows".
      fireEvent.change(picker, { target: { value: '' } });
      expect(bulkPatchAdminFeedback).not.toHaveBeenCalled();

      fireEvent.change(picker, { target: { value: '__unassign__' } });
      await waitFor(() =>
        expect(bulkPatchAdminFeedback).toHaveBeenCalledWith(['fb-1'], { assigneeProfileId: '' }),
      );
    });
  });

  it('does not steal the panel from a half-written reply when a task is filed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              ok: true,
              id: 'fb-new',
              reference: 'FB-TASK01',
              status: 'triaged',
              createdAt: '2026-08-27T09:00:00Z',
            }),
            { status: 201, headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    );
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    fireEvent.click(await within(inbox).findByText('Run button spins forever'));

    // Start answering the reporter, then file an unrelated task.
    const composer = await within(screen.getByTestId('panel-report')).findByPlaceholderText(
      /Write to|no reachable address/i,
    );
    fireEvent.change(composer, { target: { value: 'Which browser were you on?' } });

    fireEvent.click(screen.getByRole('button', { name: /report a task/i }));
    fireEvent.change(screen.getByLabelText('Task title'), {
      target: { value: 'Rotate the staging runner token' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'File task' }));

    // The task is in the inbox either way; the unsent reply is not recoverable,
    // so opening the new row must not unmount the composer holding it.
    await waitFor(() =>
      expect(screen.getByDisplayValue('Which browser were you on?')).toBeTruthy(),
    );
    expect(getAdminFeedback).not.toHaveBeenCalledWith('fb-new');
    vi.unstubAllGlobals();
  });

  // Guards against the workbench being written to a hand-drawn contract that
  // has quietly drifted from what the Go service actually returns.
  it('renders the payload the live API actually returns', async () => {
    vi.mocked(listAdminFeedback).mockResolvedValue({
      rows: LIVE_FEEDBACK_ROWS,
      total: LIVE_FEEDBACK_TOTAL,
    });
    vi.mocked(fetchAdminFeedbackStats).mockResolvedValue(LIVE_FEEDBACK_STATS);
    renderWorkbench();

    const inbox = await screen.findByTestId('panel-inbox');
    const first = LIVE_FEEDBACK_ROWS[0]!;
    expect(await within(inbox).findByText(first.subject!)).toBeTruthy();
    // Anonymous submissions carry no reporter email; the row must still read cleanly.
    expect(within(inbox).getAllByText(/anonymous/).length).toBeGreaterThan(0);

    fireEvent.click(within(inbox).getByText(first.subject!));
    const report = screen.getByTestId('panel-report');
    expect(within(report).getByText(first.reference)).toBeTruthy();

    const context = screen.getByTestId('panel-context');
    expect(within(context).getByText(first.path!)).toBeTruthy();

    const pulse = screen.getByTestId('panel-pulse');
    await waitFor(() =>
      expect(within(pulse).getByText(`Bug ${LIVE_FEEDBACK_STATS.byKind.bug}`)).toBeTruthy(),
    );
    // Every surface the live payload reported gets a row in the breakdown,
    // named the way the filter popover names it.
    for (const app of Object.keys(LIVE_FEEDBACK_STATS.byApp)) {
      expect(within(pulse).getByText(feedbackAppLabel(app))).toBeTruthy();
    }
  });

  describe('triage workflow', () => {
    async function openFirstReport() {
      renderWorkbench();
      const inbox = await screen.findByTestId('panel-inbox');
      fireEvent.click(await within(inbox).findByText('Run button spins forever'));
      return { inbox, report: screen.getByTestId('panel-report') };
    }

    function lastListParams() {
      return vi.mocked(listAdminFeedback).mock.calls.at(-1)?.[0];
    }

    it('adds and removes tags on a report', async () => {
      vi.mocked(listAdminFeedback).mockResolvedValue({
        rows: [makeRecord({ tags: ['editor'] })],
        total: 1,
      });
      vi.mocked(patchAdminFeedback).mockResolvedValue({
        ok: true,
        status: 200,
        data: makeRecord({ tags: ['editor', 'billing'] }),
      });
      const { report } = await openFirstReport();

      const field = within(report).getByLabelText('Add a tag');
      fireEvent.change(field, { target: { value: 'Billing ' } });
      fireEvent.keyDown(field, { key: 'Enter' });
      await waitFor(() =>
        expect(patchAdminFeedback).toHaveBeenCalledWith('fb-1', { tags: ['editor', 'billing'] }),
      );
      // The catalog is refreshed so the new tag joins the autocomplete.
      await waitFor(() => expect(listFeedbackTags).toHaveBeenCalledTimes(2));

      fireEvent.click(await within(report).findByLabelText('Remove tag billing'));
      await waitFor(() =>
        expect(patchAdminFeedback).toHaveBeenLastCalledWith('fb-1', { tags: ['editor'] }),
      );
    });

    it('filters the inbox by a row tag, a target, and a filing date range', async () => {
      vi.mocked(listAdminFeedback).mockResolvedValue({
        rows: [
          makeRecord({
            tags: ['billing'],
            targetType: 'problem',
            targetId: 'two-sum',
            targetLabel: 'Two Sum',
          }),
        ],
        total: 1,
      });
      renderWorkbench();
      const inbox = await screen.findByTestId('panel-inbox');

      fireEvent.click(await within(inbox).findByRole('button', { name: '#billing' }));
      await waitFor(() => expect(lastListParams()).toMatchObject({ tag: 'billing' }));

      fireEvent.click(within(inbox).getByRole('button', { name: 'Two Sum' }));
      await waitFor(() =>
        expect(lastListParams()).toMatchObject({ tag: 'billing', target: 'problem:two-sum' }),
      );
      expect(screen.getByText(/about “Two Sum”/)).toBeTruthy();
      expect(screen.getByTestId('location').textContent).toContain('target=problem%3Atwo-sum');

      const filters = await openFilters();
      fireEvent.change(within(filters).getByLabelText('Filed from'), {
        target: { value: '2026-07-01' },
      });
      fireEvent.change(within(filters).getByLabelText('Filed until'), {
        target: { value: '2026-07-31' },
      });
      await waitFor(() =>
        expect(lastListParams()).toMatchObject({ since: '2026-07-01', until: '2026-07-31' }),
      );
    });

    it('emails the reporter on a closing status unless the toggle is off', async () => {
      vi.mocked(patchAdminFeedback).mockResolvedValue({
        ok: true,
        status: 200,
        data: makeRecord(),
      });
      const { report } = await openFirstReport();
      fireEvent.click(screen.getByRole('tab', { name: 'Workflow' }));

      const toggle = within(report).getByLabelText(/Email reporter on status change/);
      expect((toggle as HTMLInputElement).checked).toBe(true);
      fireEvent.change(within(report).getByDisplayValue('New'), { target: { value: 'triaged' } });
      // Triaged is bookkeeping: nothing to tell the reporter.
      await waitFor(() =>
        expect(patchAdminFeedback).toHaveBeenCalledWith('fb-1', { status: 'triaged' }),
      );

      fireEvent.change(within(report).getByDisplayValue('New'), {
        target: { value: 'planned' },
      });
      await waitFor(() =>
        expect(patchAdminFeedback).toHaveBeenLastCalledWith('fb-1', {
          status: 'planned',
          notifyReporter: true,
        }),
      );
    });

    it('sends no email flag when the operator opts out, and hides the toggle on team tasks', async () => {
      vi.mocked(patchAdminFeedback).mockResolvedValue({
        ok: true,
        status: 200,
        data: makeRecord({ status: 'triaged' }),
      });
      const { report } = await openFirstReport();
      fireEvent.click(screen.getByRole('tab', { name: 'Workflow' }));
      fireEvent.click(within(report).getByLabelText(/Email reporter on status change/));
      fireEvent.change(within(report).getByDisplayValue('New'), { target: { value: 'declined' } });
      await waitFor(() =>
        expect(patchAdminFeedback).toHaveBeenCalledWith('fb-1', { status: 'declined' }),
      );

      cleanup();
      testRuntime.dispose();
      testRuntime = createTestRuntime();
      vi.mocked(listAdminFeedback).mockResolvedValue({
        rows: [makeRecord({ isInternal: true })],
        total: 1,
      });
      const second = await openFirstReport();
      fireEvent.click(screen.getByRole('tab', { name: 'Workflow' }));
      expect(within(second.report).queryByLabelText(/Email reporter/)).toBeNull();
    });

    it('merges a report into another by reference, and says why a bad target failed', async () => {
      vi.mocked(mergeAdminFeedback)
        .mockResolvedValueOnce({ ok: false, status: 400, error: 'merge target not found' })
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          data: makeRecord({
            status: 'duplicate',
            duplicateOf: 'fb-parent',
            duplicateOfReference: 'FB-PARENT',
          }),
        });
      const { report } = await openFirstReport();
      fireEvent.click(screen.getByRole('tab', { name: 'Workflow' }));

      const into = within(report).getByLabelText('Merge into…');
      fireEvent.change(into, { target: { value: 'FB-NOPE00' } });
      fireEvent.click(within(report).getByRole('button', { name: 'Merge' }));
      expect(await within(report).findByRole('alert')).toBeTruthy();
      expect(within(report).getByText('merge target not found')).toBeTruthy();

      fireEvent.change(into, { target: { value: 'FB-PARENT' } });
      fireEvent.click(within(report).getByLabelText('Email reporter'));
      fireEvent.click(within(report).getByRole('button', { name: 'Merge' }));
      await waitFor(() =>
        expect(mergeAdminFeedback).toHaveBeenLastCalledWith('fb-1', 'FB-PARENT', false),
      );
      expect(await screen.findByText('Merged FB-7K2QMX into FB-PARENT')).toBeTruthy();
    });

    it('links a merged report to its parent, and a parent to its duplicates', async () => {
      vi.mocked(listAdminFeedback).mockResolvedValue({
        rows: [
          makeRecord({ duplicateOf: 'fb-parent', duplicateOfReference: 'FB-PARENT' }),
          makeRecord({
            id: 'fb-parent',
            reference: 'FB-PARENT',
            subject: 'Parent report',
            duplicateCount: 1,
          }),
        ],
        total: 2,
      });
      vi.mocked(listFeedbackDuplicates).mockResolvedValue({
        ok: true,
        status: 200,
        data: { rows: [makeRecord({ subject: 'Child report' })] },
      });
      vi.mocked(getAdminFeedback).mockResolvedValue(
        makeRecord({ id: 'fb-parent', reference: 'FB-PARENT', subject: 'Parent report' }),
      );
      const { inbox, report } = await openFirstReport();
      expect(within(inbox).getByText('Dup of FB-PARENT')).toBeTruthy();
      expect(within(inbox).getByText('+1 dup')).toBeTruthy();

      fireEvent.click(within(report).getByRole('button', { name: 'Merged into FB-PARENT' }));
      await waitFor(() => expect(getAdminFeedback).toHaveBeenCalledWith('fb-parent'));

      fireEvent.click(screen.getByRole('tab', { name: 'Workflow' }));
      fireEvent.click(
        await within(report).findByRole('button', { name: 'Open duplicate FB-7K2QMX' }),
      );
      await waitFor(() => expect(getAdminFeedback).toHaveBeenLastCalledWith('fb-1'));
    });

    it('asks before a link to the parent report throws away an unsent reply', async () => {
      vi.mocked(listAdminFeedback).mockResolvedValue({
        rows: [makeRecord({ duplicateOf: 'fb-parent', duplicateOfReference: 'FB-PARENT' })],
        total: 1,
      });
      vi.mocked(getAdminFeedback).mockResolvedValue(
        makeRecord({ id: 'fb-parent', reference: 'FB-PARENT', subject: 'Parent report' }),
      );
      const { report } = await openFirstReport();
      fireEvent.change(within(report).getByLabelText('Reply to the reporter'), {
        target: { value: 'Half a reply' },
      });

      fireEvent.click(within(report).getByRole('button', { name: 'Merged into FB-PARENT' }));
      const dialog = await screen.findByRole('dialog', { name: 'Discard unsaved changes?' });
      expect(getAdminFeedback).not.toHaveBeenCalledWith('fb-parent');
      expect(
        (within(report).getByLabelText('Reply to the reporter') as HTMLTextAreaElement).value,
      ).toBe('Half a reply');

      // The parent is not on this page, so taking the switch fetches it.
      fireEvent.click(within(dialog).getByRole('button', { name: 'Discard and switch' }));
      await waitFor(() => expect(getAdminFeedback).toHaveBeenCalledWith('fb-parent'));
      expect(await within(report).findByText('Parent report')).toBeTruthy();
    });

    it('renders the activity timeline with field diffs', async () => {
      vi.mocked(listFeedbackActivity).mockResolvedValue({
        ok: true,
        status: 200,
        data: {
          rows: [
            { at: '2026-07-28T09:00:00Z', kind: 'created', summary: 'filed the report' },
            {
              at: '2026-07-28T10:00:00Z',
              kind: 'update',
              actor: 'Robin',
              summary: 'changed the status',
              changes: [{ field: 'status', from: 'new', to: 'triaged' }],
            },
          ],
        },
      });
      const { report } = await openFirstReport();
      expect(listFeedbackActivity).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole('tab', { name: 'Activity' }));
      const timeline = await within(report).findByRole('list', { name: 'Report activity' });
      expect(within(timeline).getByText('changed the status')).toBeTruthy();
      expect(within(timeline).getByText('Robin')).toBeTruthy();
      expect(within(timeline).getByText('System')).toBeTruthy();
      expect(within(timeline).getByText('new')).toBeTruthy();
      expect(within(timeline).getByText('triaged')).toBeTruthy();
    });

    it('inserts a saved reply with its placeholders filled, and counts the use', async () => {
      vi.mocked(listAdminFeedback).mockResolvedValue({
        rows: [makeRecord({ profileName: 'Ada Lovelace' })],
        total: 1,
      });
      vi.mocked(listFeedbackSavedReplies).mockResolvedValue({
        ok: true,
        status: 200,
        data: {
          rows: [
            {
              id: 'sr-1',
              title: 'Fixed',
              body: 'Hi {{name}}, {{reference}} is fixed.',
              useCount: 2,
              updatedAt: '2026-07-01T00:00:00Z',
            },
            {
              id: 'sr-2',
              title: 'Need browser',
              body: 'Which browser, {{ name }}?',
              useCount: 0,
              updatedAt: '2026-07-01T00:00:00Z',
            },
          ],
        },
      });
      const { report } = await openFirstReport();
      fireEvent.click(within(report).getByRole('button', { name: /Saved replies/ }));
      const filter = await screen.findByLabelText('Filter saved replies');
      fireEvent.change(filter, { target: { value: 'fixed' } });
      expect(screen.queryByText('Need browser')).toBeNull();
      fireEvent.click(screen.getByText('Fixed'));

      const composer = within(report).getByLabelText(
        'Reply to the reporter',
      ) as HTMLTextAreaElement;
      expect(composer.value).toBe('Hi Ada, FB-7K2QMX is fixed.');
      expect(markFeedbackSavedReplyUsed).toHaveBeenCalledWith('sr-1');
    });

    it('creates a saved reply from the manager', async () => {
      vi.mocked(saveFeedbackSavedReply).mockResolvedValue({
        ok: true,
        status: 201,
        data: {
          id: 'sr-9',
          title: 'Thanks',
          body: 'Thanks {{name}}!',
          useCount: 0,
          updatedAt: '2026-07-01T00:00:00Z',
        },
      });
      const { report } = await openFirstReport();
      fireEvent.click(within(report).getByRole('button', { name: /Saved replies/ }));
      fireEvent.click(await screen.findByRole('button', { name: /Manage/ }));
      const dialog = await screen.findByRole('dialog', { name: 'Saved replies' });
      fireEvent.change(within(dialog).getByLabelText('Title'), { target: { value: 'Thanks' } });
      fireEvent.change(within(dialog).getByLabelText('Body'), {
        target: { value: 'Thanks {{name}}!' },
      });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Add reply' }));
      await waitFor(() =>
        expect(saveFeedbackSavedReply).toHaveBeenCalledWith({
          title: 'Thanks',
          body: 'Thanks {{name}}!',
        }),
      );
      expect(await within(dialog).findByText('Used 0×')).toBeTruthy();
    });

    it('adds a tag to a selection in one bulk request per resulting tag set', async () => {
      vi.mocked(listAdminFeedback).mockResolvedValue({
        rows: [
          makeRecord({ tags: ['editor'] }),
          makeRecord({ id: 'fb-2', reference: 'FB-2', tags: ['editor'] }),
          makeRecord({ id: 'fb-3', reference: 'FB-3', tags: [] }),
        ],
        total: 3,
      });
      vi.mocked(bulkPatchAdminFeedback).mockImplementation(async (ids, patch) =>
        bulkOk(ids.map((id) => makeRecord({ id, ...(patch.tags ? { tags: patch.tags } : {}) }))),
      );
      renderWorkbench();
      const inbox = await screen.findByTestId('panel-inbox');
      fireEvent.click(await within(inbox).findByLabelText('Select every report on this page'));
      fireEvent.change(within(inbox).getByLabelText('Tag the selected reports'), {
        target: { value: 'billing' },
      });
      fireEvent.click(within(inbox).getByRole('button', { name: 'Tag' }));

      await waitFor(() => expect(bulkPatchAdminFeedback).toHaveBeenCalledTimes(2));
      expect(bulkPatchAdminFeedback).toHaveBeenCalledWith(['fb-1', 'fb-2'], {
        tags: ['editor', 'billing'],
      });
      expect(bulkPatchAdminFeedback).toHaveBeenCalledWith(['fb-3'], { tags: ['billing'] });
    });

    it('skips rows already at the 12-tag cap and says so instead of claiming them updated', async () => {
      const fullTags = Array.from({ length: 12 }, (_, i) => `t${i}`);
      vi.mocked(listAdminFeedback).mockResolvedValue({
        rows: [
          makeRecord({ tags: fullTags }),
          makeRecord({ id: 'fb-2', reference: 'FB-2', tags: [] }),
        ],
        total: 2,
      });
      vi.mocked(bulkPatchAdminFeedback).mockImplementation(async (ids, patch) =>
        bulkOk(ids.map((id) => makeRecord({ id, ...(patch.tags ? { tags: patch.tags } : {}) }))),
      );
      renderWorkbench();
      const inbox = await screen.findByTestId('panel-inbox');
      fireEvent.click(await within(inbox).findByLabelText('Select every report on this page'));
      fireEvent.change(within(inbox).getByLabelText('Tag the selected reports'), {
        target: { value: 'billing' },
      });
      fireEvent.click(within(inbox).getByRole('button', { name: 'Tag' }));

      await waitFor(() => expect(bulkPatchAdminFeedback).toHaveBeenCalledTimes(1));
      expect(bulkPatchAdminFeedback).toHaveBeenCalledWith(['fb-2'], { tags: ['billing'] });
      expect(await screen.findByText('1 of 2 updated — 1 skipped (already 12 tags)')).toBeTruthy();
    });

    it('bulk-closes with the email flag and surfaces missing and failed rows', async () => {
      vi.mocked(listAdminFeedback).mockResolvedValue({
        rows: [
          makeRecord(),
          makeRecord({ id: 'fb-2', reference: 'FB-2' }),
          makeRecord({ id: 'fb-3', reference: 'FB-3' }),
        ],
        total: 3,
      });
      vi.mocked(bulkPatchAdminFeedback).mockResolvedValue(
        bulkOk([makeRecord({ status: 'resolved' })], ['fb-2'], ['fb-3']),
      );
      renderWorkbench();
      const inbox = await screen.findByTestId('panel-inbox');
      fireEvent.click(await within(inbox).findByLabelText('Select every report on this page'));
      fireEvent.change(within(inbox).getByLabelText('Set status for the selected reports'), {
        target: { value: 'resolved' },
      });
      // Emailing three reporters is asked for first; nothing is sent until then.
      const confirm = await screen.findByRole('dialog', {
        name: 'Mark 3 reports resolved and email the reporters?',
      });
      expect(within(confirm).getByText(/3 customer reporters will get an email/)).toBeTruthy();
      expect(bulkPatchAdminFeedback).not.toHaveBeenCalled();
      fireEvent.click(within(confirm).getByRole('button', { name: 'Change status and email' }));
      await waitFor(() =>
        expect(bulkPatchAdminFeedback).toHaveBeenCalledWith(['fb-1', 'fb-2', 'fb-3'], {
          status: 'resolved',
          notifyReporter: true,
        }),
      );
      expect(await screen.findByText('1 of 3 updated — 1 no longer exist, 1 failed')).toBeTruthy();
    });

    it('backfills the page when a bulk edit moves rows out of the queue', async () => {
      vi.mocked(listAdminFeedback).mockResolvedValue({ rows: [makeRecord()], total: 3 });
      vi.mocked(bulkPatchAdminFeedback).mockResolvedValue(
        bulkOk([makeRecord({ status: 'resolved' })]),
      );
      renderWorkbench();
      const inbox = await screen.findByTestId('panel-inbox');
      fireEvent.click(await within(inbox).findByLabelText('Select every report on this page'));
      const loadsBefore = vi.mocked(listAdminFeedback).mock.calls.length;
      fireEvent.click(within(inbox).getByRole('checkbox', { name: 'Email reporters' }));
      fireEvent.change(within(inbox).getByLabelText('Set status for the selected reports'), {
        target: { value: 'resolved' },
      });
      await waitFor(() => expect(bulkPatchAdminFeedback).toHaveBeenCalledTimes(1));
      expect(bulkPatchAdminFeedback).toHaveBeenCalledWith(['fb-1'], { status: 'resolved' });
      await waitFor(() =>
        expect(vi.mocked(listAdminFeedback).mock.calls.length).toBeGreaterThan(loadsBefore),
      );
    });

    it('exports a CSV of exactly the filtered inbox', async () => {
      const createObjectURL = vi.fn(() => 'blob:feedback');
      const revokeObjectURL = vi.fn();
      vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL }));
      vi.mocked(fetchAdminFeedbackCsv).mockResolvedValue({
        ok: true,
        blob: new Blob(['reference\n']),
        filename: 'feedback-2026-07-28.csv',
      });
      renderWorkbench();
      await screen.findByTestId('panel-inbox');
      fireEvent.click(screen.getByRole('button', { name: /Export CSV/ }));
      await waitFor(() => expect(fetchAdminFeedbackCsv).toHaveBeenCalled());
      const params = vi.mocked(fetchAdminFeedbackCsv).mock.calls[0]?.[0];
      expect(params).toMatchObject({ unresolved: true });
      expect(params).not.toHaveProperty('start');
      await waitFor(() => expect(createObjectURL).toHaveBeenCalled());
      vi.unstubAllGlobals();
    });

    it('shows satisfaction, the most reported content and top tags as filters', async () => {
      vi.mocked(fetchAdminFeedbackStats).mockResolvedValue({
        total: 12,
        open: 5,
        last7Days: 4,
        byStatus: {},
        byKind: {},
        byApp: {},
        byPriority: {},
        daily: [],
        csat: { count: 4, average: 4.25, positive: 3 },
        topTargets: [{ type: 'problem', id: 'two-sum', label: 'Two Sum', open: 3, total: 5 }],
        topTags: [{ tag: 'billing', count: 2 }],
      });
      renderWorkbench();
      fireEvent.click(screen.getByRole('tab', { name: 'Insights' }));
      const pulse = await screen.findByTestId('panel-pulse');
      expect(await within(pulse).findByText('4.3')).toBeTruthy();
      expect(within(pulse).getByText('75% positive · 4 rated')).toBeTruthy();

      fireEvent.click(within(pulse).getByRole('button', { name: /Two Sum/ }));
      await waitFor(() => expect(lastListParams()).toMatchObject({ target: 'problem:two-sum' }));
      fireEvent.click(screen.getByRole('tab', { name: 'Insights' }));
      fireEvent.click(within(pulse).getByRole('button', { name: /#billing/ }));
      await waitFor(() => expect(lastListParams()).toMatchObject({ tag: 'billing' }));
    });

    it('says satisfaction is unknown rather than zero with no ratings', async () => {
      vi.mocked(fetchAdminFeedbackStats).mockResolvedValue({
        total: 1,
        open: 1,
        last7Days: 1,
        byStatus: {},
        byKind: {},
        byApp: {},
        byPriority: {},
        daily: [],
        csat: { count: 0, average: null, positive: 0 },
      });
      renderWorkbench();
      fireEvent.click(screen.getByRole('tab', { name: 'Insights' }));
      const pulse = await screen.findByTestId('panel-pulse');
      expect(await within(pulse).findByText('—')).toBeTruthy();
      expect(within(pulse).getByText('No ratings yet')).toBeTruthy();
    });

    it('shows the reporter rating on a rated report', async () => {
      vi.mocked(listAdminFeedback).mockResolvedValue({
        rows: [makeRecord({ csat: 5, csatComment: 'Fast and kind' })],
        total: 1,
      });
      const { report } = await openFirstReport();
      expect(within(report).getByText('Rated 5/5')).toBeTruthy();
      expect(within(report).getByText('“Fast and kind”')).toBeTruthy();
    });

    describe('keyboard shortcuts', () => {
      beforeEach(() => {
        vi.mocked(listAdminFeedback).mockResolvedValue({
          rows: [makeRecord(), makeRecord({ id: 'fb-2', reference: 'FB-2', subject: 'Second' })],
          total: 2,
        });
      });

      it('walks the inbox with j and k', async () => {
        renderWorkbench();
        const inbox = await screen.findByTestId('panel-inbox');
        await within(inbox).findByText('Second');
        fireEvent.keyDown(window, { key: 'j' });
        await waitFor(() =>
          expect(
            within(inbox)
              .getByText('Run button spins forever')
              .closest('tr')
              ?.getAttribute('aria-selected'),
          ).toBe('true'),
        );
        fireEvent.keyDown(window, { key: 'j' });
        await waitFor(() =>
          expect(
            within(inbox).getByText('Second').closest('tr')?.getAttribute('aria-selected'),
          ).toBe('true'),
        );
        fireEvent.keyDown(window, { key: 'k' });
        await waitFor(() =>
          expect(
            within(inbox)
              .getByText('Run button spins forever')
              .closest('tr')
              ?.getAttribute('aria-selected'),
          ).toBe('true'),
        );
      });

      it('resolves with e and claims with a, honouring the email toggle', async () => {
        vi.mocked(patchAdminFeedback).mockResolvedValue({
          ok: true,
          status: 200,
          data: makeRecord(),
        });
        await openFirstReport();
        fireEvent.keyDown(window, { key: 'e' });
        await waitFor(() =>
          expect(patchAdminFeedback).toHaveBeenCalledWith('fb-1', {
            status: 'resolved',
            notifyReporter: true,
          }),
        );
        // Claim is ignored while the resolve is still saving. Wait until that
        // patch has landed before the next shortcut.
        expect(await screen.findByText('Report updated')).toBeTruthy();
        fireEvent.keyDown(window, { key: 'a' });
        await waitFor(() =>
          expect(patchAdminFeedback).toHaveBeenLastCalledWith('fb-1', {
            assigneeProfileId: 'admin-1',
          }),
        );
      });

      it('ignores shortcuts typed into a field', async () => {
        await openFirstReport();
        const search = screen.getByRole('searchbox');
        fireEvent.keyDown(search, { key: 'e' });
        fireEvent.keyDown(search, { key: '?' });
        expect(patchAdminFeedback).not.toHaveBeenCalled();
        expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).toBeNull();
      });

      it('opens the cheat sheet with ? and focuses search with /', async () => {
        renderWorkbench();
        await screen.findByTestId('panel-inbox');
        fireEvent.keyDown(window, { key: '/' });
        expect(document.activeElement).toBe(screen.getByRole('searchbox'));
        (document.activeElement as HTMLElement).blur();

        fireEvent.keyDown(window, { key: '?' });
        const sheet = await screen.findByRole('dialog', { name: 'Keyboard shortcuts' });
        expect(within(sheet).getByText('Resolve the open report')).toBeTruthy();
      });

      it('jumps to the reply composer with r', async () => {
        const { report } = await openFirstReport();
        fireEvent.click(screen.getByRole('tab', { name: 'Workflow' }));
        fireEvent.keyDown(window, { key: 'r' });
        await waitFor(() =>
          expect(document.activeElement).toBe(
            within(report).getByLabelText('Reply to the reporter'),
          ),
        );
      });
    });
  });

  describe('FeedbackWorkbench — SLA and sort', () => {
    it('badges an overdue report in the inbox', async () => {
      vi.mocked(listAdminFeedback).mockResolvedValue({
        rows: [
          { ...makeRecord(), overdue: true } as AdminFeedbackRecord,
          makeRecord({ id: 'fb-2', reference: 'FB-2', subject: 'Fresh one' }),
        ],
        total: 2,
      });
      renderWorkbench();
      const inbox = await screen.findByTestId('panel-inbox');
      expect(await within(inbox).findAllByText('Overdue')).toHaveLength(1);
      expect(within(inbox).getByText('Overdue').getAttribute('title')).toMatch(/48 h/);
    });

    it('asks the server for the overdue queue and keeps it in the URL', async () => {
      renderWorkbench();
      await waitFor(() => expect(listAdminFeedback).toHaveBeenCalled());
      const quick = screen.getByRole('button', { name: 'Overdue' });
      expect(quick.getAttribute('aria-pressed')).toBe('false');
      fireEvent.click(quick);
      await waitFor(() =>
        expect(vi.mocked(listAdminFeedback).mock.calls.at(-1)?.[0]).toMatchObject({
          overdue: true,
          start: 0,
        }),
      );
      expect(quick.getAttribute('aria-pressed')).toBe('true');
      await waitFor(() =>
        expect(screen.getByTestId('location').textContent).toContain('overdue=1'),
      );
      expect(screen.getByText(/Showing .*overdue/)).toBeTruthy();

      fireEvent.click(quick);
      await waitFor(() =>
        expect(vi.mocked(listAdminFeedback).mock.calls.at(-1)?.[0]).not.toHaveProperty('overdue'),
      );
    });

    it('seeds the overdue filter and sort from a link', async () => {
      renderWorkbench('/feedback?overdue=1&sort=priority');
      await waitFor(() => expect(listAdminFeedback).toHaveBeenCalled());
      expect(vi.mocked(listAdminFeedback).mock.calls[0]?.[0]).toMatchObject({
        overdue: true,
        sort: 'priority',
      });
      expect(
        (screen.getByRole('combobox', { name: 'Sort inbox' }) as HTMLSelectElement).value,
      ).toBe('priority');
    });

    it('sorts server-side; newest is the default and is not sent', async () => {
      renderWorkbench();
      await waitFor(() => expect(listAdminFeedback).toHaveBeenCalled());
      expect(vi.mocked(listAdminFeedback).mock.calls[0]?.[0]).not.toHaveProperty('sort');
      const select = screen.getByRole('combobox', { name: 'Sort inbox' });
      expect([...(select as HTMLSelectElement).options].map((o) => o.textContent)).toEqual([
        'Newest',
        'Oldest',
        'Priority',
        'Last activity',
      ]);
      fireEvent.change(select, { target: { value: 'activity' } });
      await waitFor(() =>
        expect(vi.mocked(listAdminFeedback).mock.calls.at(-1)?.[0]).toMatchObject({
          sort: 'activity',
        }),
      );
      await waitFor(() =>
        expect(screen.getByTestId('location').textContent).toContain('sort=activity'),
      );
    });

    it('renders the page header as the shared module header', async () => {
      const { container } = renderWorkbench();
      await waitFor(() => expect(listAdminFeedback).toHaveBeenCalled());
      const header = container.querySelector('.admin-module-header');
      expect(header?.querySelector('h1')?.textContent).toBe('Feedback');
      expect(
        within(header as HTMLElement).getByRole('button', { name: 'Keyboard shortcuts' }),
      ).toBeTruthy();
    });
  });

  describe('model suggestions', () => {
    const signals = (priority: string, category: string, confidence = 0.8) => ({
      category,
      confidence,
      priority,
      keywords: [],
      top: [],
      sentiment: null,
    });
    const threeRows = () => [
      makeRecord({ id: 'fb-1', reference: 'FB-AAA', subject: 'How do hints work' }),
      makeRecord({ id: 'fb-2', reference: 'FB-BBB', subject: 'Charged twice' }),
      makeRecord({ id: 'fb-3', reference: 'FB-CCC', subject: 'Nice editor' }),
    ];
    const subjects = () =>
      within(screen.getByRole('table', { name: 'Feedback inbox' }))
        .getAllByRole('button', { name: /^Open FB-/ })
        .map((button) => button.getAttribute('aria-label')?.replace(/:.*/, ''));

    it('reads the page once and draws a suggested priority chip per row', async () => {
      vi.mocked(listAdminFeedback).mockResolvedValue({ rows: threeRows(), total: 3 });
      mlApi.fetchFeedbackTriage.mockResolvedValue(
        new Map([
          ['fb-1', signals('p3', 'question')],
          ['fb-2', signals('p1', 'billing', 0.9)],
        ]),
      );
      renderWorkbench();
      const table = await screen.findByRole('table', { name: 'Feedback inbox' });
      const chip = await within(table).findByText(/P1 · billing/);
      // Rules, not a model, make the suggestion now, so no ML badge is drawn.
      expect(chip.textContent).toBe('Suggested: P1 · billing');
      expect(chip.querySelector('[data-ml-badge]')).toBeNull();
      expect(within(table).getByText(/P3 · question/)).toBeTruthy();
      expect(mlApi.fetchFeedbackTriage).toHaveBeenCalledTimes(1);
      expect(
        mlApi.fetchFeedbackTriage.mock.calls[0]![0].map((row: AdminFeedbackRecord) => row.id),
      ).toEqual(['fb-1', 'fb-2', 'fb-3']);
      // The operator's own priority is still the one drawn first, untouched.
      expect(within(table).getAllByText('Normal')).toHaveLength(3);
      expect(patchAdminFeedback).not.toHaveBeenCalled();
    });

    it('sorts and filters the loaded page by suggested priority without refetching', async () => {
      vi.mocked(listAdminFeedback).mockResolvedValue({ rows: threeRows(), total: 3 });
      mlApi.fetchFeedbackTriage.mockResolvedValue(
        new Map([
          ['fb-1', signals('p3', 'question')],
          ['fb-2', signals('p1', 'billing')],
        ]),
      );
      renderWorkbench();
      await screen.findByText(/P1 · billing/);
      const listCalls = vi.mocked(listAdminFeedback).mock.calls.length;
      expect(subjects()).toEqual(['Open FB-AAA', 'Open FB-BBB', 'Open FB-CCC']);

      const sort = screen.getByRole('combobox', { name: 'Sort inbox' }) as HTMLSelectElement;
      fireEvent.change(sort, { target: { value: 'suggested' } });
      expect(sort.value).toBe('suggested');
      expect(subjects()).toEqual(['Open FB-BBB', 'Open FB-AAA', 'Open FB-CCC']);

      const filters = await openFilters();
      fireEvent.change(within(filters).getByLabelText('Suggested priority'), {
        target: { value: 'p1' },
      });
      expect(subjects()).toEqual(['Open FB-BBB']);
      expect(screen.getByText('1 of 3 on this page match the suggested priority')).toBeTruthy();
      expect(screen.getByText(/Showing .*suggested P1 on this page/)).toBeTruthy();
      expect(vi.mocked(listAdminFeedback).mock.calls.length).toBe(listCalls);

      fireEvent.click(within(filters).getByRole('button', { name: 'Clear' }));
      await waitFor(() => expect(subjects()).toHaveLength(3));
      // Sorting is not a filter: it survives Clear filters.
      expect(sort.value).toBe('suggested');
      fireEvent.change(sort, { target: { value: 'oldest' } });
      await waitFor(() =>
        expect(vi.mocked(listAdminFeedback).mock.calls.at(-1)?.[0]).toMatchObject({
          sort: 'oldest',
        }),
      );
    });

    it('drops rows the suggested filter hides from the selection before a bulk action', async () => {
      vi.mocked(listAdminFeedback).mockResolvedValue({ rows: threeRows(), total: 3 });
      mlApi.fetchFeedbackTriage.mockResolvedValue(
        new Map([
          ['fb-1', signals('p3', 'question')],
          ['fb-2', signals('p1', 'billing')],
        ]),
      );
      vi.mocked(bulkPatchAdminFeedback).mockResolvedValue(
        bulkOk([makeRecord({ id: 'fb-2', reference: 'FB-BBB', priority: 'urgent' })]),
      );
      renderWorkbench();
      await screen.findByText(/P1 · billing/);
      const inbox = screen.getByTestId('panel-inbox');
      fireEvent.click(within(inbox).getByLabelText('Select every report on this page'));

      const filters = await openFilters();
      fireEvent.change(within(filters).getByLabelText('Suggested priority'), {
        target: { value: 'p1' },
      });
      expect(subjects()).toEqual(['Open FB-BBB']);

      // A hidden row must not ride along: a bulk status change would mail its
      // reporter without the confirmation ever counting them.
      fireEvent.change(within(inbox).getByLabelText('Set priority for the selected reports'), {
        target: { value: 'urgent' },
      });
      await waitFor(() =>
        expect(bulkPatchAdminFeedback).toHaveBeenCalledWith(['fb-2'], { priority: 'urgent' }),
      );
    });

    it('draws no suggestion controls when the models are unavailable', async () => {
      renderWorkbench();
      const table = await screen.findByRole('table', { name: 'Feedback inbox' });
      await waitFor(() => expect(mlApi.fetchFeedbackTriage).toHaveBeenCalled());
      expect(within(table).queryByText(/Suggested:/)).toBeNull();
      const sort = screen.getByRole('combobox', { name: 'Sort inbox' }) as HTMLSelectElement;
      expect([...sort.options].map((o) => o.value)).not.toContain('suggested');
      const filters = await openFilters();
      expect(within(filters).queryByLabelText('Suggested priority')).toBeNull();
    });

    it('merges into a possible duplicate through the existing merge', async () => {
      mlApi.fetchFeedbackDuplicates.mockResolvedValue([
        {
          id: 'fb-parent',
          reference: 'FB-PARENT',
          subject: 'Run never finishes',
          status: 'triaged',
          createdAt: '2026-07-27T09:00:00Z',
          similarity: 0.82,
        },
      ]);
      vi.mocked(mergeAdminFeedback).mockResolvedValue({
        ok: true,
        status: 200,
        data: makeRecord({
          status: 'duplicate',
          duplicateOf: 'fb-parent',
          duplicateOfReference: 'FB-PARENT',
        }),
      });
      renderWorkbench();
      const inbox = await screen.findByTestId('panel-inbox');
      fireEvent.click(await within(inbox).findByText('Run button spins forever'));
      const report = screen.getByTestId('panel-report');

      const suggestion = await within(report).findByRole('group', { name: 'Possible duplicate' });
      expect(suggestion.textContent).toContain('Possible duplicate of FB-PARENT (82%)');
      expect(mlApi.fetchFeedbackDuplicates).toHaveBeenCalledWith(
        {
          id: 'fb-1',
          updatedAt: '2026-07-28T09:00:00Z',
        },
        expect.anything(),
      );
      fireEvent.click(within(suggestion).getByRole('button', { name: 'Merge into FB-PARENT' }));
      await waitFor(() =>
        expect(mergeAdminFeedback).toHaveBeenCalledWith('fb-1', 'FB-PARENT', false),
      );
      expect(await screen.findByText('Merged FB-7K2QMX into FB-PARENT')).toBeTruthy();
    });

    it('offers no merge from the suggestion to a read-only operator', async () => {
      mockProfile = { ...makeProfile('admin'), admin_modules: { feedback: 'view' } } as Profile;
      mlApi.fetchFeedbackDuplicates.mockResolvedValue([
        {
          id: 'fb-parent',
          reference: 'FB-PARENT',
          subject: '',
          status: 'new',
          createdAt: '2026-07-27T09:00:00Z',
          similarity: 0.7,
        },
      ]);
      renderWorkbench();
      const inbox = await screen.findByTestId('panel-inbox');
      fireEvent.click(await within(inbox).findByText('Run button spins forever'));
      const suggestion = await within(screen.getByTestId('panel-report')).findByRole('group', {
        name: 'Possible duplicate',
      });
      expect(within(suggestion).queryByRole('button', { name: /Merge into/ })).toBeNull();
    });
  });
});

describe('FeedbackWorkbench inbox views', () => {
  const lastQuery = () => vi.mocked(listAdminFeedback).mock.calls.at(-1)?.[0] ?? {};

  it('opens on the Open view and keeps closed reports one click away under Closed', async () => {
    renderWorkbench();
    const inbox = await screen.findByTestId('panel-inbox');
    const views = await within(inbox).findByRole('group', { name: 'Inbox view' });
    const open = within(views).getByTestId('feedback-view-open');
    const closed = within(views).getByTestId('feedback-view-closed');
    expect(open.getAttribute('aria-pressed')).toBe('true');
    expect(lastQuery()).toMatchObject({ unresolved: true });
    expect(lastQuery()).not.toHaveProperty('closed');
    // Whole-inbox counts from the stats: 5 open, 7 resolved, 12 in all.
    await waitFor(() => expect(closed.textContent).toContain('7'));
    expect(open.textContent).toContain('5');

    vi.mocked(listAdminFeedback).mockResolvedValue({
      rows: [makeRecord({ status: 'resolved' })],
      total: 1,
    });
    fireEvent.click(closed);
    await waitFor(() => expect(lastQuery()).toMatchObject({ closed: true }));
    expect(lastQuery()).not.toHaveProperty('unresolved');
    expect(closed.getAttribute('aria-pressed')).toBe('true');
    expect(await within(inbox).findByText('Run button spins forever')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('location').textContent).toContain('closed=1'));

    fireEvent.click(within(views).getByTestId('feedback-view-all'));
    await waitFor(() => expect(lastQuery()).not.toHaveProperty('closed'));
    expect(lastQuery()).not.toHaveProperty('unresolved');
  });

  it('lands on the Closed view from a shared link', async () => {
    renderWorkbench('/feedback?closed=1');
    await waitFor(() => expect(listAdminFeedback).toHaveBeenCalled());
    expect(vi.mocked(listAdminFeedback).mock.calls[0]?.[0]).toMatchObject({ closed: true });
    expect(vi.mocked(listAdminFeedback).mock.calls[0]?.[0]).not.toHaveProperty('unresolved');
  });

  it('lets an explicit status filter reach closed reports from the default view', async () => {
    renderWorkbench();
    await waitFor(() => expect(listAdminFeedback).toHaveBeenCalled());
    const filters = await openFilters();
    fireEvent.change(within(filters).getByLabelText('Status'), { target: { value: 'resolved' } });
    await waitFor(() => expect(lastQuery()).toMatchObject({ status: 'resolved' }));
    expect(lastQuery()).not.toHaveProperty('unresolved');
    expect(lastQuery()).not.toHaveProperty('closed');
    const views = within(screen.getByTestId('panel-inbox')).getByRole('group', {
      name: 'Inbox view',
    });
    for (const id of ['open', 'closed', 'all']) {
      expect(within(views).getByTestId(`feedback-view-${id}`).getAttribute('aria-pressed')).toBe(
        'false',
      );
    }

    // Picking a view hands the inbox back to it.
    fireEvent.click(within(views).getByTestId('feedback-view-open'));
    await waitFor(() => expect(lastQuery()).toMatchObject({ unresolved: true }));
    expect(lastQuery()).not.toHaveProperty('status');
  });
});
