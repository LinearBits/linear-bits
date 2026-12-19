/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { getResource, listResource, recordResourceExport } from '@admin/modules/data/resourceApi';
import { downloadCsv } from '@admin/lib/csv';
import { endInterviewSessionsBatched, updateInterviewSession } from './interviewOpsApi';
import { InterviewWorkbench } from './InterviewWorkbench';

vi.mock('@admin/modules/data/resourceApi', async () => {
  const actual = await vi.importActual<typeof import('@admin/modules/data/resourceApi')>(
    '@admin/modules/data/resourceApi',
  );
  return {
    ...actual,
    listResource: vi.fn(),
    getResource: vi.fn(),
    recordResourceExport: vi.fn(),
  };
});

vi.mock('@admin/lib/csv', async () => ({
  ...(await vi.importActual<typeof import('@admin/lib/csv')>('@admin/lib/csv')),
  downloadCsv: vi.fn(),
}));

// Session writes go to Interview Ops' own route. The generic resource PATCH is
// the Database module's and must not come back here.
vi.mock('./interviewOpsApi', () => ({
  endInterviewSessionsBatched: vi.fn(),
  updateInterviewSession: vi.fn(),
}));

vi.mock('@admin/shell/ToastProvider', () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

const permission = vi.hoisted(() => ({ canManage: true, otherModules: true }));
vi.mock('@admin/shell/useAdminPermission', () => ({
  useAdminModulePermission: (moduleId: string) =>
    moduleId === 'interview' ? permission.canManage : permission.otherModules,
  useAdminPermission: () => permission.canManage,
  useAdminRole: () => 'admin',
  useIsPlatformOwner: () => false,
}));

const schedulingRenders = vi.hoisted(() => ({ count: 0 }));
vi.mock('./SchedulingAdminPanel', () => ({
  SchedulingAdminPanel: () => {
    schedulingRenders.count += 1;
    return <div>Scheduling operations</div>;
  },
}));

const session = {
  id: 'session-123',
  title: 'Frontend loop',
  status: 'active',
  owner_profile_id: 'profile-456',
  room_code: 'room-abc',
  notes: 'Strong explanation',
  recommendation: 'hire',
  brief: { candidateName: 'Ada Lovelace', role: 'Frontend' },
  questions: [{ id: 'q1' }],
  rubric: [{ id: 'r1', label: 'Communication', score: 4 }],
  timeline: [{ id: 't1' }, { id: 't2' }],
  settings: {},
  created_at: '2026-08-02T00:00:00Z',
  ended_at: null,
  updated_at: '2026-08-02T00:05:00Z',
};

const secondSession = {
  ...session,
  id: 'session-456',
  title: 'Backend loop',
  room_code: 'room-def',
  notes: 'Backend notes',
  recommendation: 'no_hire',
  brief: { candidateName: 'Grace Hopper', role: 'Backend' },
};

async function openDetailTab(name: 'Summary' | 'Participants' | 'Review' | 'Operations') {
  const tab = await screen.findByRole('tab', { name });
  fireEvent.click(tab);
  return tab;
}

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.search}</output>;
}

async function openFilters() {
  const trigger = screen.getByRole('button', { name: /Advanced filters/i });
  if (trigger.getAttribute('aria-expanded') !== 'true') fireEvent.click(trigger);
  return screen.findByRole('dialog', { name: 'Advanced session filters' });
}

describe('InterviewWorkbench', () => {
  beforeEach(() => {
    permission.canManage = true;
    permission.otherModules = true;
    vi.mocked(listResource).mockReset();
    vi.mocked(getResource).mockReset();
    vi.mocked(endInterviewSessionsBatched).mockReset();
    vi.mocked(updateInterviewSession).mockReset();
    vi.mocked(listResource).mockImplementation(async (name) => {
      if (name === 'interview_participants') {
        return {
          rows: [
            {
              session_id: 'session-123',
              profile_id: 'profile-456',
              role: 'host',
              last_seen_at: '2026-08-02T00:05:00Z',
            },
          ],
          total: 1,
        };
      }
      return { rows: [session], total: 1 };
    });
    vi.mocked(getResource).mockResolvedValue(session);
    vi.mocked(updateInterviewSession).mockResolvedValue({ ok: true, data: session, status: 200 });
  });

  afterEach(() => cleanup());

  it('uses keyboard-operable page tabs and keeps scheduling lazy until it is opened', async () => {
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );

    const sessionsTab = await screen.findByRole('tab', { name: 'Sessions' });
    expect(screen.queryByRole('main')).toBeNull();
    const sessionsPanel = document.getElementById('interview-page-panel-sessions') as HTMLElement;
    const schedulingPanel = screen.getByTestId('panel-scheduling') as HTMLElement;
    expect(sessionsTab.getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByText('Scheduling operations')).toBeNull();
    expect(schedulingPanel.style.display).toBe('none');

    fireEvent.keyDown(sessionsTab, { key: 'ArrowRight' });
    const schedulingTab = screen.getByRole('tab', { name: 'Scheduling' });
    await waitFor(() => expect(schedulingTab.getAttribute('aria-selected')).toBe('true'));
    expect(await screen.findByText('Scheduling operations')).toBeTruthy();
    expect(schedulingPanel.hidden).toBe(false);
    expect(sessionsPanel.hidden).toBe(true);
    expect(sessionsPanel.style.display).toBe('none');

    fireEvent.keyDown(schedulingTab, { key: 'ArrowLeft' });
    await waitFor(() => expect(sessionsTab.getAttribute('aria-selected')).toBe('true'));
    expect(schedulingPanel.hidden).toBe(true);
    expect(schedulingPanel.style.display).toBe('none');
    expect(screen.getByText('Scheduling operations')).toBeTruthy();
  });

  it('renders a labelled semantic table with explicit selected-row state', async () => {
    vi.mocked(listResource).mockImplementation(async (name) => {
      if (name === 'interview_participants') return { rows: [], total: 0 };
      return { rows: [session, secondSession], total: 2 };
    });
    vi.mocked(getResource).mockImplementation(async (_name, id) =>
      id === secondSession.id ? secondSession : session,
    );
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );

    const table = await screen.findByRole('table', { name: 'Interview sessions' });
    // The first header is the bulk-select checkbox cell (Interview manage).
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((header) => header.textContent),
    ).toEqual(['', 'Title', 'Status', 'Updated', 'Explorer']);
    const frontendRow = within(table).getByRole('row', { name: /Frontend loop/ });
    const backendRow = within(table).getByRole('row', { name: /Backend loop/ });
    expect(frontendRow.getAttribute('aria-selected')).toBe('true');
    expect(backendRow.getAttribute('aria-selected')).toBe('false');

    fireEvent.click(within(backendRow).getByRole('button', { name: 'Backend loop' }));
    await waitFor(() => expect(backendRow.getAttribute('aria-selected')).toBe('true'));
    // A plain cell selects too, and the workspace beside the list follows.
    fireEvent.click(within(frontendRow).getAllByRole('cell').at(-2)!);
    await waitFor(() => expect(frontendRow.getAttribute('aria-selected')).toBe('true'));
    // Every page and detail tab explains itself behind an eye button.
    expect(screen.getByRole('button', { name: 'About the Sessions tab' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'About the Summary tab' })).toBeTruthy();
  });

  it('keeps review drafts mounted while detail tabs move by keyboard', async () => {
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );

    const reviewTab = await openDetailTab('Review');
    const notes = await screen.findByPlaceholderText('Operator notes for this session');
    fireEvent.change(notes, { target: { value: 'Keep this draft' } });
    fireEvent.keyDown(reviewTab, { key: 'ArrowRight' });

    const operationsTab = screen.getByRole('tab', { name: 'Operations' });
    await waitFor(() => expect(operationsTab.getAttribute('aria-selected')).toBe('true'));
    expect((document.getElementById('interview-detail-panel-review') as HTMLElement).hidden).toBe(
      true,
    );
    expect((notes as HTMLTextAreaElement).value).toBe('Keep this draft');

    fireEvent.keyDown(operationsTab, { key: 'ArrowLeft' });
    await waitFor(() => expect(reviewTab.getAttribute('aria-selected')).toBe('true'));
    expect((notes as HTMLTextAreaElement).value).toBe('Keep this draft');
  });

  it('anchors advanced filters and restores focus after Escape', async () => {
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );
    await screen.findByRole('button', { name: 'Frontend loop' });
    const trigger = screen.getByRole('button', { name: /Advanced filters/i });
    trigger.focus();
    const filters = await openFilters();
    await waitFor(() =>
      expect(document.activeElement).toBe(within(filters).getByDisplayValue('All statuses')),
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Advanced session filters' })).toBeNull(),
    );
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it('types into the session search without re-rendering the mounted panels', async () => {
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );
    await screen.findByRole('button', { name: 'Frontend loop' });
    fireEvent.click(screen.getByRole('tab', { name: 'Scheduling' }));
    expect(await screen.findByText('Scheduling operations')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Sessions' }));
    await screen.findByRole('tab', { name: 'Sessions', selected: true });
    const settled = schedulingRenders.count;

    const search = screen.getByRole('textbox', { name: 'Search interview sessions' });
    for (const value of ['F', 'Fr', 'Fro', 'Front']) {
      fireEvent.change(search, { target: { value } });
    }
    expect((search as HTMLInputElement).value).toBe('Front');
    expect(schedulingRenders.count).toBe(settled);

    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText('Search: Front')).toBeTruthy();
  });

  it('filters sessions and deep-links to the session owner', async () => {
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('button', { name: 'Frontend loop' })).toBeTruthy();
    expect(await screen.findByText('Ada Lovelace')).toBeTruthy();
    expect(screen.getByText(/avg 4.0\/5/)).toBeTruthy();
    expect(screen.getByText('2 beats')).toBeTruthy();

    fireEvent.change(screen.getByRole('textbox', { name: 'Search interview sessions' }), {
      target: { value: 'Frontend' },
    });
    const trigger = screen.getByRole('button', { name: /Advanced filters/i });
    const filters = await openFilters();
    fireEvent.change(within(filters).getByDisplayValue('All statuses'), {
      target: { value: 'active' },
    });
    fireEvent.click(within(filters).getByRole('button', { name: 'Apply filters' }));
    await waitFor(() => expect(document.activeElement).toBe(trigger));

    await waitFor(() => {
      expect(listResource).toHaveBeenCalledWith(
        'interview_sessions',
        expect.objectContaining({ q: 'Frontend', filters: { status: 'active' } }),
      );
    });
    // The waitFor above only proves the request fired; these read the rendered
    // response, so the first of them has to wait for it.
    expect(await screen.findByText(/Page active/)).toBeTruthy();
    await openDetailTab('Operations');
    expect(screen.getByRole('link', { name: /Accounts module/i }).getAttribute('href')).toBe(
      '/admin/users?open=profile-456',
    );
    await openDetailTab('Participants');
    expect(
      screen.getByRole('link', { name: 'Open participant profile-456 in Accounts' }),
    ).toBeTruthy();
  });

  it('averages only the criteria an interviewer actually scored', async () => {
    // 0 is the seeded "unscored" value in every rubric template, so counting it
    // would report a rated candidate as a bottom score.
    vi.mocked(getResource).mockResolvedValue({
      ...session,
      rubric: [
        { id: 'r1', score: 5 },
        { id: 'r2', score: 4 },
        { id: 'r3', score: 0 },
        { id: 'r4', score: 0 },
        { id: 'r5', score: 0 },
      ],
    });
    const { unmount } = render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );
    expect(await screen.findByText('5 criteria · avg 4.5/5 (2 scored)')).toBeTruthy();
    unmount();

    vi.mocked(getResource).mockResolvedValue({
      ...session,
      rubric: [{ id: 'r1', score: 0 }, { id: 'r2' }],
    });
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );
    expect(await screen.findByText('2 criteria · unscored')).toBeTruthy();
  });

  it('ends the checked active sessions and keeps failed sessions active', async () => {
    const endedSecond = { ...secondSession, status: 'ended', ended_at: '2026-08-02T01:00:00Z' };
    vi.mocked(listResource).mockImplementation(async (name) =>
      name === 'interview_participants'
        ? { rows: [], total: 0 }
        : { rows: [session, secondSession], total: 2 },
    );
    vi.mocked(endInterviewSessionsBatched).mockResolvedValue({
      ended: 1,
      failed: 1,
      updatedById: new Map([[endedSecond.id, endedSecond]]),
    });
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );
    const table = await screen.findByRole('table', { name: 'Interview sessions' });
    const bulk = screen.getByRole('button', { name: /End selected/ });
    expect(bulk.hasAttribute('disabled')).toBe(true);

    fireEvent.click(within(table).getByRole('checkbox', { name: 'Select all rows' }));
    fireEvent.click(screen.getByRole('button', { name: /End selected \(2\)/ }));
    expect(endInterviewSessionsBatched).not.toHaveBeenCalled();
    const dialog = await screen.findByRole('dialog', { name: 'End 2 sessions?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'End sessions' }));

    expect(endInterviewSessionsBatched).toHaveBeenCalledExactlyOnceWith([
      'session-123',
      'session-456',
    ]);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const second = within(table).getByRole('row', { name: /Backend loop/ });
    expect(within(second).getByText('ended')).toBeTruthy();
    // The failed one keeps its status, and the selection is cleared.
    expect(
      within(within(table).getByRole('row', { name: /Frontend loop/ })).getByText('active'),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: /End selected/ }).hasAttribute('disabled')).toBe(
      true,
    );
  });

  it('offers no bulk End or row selection without Interview manage', async () => {
    permission.canManage = false;
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );
    const table = await screen.findByRole('table', { name: 'Interview sessions' });
    expect(screen.queryByRole('button', { name: /End selected/ })).toBeNull();
    expect(within(table).queryByRole('checkbox', { name: 'Select all rows' })).toBeNull();
  });

  it('saves reviewer notes and recommendation', async () => {
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );
    await openDetailTab('Review');
    const notes = await screen.findByPlaceholderText('Operator notes for this session');
    fireEvent.change(notes, { target: { value: 'Needs follow-up on system design' } });
    fireEvent.change(screen.getByDisplayValue('Hire'), { target: { value: 'lean_hire' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save review' }));

    await waitFor(() => {
      expect(updateInterviewSession).toHaveBeenCalledWith(
        'session-123',
        expect.objectContaining({
          notes: 'Needs follow-up on system design',
          recommendation: 'lean_hire',
        }),
      );
    });
  });

  it('offers the recommendations the product writes and omits an unchanged one', async () => {
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );
    await openDetailTab('Review');
    const select = (await screen.findByDisplayValue('Hire')) as HTMLSelectElement;
    const values = Array.from(select.options).map((option) => option.value);
    expect(values).toEqual(['', 'strong_hire', 'hire', 'lean_hire', 'no_hire']);

    fireEvent.change(screen.getByPlaceholderText('Operator notes for this session'), {
      target: { value: 'Notes only' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save review' }));

    await waitFor(() => expect(updateInterviewSession).toHaveBeenCalled());
    // The save names the notes text it started from, so it cannot overwrite
    // notes the interviewer wrote in the live session meanwhile.
    expect(vi.mocked(updateInterviewSession).mock.calls[0]![1]).toEqual({
      notes: 'Notes only',
      expected_notes: 'Strong explanation',
    });
  });

  it('omits stale notes from a recommendation-only save', async () => {
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );
    await openDetailTab('Review');
    fireEvent.change(await screen.findByDisplayValue('Hire'), {
      target: { value: 'lean_hire' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save review' }));

    await waitFor(() => expect(updateInterviewSession).toHaveBeenCalled());
    expect(vi.mocked(updateInterviewSession).mock.calls[0]![1]).toEqual({
      recommendation: 'lean_hire',
    });
  });

  it('surfaces a failed detail fetch instead of spinning forever', async () => {
    vi.mocked(getResource).mockRejectedValue(new Error('detail exploded'));
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );

    expect(await screen.findByText(/detail exploded/)).toBeTruthy();
    expect(screen.queryByText('Loading session detail…')).toBeNull();
  });

  it('refreshes the open session without discarding typed notes', async () => {
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );
    await openDetailTab('Review');
    const notes = await screen.findByPlaceholderText('Operator notes for this session');
    fireEvent.change(notes, { target: { value: 'Unsaved thought' } });
    fireEvent.click(screen.getByRole('button', { name: /Refresh/ }));

    await waitFor(() => expect(vi.mocked(getResource).mock.calls.length).toBeGreaterThan(1));
    const after = await screen.findByPlaceholderText('Operator notes for this session');
    expect((after as HTMLTextAreaElement).value).toBe('Unsaved thought');
  });

  it('renders participant identity and admission, and flags a failed roster', async () => {
    vi.mocked(listResource).mockImplementation(async (name) => {
      if (name === 'interview_participants') {
        return {
          rows: [
            {
              session_id: 'session-123',
              profile_id: 'profile-456',
              role: 'guest',
              display_name: 'Grace Hopper',
              admission_status: 'pending',
              last_seen_at: '2026-08-02T00:05:00Z',
            },
          ],
          total: 1,
        };
      }
      return { rows: [session], total: 1 };
    });
    const { unmount } = render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );
    await openDetailTab('Participants');
    expect(await screen.findByText('Grace Hopper')).toBeTruthy();
    expect(screen.getByText('pending')).toBeTruthy();
    unmount();

    vi.mocked(listResource).mockImplementation(async (name) => {
      if (name === 'interview_participants') throw new Error('roster down');
      return { rows: [session], total: 1 };
    });
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );
    await openDetailTab('Participants');
    expect(await screen.findByText(/Participant roster could not be loaded/)).toBeTruthy();
    expect(screen.queryByText('No join evidence recorded yet.')).toBeNull();
  });

  it('tells an empty filter result apart from an empty module, and keeps paging reachable', async () => {
    vi.mocked(listResource).mockResolvedValue({ rows: [], total: 0 });
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );
    const sessions = await screen.findByTestId('panel-sessions');
    expect(await within(sessions).findByText('No interview sessions yet.')).toBeTruthy();
    expect(within(sessions).getByRole('button', { name: 'Prev' })).toBeTruthy();

    fireEvent.change(screen.getByRole('textbox', { name: 'Search interview sessions' }), {
      target: { value: 'nothing matches this' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(await within(sessions).findByText('No sessions match these filters.')).toBeTruthy();

    fireEvent.click(within(sessions).getByRole('button', { name: 'Clear filters' }));
    expect(await within(sessions).findByText('No interview sessions yet.')).toBeTruthy();
  });

  it('offers a retry when the session list fails', async () => {
    vi.mocked(listResource).mockImplementation(async (name) => {
      if (name === 'interview_participants') return { rows: [], total: 0 };
      throw new Error('list exploded');
    });
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );
    const sessions = await screen.findByTestId('panel-sessions');
    expect((await within(sessions).findByRole('alert')).textContent).toContain('list exploded');

    vi.mocked(listResource).mockImplementation(async (name) => {
      if (name === 'interview_participants') return { rows: [], total: 0 };
      return { rows: [session], total: 1 };
    });
    fireEvent.click(within(sessions).getByRole('button', { name: /Retry/ }));
    expect(await within(sessions).findByText('Frontend loop')).toBeTruthy();
  });

  it('says how much of the roster is on screen and loads the rest', async () => {
    vi.mocked(listResource).mockImplementation(async (name, params) => {
      if (name === 'interview_participants') {
        const end = params?.end ?? 50;
        return {
          rows: Array.from({ length: Math.min(end, 60) }, (_, i) => ({
            session_id: 'session-123',
            profile_id: `profile-${i}`,
            role: 'guest',
          })),
          total: 60,
        };
      }
      return { rows: [session], total: 1 };
    });
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );
    await openDetailTab('Participants');
    expect(await screen.findByText('Participants (50 of 60)')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Load more participants' }));
    expect(await screen.findByText('Participants (60 of 60)')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Load more participants' })).toBeNull();
  });

  it('pages a roster past the 200 rows the server returns per request', async () => {
    const requests: { start: number; end: number }[] = [];
    vi.mocked(listResource).mockImplementation(async (name, params) => {
      if (name === 'interview_participants') {
        const start = params?.start ?? 0;
        // The admin list endpoint clamps every window to 200 rows.
        const end = Math.min(params?.end ?? 50, start + 200, 330);
        requests.push({ start, end: params?.end ?? 50 });
        return {
          rows: Array.from({ length: Math.max(0, end - start) }, (_, i) => ({
            session_id: 'session-123',
            profile_id: `profile-${start + i}`,
            role: 'guest',
          })),
          total: 330,
        };
      }
      return { rows: [session], total: 1 };
    });
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );
    await openDetailTab('Participants');
    expect(await screen.findByText('Participants (50 of 330)')).toBeTruthy();
    const more = () =>
      fireEvent.click(screen.getByRole('button', { name: 'Load more participants' }));
    for (const shown of [100, 150, 200, 250, 300]) {
      more();
      expect(await screen.findByText(`Participants (${shown} of 330)`)).toBeTruthy();
    }
    more();
    expect(await screen.findByText('Participants (330 of 330)')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Load more participants' })).toBeNull();
    expect(screen.getAllByRole('link', { name: /^Open participant profile-/ })).toHaveLength(330);
    // No request asks the server for more than it returns.
    expect(requests.every(({ start, end }) => end - start <= 200)).toBe(true);
  });

  it('opens the session named by ?open= even when it is off the current page', async () => {
    vi.mocked(getResource).mockImplementation(async (_name, id) => ({
      ...session,
      id,
      title: id === 'session-999' ? 'Deep linked loop' : session.title,
    }));
    render(
      <MemoryRouter initialEntries={['/interview?open=session-999']}>
        <InterviewWorkbench />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(getResource).toHaveBeenCalledWith('interview_sessions', 'session-999');
    });
    expect(await screen.findByRole('heading', { name: 'Deep linked loop' })).toBeTruthy();
  });

  it('toggles the guest link with a one-field patch', async () => {
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );
    await openDetailTab('Operations');
    fireEvent.click(await screen.findByRole('button', { name: 'Enable guest link' }));

    const dialog = await screen.findByRole('dialog', { name: 'Enable the guest link?' });
    expect(updateInterviewSession).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enable guest link' }));

    await waitFor(() => {
      expect(updateInterviewSession).toHaveBeenCalledWith('session-123', {
        guest_link_enabled: true,
      });
    });
  });

  it('disables the guest link without confirming', async () => {
    vi.mocked(getResource).mockResolvedValue({ ...session, guest_link_enabled: true });
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );
    await openDetailTab('Operations');
    fireEvent.click(await screen.findByRole('button', { name: 'Disable guest link' }));

    await waitFor(() => {
      expect(updateInterviewSession).toHaveBeenCalledWith('session-123', {
        guest_link_enabled: false,
      });
    });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps review and session ops read-only without interview manage', async () => {
    permission.canManage = false;
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );
    await openDetailTab('Review');
    const context = screen.getByTestId('panel-context');
    expect((await within(context).findAllByText(/Read-only access/)).length).toBe(2);
    expect(
      within(context).getByRole('button', { name: 'Save review' }).hasAttribute('disabled'),
    ).toBe(true);
    expect(within(context).getByLabelText('Reviewer notes').hasAttribute('disabled')).toBe(true);

    await openDetailTab('Operations');
    for (const name of ['Enable guest link', 'Lock canvas', 'End session']) {
      expect(within(context).getByRole('button', { name }).hasAttribute('disabled')).toBe(true);
    }
  });

  it('retries a failed session detail load in place', async () => {
    vi.mocked(getResource)
      .mockRejectedValueOnce(new Error('detail transport failed'))
      .mockResolvedValueOnce(session);
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );
    const context = screen.getByTestId('panel-context');
    expect((await within(context).findByRole('alert')).textContent).toContain(
      'detail transport failed',
    );
    fireEvent.click(within(context).getByRole('button', { name: 'Retry' }));
    await openDetailTab('Summary');
    expect(await within(context).findByText('room-abc')).toBeTruthy();
  });

  it('ends a live session from Session ops, after confirming', async () => {
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );
    await openDetailTab('Operations');
    fireEvent.click(await screen.findByRole('button', { name: 'End session' }));

    const dialog = await screen.findByRole('dialog', { name: 'End this session?' });
    expect(updateInterviewSession).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'End session' }));

    await waitFor(() => {
      expect(updateInterviewSession).toHaveBeenCalledWith('session-123', {
        status: 'ended',
      });
    });
  });

  it('keeps the guest-link and End dialogs open with the error when the write fails', async () => {
    vi.mocked(updateInterviewSession).mockResolvedValue({
      ok: false,
      status: 409,
      error: 'Session changed elsewhere',
    });
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );
    await openDetailTab('Operations');

    fireEvent.click(await screen.findByRole('button', { name: 'Enable guest link' }));
    const guestDialog = await screen.findByRole('dialog', { name: 'Enable the guest link?' });
    fireEvent.click(within(guestDialog).getByRole('button', { name: 'Enable guest link' }));
    expect((await within(guestDialog).findByRole('alert')).textContent).toBe(
      'Session changed elsewhere',
    );
    expect(screen.getByRole('dialog', { name: 'Enable the guest link?' })).toBeTruthy();
    fireEvent.click(within(guestDialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: 'End session' }));
    const endDialog = await screen.findByRole('dialog', { name: 'End this session?' });
    fireEvent.click(within(endDialog).getByRole('button', { name: 'End session' }));
    expect((await within(endDialog).findByRole('alert')).textContent).toBe(
      'Session changed elsewhere',
    );
    expect(screen.getByRole('dialog', { name: 'End this session?' })).toBeTruthy();
    expect(updateInterviewSession).toHaveBeenCalledTimes(2);
  });

  it('offers the reverse control on a session that already ended', async () => {
    const ended = { ...session, status: 'ended', ended_at: '2026-08-02T00:40:00Z' };
    vi.mocked(listResource).mockImplementation(async (name) => {
      if (name === 'interview_participants') return { rows: [], total: 0 };
      return { rows: [ended], total: 1 };
    });
    vi.mocked(getResource).mockResolvedValue(ended);
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );
    await openDetailTab('Operations');
    fireEvent.click(await screen.findByRole('button', { name: 'Reopen session' }));
    fireEvent.click(
      within(await screen.findByRole('dialog', { name: 'Reopen this session?' })).getByRole(
        'button',
        { name: 'Reopen session' },
      ),
    );

    await waitFor(() => {
      expect(updateInterviewSession).toHaveBeenCalledWith('session-123', {
        status: 'active',
      });
    });
  });

  it('asks before switching away from an unsaved review', async () => {
    vi.mocked(listResource).mockImplementation(async (name) => {
      if (name === 'interview_participants') return { rows: [], total: 0 };
      return { rows: [session, secondSession], total: 2 };
    });
    vi.mocked(getResource).mockImplementation(async (_name, id) =>
      id === secondSession.id ? secondSession : session,
    );
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );
    await openDetailTab('Review');
    fireEvent.change(await screen.findByPlaceholderText('Operator notes for this session'), {
      target: { value: 'Unsaved thought' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Backend loop' }));

    expect(await screen.findByRole('dialog', { name: 'Discard unsaved review?' })).toBeTruthy();
    expect(getResource).not.toHaveBeenCalledWith('interview_sessions', secondSession.id);
    fireEvent.click(screen.getByRole('button', { name: 'Discard and switch' }));

    await waitFor(() =>
      expect(getResource).toHaveBeenCalledWith('interview_sessions', secondSession.id),
    );
    expect(
      (
        (await screen.findByPlaceholderText(
          'Operator notes for this session',
        )) as HTMLTextAreaElement
      ).value,
    ).toBe('Backend notes');
  });

  it('asks before an outbound link leaves the module with an unsaved review', async () => {
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );
    await openDetailTab('Review');
    fireEvent.change(await screen.findByPlaceholderText('Operator notes for this session'), {
      target: { value: 'Unsaved thought' },
    });
    await openDetailTab('Operations');
    fireEvent.click(screen.getByRole('link', { name: /Session row/i }));

    const dialog = await screen.findByRole('dialog', { name: 'Discard unsaved review?' });
    expect(within(dialog).getByRole('button', { name: 'Discard and leave' })).toBeTruthy();
  });

  it('lets a cmd/ctrl-click open a link in a new tab without the discard prompt', async () => {
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );
    await openDetailTab('Review');
    fireEvent.change(await screen.findByPlaceholderText('Operator notes for this session'), {
      target: { value: 'Unsaved thought' },
    });
    await openDetailTab('Operations');
    const link = screen.getByRole('link', { name: /Session row/i });
    const event = new MouseEvent('click', { bubbles: true, cancelable: true, metaKey: true });
    fireEvent(link, event);

    expect(event.defaultPrevented).toBe(false);
    expect(screen.queryByRole('dialog', { name: 'Discard unsaved review?' })).toBeNull();
  });

  it('locks the review fields while the save is in flight', async () => {
    let resolveUpdate!: (value: { ok: true; data: typeof session; status: number }) => void;
    vi.mocked(updateInterviewSession).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveUpdate = resolve;
        }),
    );
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );
    await openDetailTab('Review');
    const notes = await screen.findByPlaceholderText('Operator notes for this session');
    fireEvent.change(notes, { target: { value: 'Half a thought' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save review' }));

    await waitFor(() => expect((notes as HTMLTextAreaElement).disabled).toBe(true));
    expect((screen.getByLabelText('Recommendation') as HTMLSelectElement).disabled).toBe(true);

    await act(async () => {
      resolveUpdate({ ok: true, status: 200, data: { ...session, notes: 'Half a thought' } });
    });
    await waitFor(() =>
      expect(
        (screen.getByPlaceholderText('Operator notes for this session') as HTMLTextAreaElement)
          .disabled,
      ).toBe(false),
    );
  });

  it('announces the session-detail load the way the session list does', async () => {
    let release!: (row: typeof session) => void;
    vi.mocked(listResource).mockImplementation(async (name) => {
      if (name === 'interview_participants') return { rows: [], total: 0 };
      return { rows: [session, secondSession], total: 2 };
    });
    vi.mocked(getResource).mockImplementation((_name, id) =>
      id === secondSession.id
        ? new Promise((resolve) => {
            release = resolve;
          })
        : Promise.resolve(session),
    );
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Backend loop' }));

    const context = screen.getByTestId('panel-context');
    await waitFor(() =>
      expect(within(context).getByRole('status').textContent).toContain('Loading session detail…'),
    );
    await act(async () => {
      release(secondSession);
    });
    expect(within(context).queryByText('Loading session detail…')).toBeNull();
  });

  it('does not let an in-flight detail fetch revert a saved review', async () => {
    let releaseDetail: ((row: typeof session) => void) | null = null;
    let holdDetail = false;
    vi.mocked(getResource).mockImplementation(() =>
      holdDetail
        ? new Promise((resolve) => {
            releaseDetail = resolve;
          })
        : Promise.resolve(session),
    );
    vi.mocked(updateInterviewSession).mockImplementation(async (_id, patch) => ({
      ok: true,
      status: 200,
      data: { ...session, ...(patch as Record<string, unknown>) },
    }));
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );
    await openDetailTab('Review');
    await screen.findByPlaceholderText('Operator notes for this session');

    // Refresh first, then save before the detail round-trip comes back.
    holdDetail = true;
    fireEvent.click(screen.getByRole('button', { name: /Refresh/ }));
    await waitFor(() => expect(releaseDetail).not.toBeNull());
    fireEvent.change(screen.getByPlaceholderText('Operator notes for this session'), {
      target: { value: 'Saved notes' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save review' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Save review' }).hasAttribute('disabled')).toBe(
        true,
      ),
    );

    // The stale fetch resolves with the pre-save row; it must not win.
    await act(async () => {
      releaseDetail?.(session);
    });
    expect(
      (screen.getByPlaceholderText('Operator notes for this session') as HTMLTextAreaElement).value,
    ).toBe('Saved notes');
  });

  it('does not let a late session operation overwrite a newly selected detail', async () => {
    vi.mocked(listResource).mockImplementation(async (name) => {
      if (name === 'interview_participants') return { rows: [], total: 0 };
      return { rows: [session, secondSession], total: 2 };
    });
    vi.mocked(getResource).mockImplementation(async (_name, id) =>
      id === secondSession.id ? secondSession : session,
    );
    let resolveUpdate!: (value: { ok: true; data: typeof session; status: number }) => void;
    vi.mocked(updateInterviewSession).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveUpdate = resolve;
        }),
    );
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );
    await openDetailTab('Operations');
    fireEvent.click(await screen.findByRole('button', { name: 'Enable guest link' }));
    const guestDialog = await screen.findByRole('dialog', { name: 'Enable the guest link?' });
    fireEvent.click(within(guestDialog).getByRole('button', { name: 'Enable guest link' }));
    await waitFor(() => expect(updateInterviewSession).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'Backend loop' }));
    await openDetailTab('Summary');
    const context = screen.getByTestId('panel-context');
    await within(context).findByText('Backend loop');

    await act(async () => {
      resolveUpdate({
        ok: true,
        status: 200,
        data: session,
      });
    });
    expect(within(context).getByText('Backend loop')).toBeTruthy();
  });
  it('keeps the selected session in the URL so a reload reopens it', async () => {
    vi.mocked(listResource).mockImplementation(async (name) => {
      if (name === 'interview_participants') return { rows: [], total: 0 };
      return { rows: [session, secondSession], total: 2 };
    });
    vi.mocked(getResource).mockImplementation(async (_name, id) =>
      id === secondSession.id ? secondSession : session,
    );
    render(
      <MemoryRouter initialEntries={['/interview']}>
        <InterviewWorkbench />
        <LocationProbe />
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Backend loop' }));
    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe('?open=session-456'),
    );
    expect(await screen.findByRole('heading', { name: 'Backend loop' })).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Scheduling' }));
    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe('?open=session-456&tab=scheduling'),
    );
  });

  it('opens the scheduling tab named by ?tab=', async () => {
    render(
      <MemoryRouter initialEntries={['/interview?tab=scheduling']}>
        <InterviewWorkbench />
      </MemoryRouter>,
    );
    const schedulingTab = await screen.findByRole('tab', { name: 'Scheduling' });
    expect(schedulingTab.getAttribute('aria-selected')).toBe('true');
    expect(await screen.findByText('Scheduling operations')).toBeTruthy();
  });

  it('offers no explorer or Accounts links to an operator without those grants', async () => {
    // The Interview grant is sufficient on its own; links into modules the
    // operator cannot open only lead to a refusal.
    permission.otherModules = false;
    render(
      <MemoryRouter>
        <InterviewWorkbench />
      </MemoryRouter>,
    );
    await screen.findByRole('button', { name: 'Frontend loop' });
    expect(screen.queryByRole('link', { name: /DB/ })).toBeNull();
    await openDetailTab('Operations');
    expect(screen.queryByRole('link', { name: /Session row/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /Accounts module/ })).toBeNull();
    await openDetailTab('Participants');
    expect(screen.queryByRole('link', { name: /Open participant/ })).toBeNull();
  });

  describe('sessions CSV export', () => {
    it('walks the applied filter, records the export, then downloads', async () => {
      vi.mocked(recordResourceExport).mockResolvedValue(undefined);
      render(
        <MemoryRouter>
          <InterviewWorkbench />
        </MemoryRouter>,
      );
      await screen.findByRole('table', { name: 'Interview sessions' });
      fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
      await waitFor(() => expect(vi.mocked(downloadCsv)).toHaveBeenCalled());
      expect(vi.mocked(listResource)).toHaveBeenCalledWith('interview_sessions', {
        sort: 'updated_at',
        order: 'desc',
        start: 0,
        end: 200,
      });
      expect(vi.mocked(recordResourceExport)).toHaveBeenCalledWith('interview_sessions', {
        format: 'csv',
        rows: 1,
        sort: 'updated_at',
        order: 'desc',
      });
      const [name, , rows] = vi.mocked(downloadCsv).mock.calls[0]!;
      expect(name).toBe('interview-sessions');
      expect(rows).toHaveLength(1);
    });

    it('produces no file when the export cannot be recorded', async () => {
      vi.mocked(recordResourceExport).mockRejectedValue(new Error('audit failed'));
      render(
        <MemoryRouter>
          <InterviewWorkbench />
        </MemoryRouter>,
      );
      await screen.findByRole('table', { name: 'Interview sessions' });
      fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
      await waitFor(() => expect(vi.mocked(recordResourceExport)).toHaveBeenCalled());
      expect(vi.mocked(downloadCsv)).not.toHaveBeenCalled();
    });

    it('renders the page header as the shared module header', async () => {
      const { container } = render(
        <MemoryRouter>
          <InterviewWorkbench />
        </MemoryRouter>,
      );
      await screen.findByRole('table', { name: 'Interview sessions' });
      expect(container.querySelector('.admin-module-header h1')?.textContent).toBe('Interview ops');
    });

    it('skips session fetches when opened directly on ?tab=scheduling', async () => {
      render(
        <MemoryRouter initialEntries={['/admin/interview?tab=scheduling']}>
          <InterviewWorkbench />
        </MemoryRouter>,
      );
      await screen.findByText('Scheduling operations');
      expect(vi.mocked(listResource)).not.toHaveBeenCalled();
      expect(vi.mocked(getResource)).not.toHaveBeenCalled();
    });

    it('preserves notes typed while saveReview is in flight', async () => {
      let resolveSave!: (value: { ok: true; status: number; data: typeof session }) => void;
      vi.mocked(updateInterviewSession).mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSave = resolve as typeof resolveSave;
          }),
      );
      render(
        <MemoryRouter>
          <InterviewWorkbench />
        </MemoryRouter>,
      );
      await openDetailTab('Review');
      const notes = await screen.findByRole('textbox', { name: /notes/i });
      fireEvent.change(notes, { target: { value: 'Draft 1' } });
      fireEvent.click(screen.getByRole('button', { name: /save review/i }));
      // Type more while the PATCH is still unresolved.
      fireEvent.change(notes, { target: { value: 'Draft 1 + extra' } });
      await act(async () => {
        resolveSave({ ok: true, status: 200, data: { ...session, notes: 'Draft 1' } });
      });
      expect((notes as HTMLTextAreaElement).value).toBe('Draft 1 + extra');
    });
  });
});
