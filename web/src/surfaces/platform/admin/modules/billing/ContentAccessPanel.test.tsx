/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fetchAdminContentAccess,
  updateAdminContentAccess,
  type AdminContentAccess,
} from '@linearbits/shared/billing/adminApi';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { ContentAccessPanel } from './ContentAccessPanel';

vi.mock('@linearbits/shared/billing/adminApi', async () => {
  const actual = await vi.importActual<typeof import('@linearbits/shared/billing/adminApi')>(
    '@linearbits/shared/billing/adminApi',
  );
  return { ...actual, fetchAdminContentAccess: vi.fn(), updateAdminContentAccess: vi.fn() };
});

vi.mock('@admin/shell/forms/adminFormUi', async () => {
  const actual = await vi.importActual<typeof import('@admin/shell/forms/adminFormUi')>(
    '@admin/shell/forms/adminFormUi',
  );
  return { ...actual, useUnsavedChangesWarning: vi.fn() };
});

// The real Popover backs the panel's eye buttons; only the dialog is stubbed.
vi.mock('@admin/shell/overlays', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@admin/shell/overlays')>()),
  Dialog: ({
    open,
    title,
    children,
    footer,
  }: {
    open: boolean;
    title: string;
    children?: React.ReactNode;
    footer?: React.ReactNode;
  }) =>
    open ? (
      <div role="dialog" aria-label={title}>
        {children}
        {footer}
      </div>
    ) : null,
}));

const permission = vi.hoisted(() => ({ canManage: true }));
vi.mock('@admin/shell/useAdminPermission', () => ({
  useAdminModulePermission: () => permission.canManage,
}));

const placement = (
  courseId: string,
  courseTitle: string,
  topicTitle = '',
  gate?: 'course',
  freeSet?: boolean,
) => ({
  itemId: `${courseId}-item`,
  courseId,
  courseTitle,
  topicId: topicTitle ? `${courseId}-topic` : '',
  topicTitle,
  ...(gate ? { gate } : {}),
  ...(freeSet ? { freeSet } : {}),
});

const SNAPSHOT: AdminContentAccess = {
  freeSetActive: true,
  courses: [
    {
      id: 'graphs',
      title: 'Graphs',
      family: 'Graphs',
      group: 'curated',
      sortOrder: 2,
      isPro: true,
      preview: true,
      totalProblems: 3,
      proProblems: 2,
    },
    {
      id: 'arrays',
      title: 'Arrays',
      family: 'Arrays',
      group: 'curated',
      sortOrder: 1,
      isPro: false,
      preview: true,
      totalProblems: 4,
      proProblems: 3,
    },
    {
      id: 'dp',
      title: 'Dynamic Programming',
      family: 'DP',
      group: 'curated',
      sortOrder: 3,
      isPro: false,
      preview: true,
      requirement: { kind: 'offer', id: 'dp-pack', preview: true },
      totalProblems: 1,
      proProblems: 0,
    },
  ],
  problems: [
    {
      id: 'two-sum',
      title: 'Two Sum',
      difficulty: 'Easy',
      placements: [placement('arrays', 'Arrays', 'Basics')],
      isPro: false,
      effectivePro: false,
    },
    {
      id: 'three-sum',
      title: '3Sum',
      difficulty: 'Medium',
      placements: [placement('arrays', 'Arrays')],
      isPro: true,
      effectivePro: true,
    },
    {
      id: 'coin-change',
      title: 'Coin Change',
      difficulty: 'Medium',
      placements: [placement('arrays', 'Arrays')],
      isPro: false,
      requirement: { kind: 'offer', id: 'dp-pack', preview: true },
      // An offer wall is a purchase: it does not wall a signed-in member.
      effectivePro: false,
    },
    {
      id: 'bfs',
      title: 'BFS',
      difficulty: 'Easy',
      placements: [placement('graphs', 'Graphs', 'Traversal', 'course')],
      isPro: false,
      inheritedFrom: ['graphs'],
      effectivePro: true,
    },
    {
      id: 'islands',
      title: 'Number of Islands',
      difficulty: 'Medium',
      placements: [placement('graphs', 'Graphs', '', 'course'), placement('arrays', 'Arrays')],
      isPro: false,
      inheritedFrom: ['graphs'],
      effectivePro: true,
    },
    {
      id: 'dfs',
      title: 'DFS',
      difficulty: 'Easy',
      placements: [placement('graphs', 'Graphs', '', undefined, true)],
      isPro: false,
      effectivePro: false,
      freeSet: true,
    },
    {
      id: 'knapsack',
      title: 'Knapsack',
      difficulty: 'Hard',
      placements: [placement('dp', 'Dynamic Programming')],
      isPro: false,
      // Its course is sold separately (an offer), not a plan paywall.
      effectivePro: false,
    },
  ],
  totals: { problems: 7, freeProblems: 4, proProblems: 3, courses: 3, proCourses: 1 },
};

function renderPanel() {
  return render(
    <ToastProvider>
      <ContentAccessPanel />
    </ToastProvider>,
  );
}

async function openCourse(title: string) {
  const group = await screen.findByRole('listitem', { name: `${title} course` });
  fireEvent.click(within(group).getByRole('button', { name: new RegExp(`^${title}`) }));
  return group;
}

function accessSwitch(name: string) {
  return screen.getByRole('switch', { name }) as HTMLButtonElement;
}

beforeEach(() => {
  permission.canManage = true;
  vi.mocked(fetchAdminContentAccess).mockResolvedValue({ ok: true, status: 200, data: SNAPSHOT });
  vi.mocked(updateAdminContentAccess).mockResolvedValue({
    ok: true,
    status: 200,
    data: { ok: true, changed: 2, totals: SNAPSHOT.totals },
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('ContentAccessPanel', () => {
  it('shows the effective totals and lists courses in catalog order', async () => {
    renderPanel();
    expect(await screen.findByText('4 free · 3 Pro of 7')).toBeTruthy();
    const courses = screen.getAllByRole('listitem', { name: / course$/ });
    expect(courses.map((li) => li.getAttribute('aria-label'))).toEqual([
      'Arrays course',
      'Graphs course',
      'Dynamic Programming course',
    ]);
    expect(accessSwitch('Graphs course access').getAttribute('aria-checked')).toBe('true');
    expect(accessSwitch('Arrays course access').getAttribute('aria-checked')).toBe('false');
    // A sold-separately course is not a plan paywall: no switch, a read-only label.
    expect(screen.queryByRole('switch', { name: 'Dynamic Programming course access' })).toBeNull();
    expect(
      within(screen.getByRole('listitem', { name: 'Dynamic Programming course' })).getByText(
        'Sold separately',
      ),
    ).toBeTruthy();
  });

  it('shows problems in a Pro course as Pro via course, except the free practice set', async () => {
    renderPanel();
    const graphs = await openCourse('Graphs');
    const bfs = within(graphs).getByRole('listitem', { name: 'BFS' });
    expect(within(bfs).getByText('Pro via course')).toBeTruthy();
    expect(accessSwitch('BFS access').disabled).toBe(true);
    expect(accessSwitch('BFS access').getAttribute('aria-checked')).toBe('true');

    const dfs = within(graphs).getByRole('listitem', { name: 'DFS' });
    expect(within(dfs).getByText('Free practice set')).toBeTruthy();
    expect(accessSwitch('DFS access').disabled).toBe(false);
    expect(accessSwitch('DFS access').getAttribute('aria-checked')).toBe('false');

    // A problem placed in two courses is Pro through the Pro one, wherever it is listed.
    const arrays = await openCourse('Arrays');
    const islands = within(arrays).getByRole('listitem', { name: 'Number of Islands' });
    expect(within(islands).getByText('Pro via Graphs')).toBeTruthy();
    expect(within(islands).getByText(/also in Graphs/)).toBeTruthy();
    const coin = within(arrays).getByRole('listitem', { name: 'Coin Change' });
    expect(within(coin).getByText('Sold separately')).toBeTruthy();
    expect(within(coin).queryByRole('switch')).toBeNull();
  });

  it('keeps a Pro course wall when a legacy item row sits on the same placement', async () => {
    vi.mocked(fetchAdminContentAccess).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        ...SNAPSHOT,
        problems: SNAPSHOT.problems.map((p) =>
          p.id === 'bfs'
            ? {
                ...p,
                placements: [{ ...placement('graphs', 'Graphs', 'Traversal'), gate: 'item' }],
              }
            : p,
        ),
      },
    });
    renderPanel();
    const graphs = await openCourse('Graphs');
    const bfs = within(graphs).getByRole('listitem', { name: 'BFS' });
    expect(within(bfs).getByText('Pro via course')).toBeTruthy();
    expect(screen.getByText('4 free · 3 Pro of 7')).toBeTruthy();

    // Freeing the course frees it: the legacy row does not wall a member.
    fireEvent.click(accessSwitch('Graphs course access'));
    expect(accessSwitch('BFS access').disabled).toBe(false);
    expect(accessSwitch('BFS access').getAttribute('aria-checked')).toBe('false');
  });

  it('keeps a toggle as a draft and recomputes the effect live', async () => {
    renderPanel();
    await openCourse('Arrays');
    fireEvent.click(accessSwitch('Two Sum access'));
    expect(accessSwitch('Two Sum access').getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText('1 change')).toBeTruthy();
    expect(screen.getByText('3 free · 4 Pro of 7 (after changes)')).toBeTruthy();
    expect(updateAdminContentAccess).not.toHaveBeenCalled();

    // Toggling back to the saved state drops the draft.
    fireEvent.click(accessSwitch('Two Sum access'));
    expect(screen.queryByText('1 change')).toBeNull();
    expect(screen.getByText('4 free · 3 Pro of 7')).toBeTruthy();

    // Making Graphs free frees what it was locking.
    fireEvent.click(accessSwitch('Graphs course access'));
    await openCourse('Graphs');
    expect(accessSwitch('BFS access').disabled).toBe(false);
    expect(accessSwitch('BFS access').getAttribute('aria-checked')).toBe('false');
    expect(screen.getByText('6 free · 1 Pro of 7 (after changes)')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(accessSwitch('Graphs course access').getAttribute('aria-checked')).toBe('true');
  });

  it('saves exactly the changed ids with the reason, then reloads', async () => {
    renderPanel();
    await openCourse('Arrays');
    fireEvent.click(accessSwitch('Two Sum access'));
    fireEvent.click(accessSwitch('Graphs course access'));
    fireEvent.click(screen.getByRole('button', { name: 'Review & save' }));

    const dialog = screen.getByRole('dialog', { name: 'Save content access?' });
    const changes = within(dialog).getByRole('list', { name: 'Pending changes' });
    expect(
      within(changes)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['Course: Graphs — Pro → Free', 'Problem: Two Sum — Free → Pro']);
    fireEvent.change(within(dialog).getByLabelText('Reason for the audit log'), {
      target: { value: '  Launch pricing  ' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /Save 2 changes/ }));

    await waitFor(() => expect(updateAdminContentAccess).toHaveBeenCalledTimes(1));
    expect(updateAdminContentAccess).toHaveBeenCalledWith({
      reason: 'Launch pricing',
      courses: [{ courseId: 'graphs', isPro: false }],
      problems: [{ problemId: 'two-sum', isPro: true }],
    });
    await waitFor(() => expect(fetchAdminContentAccess).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByText('2 changes')).toBeNull();
    expect(await screen.findByText('Content access saved: 2 changes.')).toBeTruthy();
  });

  it('requires a reason before saving', async () => {
    renderPanel();
    await openCourse('Arrays');
    fireEvent.click(accessSwitch('Two Sum access'));
    fireEvent.click(screen.getByRole('button', { name: 'Review & save' }));
    const dialog = screen.getByRole('dialog');
    const save = within(dialog).getByRole('button', { name: /Save 1 change/ }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.change(within(dialog).getByLabelText('Reason for the audit log'), {
      target: { value: '   ' },
    });
    expect(save.disabled).toBe(true);
    fireEvent.click(save);
    expect(updateAdminContentAccess).not.toHaveBeenCalled();
  });

  it('keeps the drafts and shows the server error when a save is refused', async () => {
    vi.mocked(updateAdminContentAccess).mockResolvedValue({
      ok: false,
      status: 409,
      error: 'not a plan paywall, edit it in Billing Catalog → Paywalls: problem two-sum',
    });
    renderPanel();
    await openCourse('Arrays');
    fireEvent.click(accessSwitch('Two Sum access'));
    fireEvent.click(screen.getByRole('button', { name: 'Review & save' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Reason for the audit log'), {
      target: { value: 'Try' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /Save 1 change/ }));
    expect(await within(dialog).findByRole('alert')).toBeTruthy();
    expect(within(dialog).getByRole('alert').textContent).toContain('not a plan paywall');
    // A refused save re-reads the rows; this draft is still valid, so it stays.
    await waitFor(() => expect(fetchAdminContentAccess).toHaveBeenCalledTimes(2));
    expect(screen.getByText('1 change')).toBeTruthy();
  });

  it('drops a draft whose row became sold separately on the re-read', async () => {
    vi.mocked(updateAdminContentAccess).mockResolvedValue({
      ok: false,
      status: 409,
      error: 'not a plan paywall: problem two-sum',
    });
    renderPanel();
    await openCourse('Arrays');
    fireEvent.click(accessSwitch('Two Sum access'));
    expect(screen.getByText('1 change')).toBeTruthy();
    vi.mocked(fetchAdminContentAccess).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        ...SNAPSHOT,
        problems: SNAPSHOT.problems.map((p) =>
          p.id === 'two-sum'
            ? { ...p, requirement: { kind: 'offer', id: 'single', preview: true } }
            : p,
        ),
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Review & save' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Reason for the audit log'), {
      target: { value: 'Try' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /Save 1 change/ }));
    await waitFor(() => expect(screen.queryByText('1 change')).toBeNull());
  });

  it('applies the per-course quick actions as drafts', async () => {
    renderPanel();
    const graphs = await openCourse('Graphs');
    fireEvent.click(within(graphs).getByRole('button', { name: 'Make Easy problems free' }));
    // Easy problems cannot be free inside a Pro course: the course goes Free and
    // the Medium problem keeps Pro on its own switch. DFS was already free.
    expect(accessSwitch('Graphs course access').getAttribute('aria-checked')).toBe('false');
    expect(accessSwitch('BFS access').getAttribute('aria-checked')).toBe('false');
    expect(accessSwitch('Number of Islands access').getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText('2 changes')).toBeTruthy();

    fireEvent.click(within(graphs).getByRole('button', { name: 'All Free' }));
    expect(accessSwitch('Number of Islands access').getAttribute('aria-checked')).toBe('false');
    expect(screen.getByText('1 change')).toBeTruthy();
  });

  it('filters to changed rows and by search', async () => {
    renderPanel();
    await openCourse('Arrays');
    fireEvent.click(accessSwitch('Two Sum access'));
    fireEvent.change(screen.getByLabelText('Access filter'), { target: { value: 'changed' } });
    expect(screen.getByRole('listitem', { name: 'Two Sum' })).toBeTruthy();
    expect(screen.queryByRole('listitem', { name: '3Sum' })).toBeNull();
    expect(screen.queryByRole('listitem', { name: 'Graphs course' })).toBeNull();

    fireEvent.change(screen.getByLabelText('Access filter'), { target: { value: 'all' } });
    fireEvent.change(screen.getByLabelText('Search problems'), { target: { value: 'traversal' } });
    expect(screen.getByRole('listitem', { name: 'BFS' })).toBeTruthy();
    expect(screen.queryByRole('listitem', { name: 'Arrays course' })).toBeNull();
  });

  it('is read-only without manage access', async () => {
    permission.canManage = false;
    renderPanel();
    const graphs = await openCourse('Graphs');
    expect(screen.getByText(/Read-only/)).toBeTruthy();
    expect(accessSwitch('Graphs course access').disabled).toBe(true);
    expect(accessSwitch('DFS access').disabled).toBe(true);
    expect(within(graphs).queryByRole('button', { name: 'All Free' })).toBeNull();
    fireEvent.click(accessSwitch('Graphs course access'));
    expect(screen.queryByRole('button', { name: 'Review & save' })).toBeNull();
  });

  it('offers a retry when the read fails', async () => {
    vi.mocked(fetchAdminContentAccess).mockResolvedValueOnce({
      ok: false,
      status: 403,
      error: 'forbidden',
    });
    renderPanel();
    expect(await screen.findByText('forbidden')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Retry/ }));
    expect(await screen.findByText('4 free · 3 Pro of 7')).toBeTruthy();
  });
});
