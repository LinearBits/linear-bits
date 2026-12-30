/**
 * @vitest-environment happy-dom
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RunHistoryEntry } from '@/store/persistence/runHistory';
import { SubmissionHistoryPopover } from './SubmissionHistoryPopover';

const api = vi.hoisted(() => ({
  list: vi.fn(),
  detail: vi.fn(),
  record: vi.fn(),
}));
const submissionListeners = new Map<string, Set<() => void>>();

const authState = vi.hoisted(() => ({
  current: null as { userId: string; isAnonymous: boolean; identityEpoch?: number } | null,
}));

const openAuthDialog = vi.hoisted(() => vi.fn());
const access = vi.hoisted(() => ({
  current: { canMark: true, planUnresolved: false, requireAccount: vi.fn() },
}));

const ml = vi.hoisted(() => ({ gate: 'closed', fetchMlTool: vi.fn() }));
vi.mock('@/hooks/useMlInsight', () => ({
  useMlGate: () => ({ gate: ml.gate, owner: ml.gate === 'open' ? 'u1' : null }),
}));
vi.mock('@/platform/api/mlApi', () => ({ fetchMlTool: ml.fetchMlTool }));

vi.mock('./submissionsClient', () => ({
  submissionsApi: api,
  subscribeSubmissionHistory(_runtime: unknown, itemId: string, listener: () => void) {
    const listeners = submissionListeners.get(itemId) ?? new Set<() => void>();
    submissionListeners.set(itemId, listeners);
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
}));
vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => authState.current }));
vi.mock('@/platform/session/authDialogStore', () => ({ openAuthDialog }));
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => access.current,
}));

async function click(element: Element): Promise<void> {
  await act(async () => {
    fireEvent.click(element);
  });
}

const localSuiteRun: RunHistoryEntry = {
  at: Date.now(),
  status: 'failed',
  caseLabel: 'Suite',
  ms: 480,
  preview: '2/3 passed',
  suite: { passed: 2, total: 3 },
  verdict: 'wrong-answer',
  lang: 'go',
  code: 'func twoSum() int { return 0 }',
};

describe('SubmissionHistoryPopover', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    submissionListeners.clear();
    api.detail.mockResolvedValue(null);
    authState.current = null;
    openAuthDialog.mockReset();
    access.current.canMark = true;
    access.current.planUnresolved = false;
    access.current.requireAccount.mockReset();
    ml.gate = 'closed';
    ml.fetchMlTool.mockReset();
    ml.fetchMlTool.mockResolvedValue({
      available: true,
      module: 'approach',
      result: { approach: 'hash_map', confidence: 0.86, top: [], signals: [] },
    });
  });

  it('falls back to this device when the server cannot be read', async () => {
    access.current.canMark = false;
    api.list.mockResolvedValue(null);
    render(
      <SubmissionHistoryPopover itemId="two-sum" entries={[localSuiteRun]} onRestore={vi.fn()} />,
    );
    await click(screen.getByRole('button', { name: 'Submissions' }));

    expect(await screen.findByText('Wrong answer')).toBeTruthy();
    expect(
      screen.getByText(/Runs from this page are available only while it stays open/),
    ).toBeTruthy();
    await click(screen.getByRole('button', { name: 'Sign in to explore Pro' }));
    expect(openAuthDialog).toHaveBeenCalledWith({ tab: 'signup', source: 'submissions' });
  });

  it('keeps guest runs on this page without reading account history', async () => {
    authState.current = { userId: 'guest', isAnonymous: true };
    access.current.canMark = false;
    render(
      <SubmissionHistoryPopover itemId="two-sum" entries={[localSuiteRun]} onRestore={vi.fn()} />,
    );
    await click(screen.getByRole('button', { name: 'Submissions' }));

    expect(screen.getByText('Wrong answer')).toBeTruthy();
    expect(api.list).not.toHaveBeenCalled();
    expect(
      screen.getByText(/Runs from this page are available only while it stays open/),
    ).toBeTruthy();
  });

  it('shows the account history when the server answers', async () => {
    api.list.mockResolvedValue([
      {
        id: 'sub-1',
        itemId: 'two-sum',
        language: 'go',
        verdict: 'accepted',
        passed: 3,
        total: 3,
        runtimeMs: 300,
        createdAt: new Date().toISOString(),
      },
    ]);
    render(
      <SubmissionHistoryPopover itemId="two-sum" entries={[localSuiteRun]} onRestore={vi.fn()} />,
    );
    await click(screen.getByRole('button', { name: 'Submissions' }));

    expect(await screen.findByText('Accepted')).toBeTruthy();
    expect(screen.queryByText('Wrong answer')).toBeNull();
    expect(screen.getByText(/Synced to your account/)).toBeTruthy();
  });

  it('keeps a Free learner’s current run visible when account history is empty', async () => {
    authState.current = { userId: 'free-user', isAnonymous: false };
    access.current.canMark = false;
    api.list.mockResolvedValue([]);
    render(
      <SubmissionHistoryPopover itemId="two-sum" entries={[localSuiteRun]} onRestore={vi.fn()} />,
    );
    await click(screen.getByRole('button', { name: 'Submissions' }));

    expect(await screen.findByText('Wrong answer')).toBeTruthy();
    expect(screen.queryByText(/Synced to your account/)).toBeNull();
    expect(screen.getByText(/Pro saves new submissions across sessions and devices/)).toBeTruthy();
    await click(screen.getByRole('button', { name: 'Explore Pro' }));
    expect(access.current.requireAccount).toHaveBeenCalledOnce();
  });

  it('shows saved account submissions alongside a Free learner’s current run', async () => {
    authState.current = { userId: 'free-user', isAnonymous: false };
    access.current.canMark = false;
    api.list.mockResolvedValue([
      {
        id: 'older-saved-run',
        itemId: 'two-sum',
        language: 'go',
        verdict: 'accepted',
        passed: 3,
        total: 3,
        runtimeMs: 300,
        createdAt: new Date().toISOString(),
      },
    ]);
    render(
      <SubmissionHistoryPopover itemId="two-sum" entries={[localSuiteRun]} onRestore={vi.fn()} />,
    );
    await click(screen.getByRole('button', { name: 'Submissions' }));

    expect(await screen.findByText('Accepted')).toBeTruthy();
    expect(screen.getByText('Wrong answer')).toBeTruthy();
    expect(
      screen.getByText(/Saved account submissions are shown with runs from this page/),
    ).toBeTruthy();
  });

  it('shows an unsynced Pro run once and removes its local copy after saving', async () => {
    authState.current = { userId: 'pro-user', isAnonymous: false };
    api.list.mockResolvedValueOnce([]).mockResolvedValueOnce([
      {
        id: 'pending-run',
        itemId: 'two-sum',
        language: 'go',
        verdict: 'wrong-answer',
        passed: 2,
        total: 3,
        runtimeMs: 480,
        createdAt: new Date().toISOString(),
      },
    ]);
    const entry = { ...localSuiteRun, submissionId: 'pending-run' };
    const pending = render(
      <SubmissionHistoryPopover itemId="two-sum" entries={[entry]} onRestore={vi.fn()} />,
    );
    await click(screen.getByRole('button', { name: 'Submissions' }));
    expect(await screen.findByText('Wrong answer')).toBeTruthy();
    pending.unmount();

    render(<SubmissionHistoryPopover itemId="two-sum" entries={[entry]} onRestore={vi.fn()} />);
    await click(screen.getByRole('button', { name: 'Submissions' }));
    expect(await screen.findByText(/Synced to your account/)).toBeTruthy();
    expect(screen.getAllByText('Wrong answer')).toHaveLength(1);
  });

  it('keeps a pending Pro run beside older saved submissions', async () => {
    authState.current = { userId: 'pro-user', isAnonymous: false };
    api.list.mockResolvedValue([
      {
        id: 'older-run',
        itemId: 'two-sum',
        language: 'go',
        verdict: 'accepted',
        passed: 3,
        total: 3,
        runtimeMs: 310,
        createdAt: new Date().toISOString(),
      },
    ]);
    render(
      <SubmissionHistoryPopover
        itemId="two-sum"
        entries={[{ ...localSuiteRun, submissionId: 'pending-run' }]}
        onRestore={vi.fn()}
      />,
    );
    await click(screen.getByRole('button', { name: 'Submissions' }));

    expect(await screen.findByText('Accepted')).toBeTruthy();
    expect(screen.getByText('Wrong answer')).toBeTruthy();
    expect(screen.getByText(/Showing saved account submissions and recent runs/)).toBeTruthy();
  });

  it('replaces a local run with its saved row while submissions is already open', async () => {
    authState.current = { userId: 'pro-user', isAnonymous: false };
    api.list.mockResolvedValueOnce([]).mockResolvedValueOnce([
      {
        id: 'pending-run',
        itemId: 'two-sum',
        language: 'go',
        verdict: 'wrong-answer',
        passed: 2,
        total: 3,
        runtimeMs: 480,
        createdAt: new Date().toISOString(),
      },
    ]);
    render(
      <SubmissionHistoryPopover
        itemId="two-sum"
        entries={[{ ...localSuiteRun, submissionId: 'pending-run' }]}
        onRestore={vi.fn()}
      />,
    );
    await click(screen.getByRole('button', { name: 'Submissions' }));
    expect(await screen.findByText('Wrong answer')).toBeTruthy();

    await act(async () => {
      for (const listener of submissionListeners.get('two-sum') ?? []) listener();
    });
    expect(api.list).toHaveBeenCalledTimes(2);
    expect(await screen.findByText(/Synced to your account/)).toBeTruthy();
    expect(screen.getAllByText('Wrong answer')).toHaveLength(1);
  });

  it('keeps an ungraded local run beside saved account history and excludes it from Passed', async () => {
    authState.current = { userId: 'pro-user', isAnonymous: false };
    api.list.mockResolvedValue([
      {
        id: 'older-run',
        itemId: 'two-sum',
        language: 'go',
        verdict: 'wrong-answer',
        passed: 0,
        total: 3,
        runtimeMs: 310,
        createdAt: new Date().toISOString(),
      },
    ]);
    render(
      <SubmissionHistoryPopover
        itemId="two-sum"
        entries={[
          {
            at: localSuiteRun.at,
            status: 'ran',
            caseLabel: 'Suite',
            ms: 480,
            preview: '3/3 returned',
            suite: { passed: 3, total: 3 },
            lang: 'go',
            code: 'func twoSum() int { return 0 }',
          },
        ]}
        shapeOnlyCases
        onRestore={vi.fn()}
      />,
    );
    await click(screen.getByRole('button', { name: 'Submissions' }));

    expect(await screen.findByText('Ungraded run')).toBeTruthy();
    expect(screen.getByText(/3\/3 returned/)).toBeTruthy();
    expect(screen.getByText(/cannot verify a correct answer/)).toBeTruthy();
    expect(screen.getByText('Ungraded run').closest('li')?.dataset.status).toBe('neutral');
    await click(screen.getByRole('button', { name: 'Passed' }));
    expect(screen.getByText('No passed submissions found.')).toBeTruthy();
  });

  it('relabels an older accepted server row when the current suite has only shape checks', async () => {
    api.list.mockResolvedValue([
      {
        id: 'old-shape-run',
        itemId: 'two-sum',
        language: 'java',
        verdict: 'accepted',
        passed: 3,
        total: 3,
        runtimeMs: 300,
        createdAt: new Date().toISOString(),
      },
    ]);
    render(
      <SubmissionHistoryPopover itemId="two-sum" entries={[]} shapeOnlyCases onRestore={vi.fn()} />,
    );
    await click(screen.getByRole('button', { name: 'Submissions' }));

    expect(await screen.findByText('Ungraded run')).toBeTruthy();
    expect(screen.queryByText('Accepted')).toBeNull();
    expect(screen.getByText('Ungraded run').closest('li')?.dataset.status).toBe('neutral');
  });

  it('replaces server rows and cached source when the account changes while open', async () => {
    authState.current = { userId: 'user-a', isAnonymous: false, identityEpoch: 1 };
    const submission = (verdict: string) => ({
      id: 'shared-id',
      itemId: 'two-sum',
      language: 'go',
      verdict,
      passed: verdict === 'accepted' ? 3 : 1,
      total: 3,
      runtimeMs: 300,
      createdAt: new Date().toISOString(),
    });
    api.list
      .mockResolvedValueOnce([submission('accepted')])
      .mockResolvedValueOnce([submission('wrong-answer')]);
    api.detail
      .mockResolvedValueOnce({ id: 'shared-id', code: 'private code from A' })
      .mockResolvedValueOnce({ id: 'shared-id', code: 'code from B' });
    const view = render(
      <SubmissionHistoryPopover itemId="two-sum" entries={[]} onRestore={vi.fn()} />,
    );
    await click(screen.getByRole('button', { name: 'Submissions' }));
    await click(await screen.findByText('Accepted'));
    expect(await screen.findByText('private code from A')).toBeTruthy();

    authState.current = { userId: 'user-b', isAnonymous: false, identityEpoch: 2 };
    view.rerender(<SubmissionHistoryPopover itemId="two-sum" entries={[]} onRestore={vi.fn()} />);
    expect(screen.queryByText('private code from A')).toBeNull();
    expect(screen.queryByText('Accepted')).toBeNull();
    await click(await screen.findByText('Wrong answer'));
    expect(await screen.findByText('code from B')).toBeTruthy();
    expect(api.list).toHaveBeenCalledTimes(2);
    expect(api.detail).toHaveBeenCalledTimes(2);
  });

  it('restores a local submission straight back into the editor', async () => {
    api.list.mockResolvedValue(null);
    const onRestore = vi.fn();
    render(
      <SubmissionHistoryPopover
        itemId="two-sum"
        entries={[localSuiteRun]}
        activeLanguage="go"
        onRestore={onRestore}
      />,
    );
    await click(screen.getByRole('button', { name: 'Submissions' }));
    await click(await screen.findByText('Wrong answer'));
    await click(await screen.findByRole('button', { name: 'Restore into editor' }));

    expect(onRestore).toHaveBeenCalledWith('func twoSum() int { return 0 }');
  });

  it('requires a second click to restore a submission written in another language', async () => {
    api.list.mockResolvedValue(null);
    const onRestore = vi.fn();
    render(
      <SubmissionHistoryPopover
        itemId="two-sum"
        entries={[localSuiteRun]}
        activeLanguage="python"
        onRestore={onRestore}
      />,
    );
    await click(screen.getByRole('button', { name: 'Submissions' }));
    await click(await screen.findByText('Wrong answer'));

    // Silently overwriting a python draft with go source is a compile-error wall
    // with no undo; the restore has to say so and ask again.
    expect(await screen.findByText(/the editor is set to python/)).toBeTruthy();
    await click(screen.getByRole('button', { name: 'Restore into editor' }));
    expect(onRestore).not.toHaveBeenCalled();
    await click(screen.getByRole('button', { name: 'Restore go anyway' }));
    expect(onRestore).toHaveBeenCalledWith('func twoSum() int { return 0 }');
  });

  it('fetches the source for a server row only when it is opened', async () => {
    api.list.mockResolvedValue([
      {
        id: 'sub-1',
        itemId: 'two-sum',
        language: 'go',
        verdict: 'accepted',
        passed: 3,
        total: 3,
        runtimeMs: 300,
        createdAt: new Date().toISOString(),
      },
    ]);
    api.detail.mockResolvedValue({ id: 'sub-1', code: 'func twoSum() int { return 1 }' });
    render(<SubmissionHistoryPopover itemId="two-sum" entries={[]} onRestore={vi.fn()} />);
    await click(screen.getByRole('button', { name: 'Submissions' }));

    expect(api.detail).not.toHaveBeenCalled();
    await click(await screen.findByText('Accepted'));
    await waitFor(() => expect(api.detail).toHaveBeenCalledWith('sub-1', expect.any(AbortSignal)));
    expect(await screen.findByText('func twoSum() int { return 1 }')).toBeTruthy();
  });

  it('reopening a row joins its code read in flight', async () => {
    api.list.mockResolvedValue([
      {
        id: 'sub-1',
        itemId: 'two-sum',
        language: 'go',
        verdict: 'accepted',
        passed: 3,
        total: 3,
        runtimeMs: 300,
        createdAt: new Date().toISOString(),
      },
    ]);
    let answer: (value: { id: string; code: string }) => void = () => {};
    api.detail.mockImplementation(
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );
    render(<SubmissionHistoryPopover itemId="two-sum" entries={[]} onRestore={vi.fn()} />);
    await click(screen.getByRole('button', { name: 'Submissions' }));
    const row = await screen.findByText('Accepted');
    await click(row);
    await click(row);
    await click(row);
    expect(api.detail).toHaveBeenCalledTimes(1);
    await act(async () => {
      answer({ id: 'sub-1', code: 'func twoSum() int { return 2 }' });
    });
    expect(await screen.findByText('func twoSum() int { return 2 }')).toBeTruthy();

    await click(row);
    await click(row);
    expect(api.detail).toHaveBeenCalledTimes(1);
  });

  it('aborts a code read still in flight when the panel closes', async () => {
    api.list.mockResolvedValue([
      {
        id: 'sub-1',
        itemId: 'two-sum',
        language: 'go',
        verdict: 'accepted',
        passed: 3,
        total: 3,
        runtimeMs: 300,
        createdAt: new Date().toISOString(),
      },
    ]);
    api.detail.mockImplementation(() => new Promise(() => {}));
    const view = render(
      <SubmissionHistoryPopover itemId="two-sum" entries={[]} onRestore={vi.fn()} />,
    );
    await click(screen.getByRole('button', { name: 'Submissions' }));
    await click(await screen.findByText('Accepted'));
    const signal = api.detail.mock.calls[0]?.[1] as AbortSignal;
    expect(signal.aborted).toBe(false);
    view.unmount();
    expect(signal.aborted).toBe(true);
  });

  it('still lists a local attempt whose source aged out of the device budget', async () => {
    api.list.mockResolvedValue(null);
    const { code: _dropped, ...withoutCode } = localSuiteRun;
    render(
      <SubmissionHistoryPopover itemId="two-sum" entries={[withoutCode]} onRestore={vi.fn()} />,
    );
    await click(screen.getByRole('button', { name: 'Submissions' }));
    await click(await screen.findByText('Wrong answer'));

    // Dropping the row entirely lost the attempt; a permanent "Loading code…"
    // was the other way to get this wrong.
    expect(await screen.findByText(/only keeps the source of the most recent/)).toBeTruthy();
    expect(api.detail).not.toHaveBeenCalled();
  });

  it('does not tell a signed-in learner to sign in when the server is unreachable', async () => {
    api.list.mockResolvedValue(null);
    authState.current = { userId: 'user-1', isAnonymous: false };
    render(
      <SubmissionHistoryPopover itemId="two-sum" entries={[localSuiteRun]} onRestore={vi.fn()} />,
    );
    await click(screen.getByRole('button', { name: 'Submissions' }));

    expect(await screen.findByText(/Couldn’t reach your account history/)).toBeTruthy();
    expect(screen.queryByText(/Sign in to keep submissions/)).toBeNull();
  });

  it('labels a server row with no verdict as Submitted rather than as a failure', async () => {
    api.list.mockResolvedValue([
      {
        id: 'sub-3',
        itemId: 'two-sum',
        language: 'go',
        verdict: '',
        passed: 0,
        total: 0,
        runtimeMs: 0,
        createdAt: new Date().toISOString(),
      },
    ]);
    render(<SubmissionHistoryPopover itemId="two-sum" entries={[]} onRestore={vi.fn()} />);
    await click(screen.getByRole('button', { name: 'Submissions' }));

    expect((await screen.findByText('Submitted')).closest('li')?.dataset.status).toBe('neutral');
    expect(document.querySelector('.tal-run__hist-icon--failed')).toBeNull();
  });

  it('says so when a submission’s source cannot be loaded', async () => {
    api.list.mockResolvedValue([
      {
        id: 'sub-1',
        itemId: 'two-sum',
        language: 'go',
        verdict: 'accepted',
        passed: 3,
        total: 3,
        runtimeMs: 300,
        createdAt: new Date().toISOString(),
      },
    ]);
    render(<SubmissionHistoryPopover itemId="two-sum" entries={[]} onRestore={vi.fn()} />);
    await click(screen.getByRole('button', { name: 'Submissions' }));
    await click(await screen.findByText('Accepted'));

    expect(await screen.findByText(/could not be loaded/)).toBeTruthy();
  });

  it('keeps the open row’s failure when an older row’s request fails after it', async () => {
    const row = (id: string, verdict: string) => ({
      id,
      itemId: 'two-sum',
      language: 'go',
      verdict,
      passed: 1,
      total: 3,
      runtimeMs: 300,
      createdAt: new Date().toISOString(),
    });
    api.list.mockResolvedValue([row('sub-a', 'accepted'), row('sub-b', 'wrong-answer')]);
    let failSlow: (value: null) => void = () => {};
    api.detail
      .mockImplementationOnce(
        () =>
          new Promise<null>((resolve) => {
            failSlow = resolve;
          }),
      )
      .mockResolvedValueOnce(null);
    render(<SubmissionHistoryPopover itemId="two-sum" entries={[]} onRestore={vi.fn()} />);
    await click(screen.getByRole('button', { name: 'Submissions' }));
    await click(await screen.findByText('Accepted'));
    await click(screen.getByText('Wrong answer'));
    expect(await screen.findByText(/could not be loaded/)).toBeTruthy();

    await act(async () => {
      failSlow(null);
    });
    expect(screen.getByText(/could not be loaded/)).toBeTruthy();
    expect(screen.queryByText('Loading code…')).toBeNull();
  });

  it('filters submissions by passed and failed status', async () => {
    api.list.mockResolvedValue([
      {
        id: 'sub-pass',
        itemId: 'two-sum',
        language: 'go',
        verdict: 'accepted',
        passed: 3,
        total: 3,
        runtimeMs: 120,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'sub-fail',
        itemId: 'two-sum',
        language: 'go',
        verdict: 'wrong-answer',
        passed: 1,
        total: 3,
        runtimeMs: 95,
        createdAt: new Date(Date.now() - 10000).toISOString(),
      },
    ]);
    render(<SubmissionHistoryPopover itemId="two-sum" entries={[]} onRestore={vi.fn()} />);
    await click(screen.getByRole('button', { name: 'Submissions' }));

    expect(await screen.findByText('Accepted')).toBeTruthy();
    expect(screen.getByText('Wrong answer')).toBeTruthy();

    // Filter to Passed
    await click(screen.getByRole('button', { name: 'Passed' }));
    expect(screen.queryByText('Wrong answer')).toBeNull();
    expect(screen.getByText('Accepted')).toBeTruthy();

    // Filter to Failed
    await click(screen.getByRole('button', { name: 'Failed' }));
    expect(screen.queryByText('Accepted')).toBeNull();
    expect(screen.getByText('Wrong answer')).toBeTruthy();

    // Reset to All
    await click(screen.getByRole('button', { name: 'All' }));
    expect(screen.getByText('Accepted')).toBeTruthy();
    expect(screen.getByText('Wrong answer')).toBeTruthy();
  });

  it('sorts attempts by runtime and filters language and ungraded runs without reading source', async () => {
    api.list.mockResolvedValue(null);
    const ungraded: RunHistoryEntry = {
      ...localSuiteRun,
      lang: 'python',
      status: 'ran',
      verdict: 'accepted',
      ms: 100,
      at: localSuiteRun.at - 1000,
    };
    render(
      <SubmissionHistoryPopover
        itemId="two-sum"
        entries={[localSuiteRun, ungraded]}
        shapeOnlyCases
        onRestore={vi.fn()}
      />,
    );
    await click(screen.getByRole('button', { name: 'Submissions' }));
    const sort = await screen.findByLabelText('Sort submissions');
    fireEvent.change(sort, { target: { value: 'fastest' } });
    expect(screen.getAllByRole('listitem')[0]?.textContent).toContain('Ungraded run');
    fireEvent.change(screen.getByLabelText('Submission language'), { target: { value: 'go' } });
    expect(screen.queryByText('Ungraded run')).toBeNull();
    await click(screen.getByRole('button', { name: 'Ungraded' }));
    expect(screen.getByText('No matching submissions found.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Submission language'), { target: { value: '' } });
    expect(screen.getByText('Ungraded run')).toBeTruthy();
    expect(api.detail).not.toHaveBeenCalled();
  });

  it('keeps an unknown verdict out of the Failed filter', async () => {
    api.list.mockResolvedValue([
      {
        id: 'sub-blank',
        itemId: 'two-sum',
        language: 'go',
        verdict: '',
        passed: 0,
        total: 0,
        runtimeMs: 0,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'sub-fail',
        itemId: 'two-sum',
        language: 'go',
        verdict: 'wrong-answer',
        passed: 1,
        total: 3,
        runtimeMs: 90,
        createdAt: new Date(Date.now() - 1000).toISOString(),
      },
    ]);
    render(<SubmissionHistoryPopover itemId="two-sum" entries={[]} onRestore={vi.fn()} />);
    await click(screen.getByRole('button', { name: 'Submissions' }));
    expect(await screen.findByText('Submitted')).toBeTruthy();

    await click(screen.getByRole('button', { name: 'Failed' }));
    expect(screen.queryByText('Submitted')).toBeNull();
    expect(screen.getByText('Wrong answer')).toBeTruthy();
  });

  it('copies code to clipboard and indicates feedback', async () => {
    api.list.mockResolvedValue(null);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
      writable: true,
    });

    const view = render(
      <SubmissionHistoryPopover itemId="two-sum" entries={[localSuiteRun]} onRestore={vi.fn()} />,
    );
    await click(screen.getByRole('button', { name: 'Submissions' }));
    await click(await screen.findByText('Wrong answer'));

    const copyBtn = await screen.findByRole('button', { name: /copy code/i });
    await click(copyBtn);

    expect(writeText).toHaveBeenCalledWith('func twoSum() int { return 0 }');
    expect(await screen.findByText('Copied!')).toBeTruthy();
    view.unmount();
  });
  describe('approach chips', () => {
    const acceptedRun: RunHistoryEntry = {
      at: Date.now(),
      status: 'passed',
      caseLabel: 'Suite',
      ms: 210,
      preview: '3/3 passed',
      suite: { passed: 3, total: 3 },
      verdict: 'accepted',
      lang: 'go',
      code: 'func twoSum() []int { seen := map[int]int{}; return nil }\n',
    };

    it('asks nothing on list mount and reads an accepted row once it is opened', async () => {
      ml.gate = 'open';
      api.list.mockResolvedValue(null);
      render(
        <SubmissionHistoryPopover
          itemId="two-sum"
          entries={[acceptedRun, localSuiteRun]}
          onRestore={vi.fn()}
        />,
      );
      await click(screen.getByRole('button', { name: 'Submissions' }));
      await screen.findByText('Accepted');
      expect(ml.fetchMlTool).not.toHaveBeenCalled();

      await click(screen.getByText('Accepted'));
      expect(await screen.findByTestId('submission-approach')).toBeTruthy();
      expect(screen.getByTestId('submission-approach').textContent).toContain('Hash map');
      expect(ml.fetchMlTool).toHaveBeenCalledTimes(1);
      expect(ml.fetchMlTool).toHaveBeenCalledWith(
        'approach',
        {
          code: 'func twoSum() []int { seen := map[int]int{}; return nil }',
          lang: 'go',
        },
        expect.anything(),
      );

      // A failed attempt never gets a chip, even when opened.
      await click(screen.getByText('Wrong answer'));
      expect(ml.fetchMlTool).toHaveBeenCalledTimes(1);
    });

    it('reads an accepted row when it scrolls into view, and only that row', async () => {
      ml.gate = 'open';
      api.list.mockResolvedValue(null);
      const observers: Array<{
        callback: IntersectionObserverCallback;
        targets: Element[];
      }> = [];
      class FakeObserver {
        targets: Element[] = [];
        constructor(callback: IntersectionObserverCallback) {
          observers.push({ callback, targets: this.targets });
        }
        observe(target: Element) {
          this.targets.push(target);
        }
        disconnect() {}
        unobserve() {}
        takeRecords() {
          return [];
        }
      }
      vi.stubGlobal('IntersectionObserver', FakeObserver);
      try {
        render(
          <SubmissionHistoryPopover
            itemId="two-sum"
            entries={[acceptedRun, localSuiteRun]}
            onRestore={vi.fn()}
          />,
        );
        await click(screen.getByRole('button', { name: 'Submissions' }));
        await screen.findByText('Accepted');
        const live = observers.find((observer) =>
          observer.targets.some(
            (target) => target instanceof HTMLElement && target.dataset.visibleKey,
          ),
        );
        expect(live?.targets).toHaveLength(1);
        expect(ml.fetchMlTool).not.toHaveBeenCalled();

        await act(async () => {
          live?.callback(
            [{ target: live.targets[0], isIntersecting: true } as IntersectionObserverEntry],
            {} as IntersectionObserver,
          );
        });
        expect(await screen.findByTestId('submission-approach')).toBeTruthy();
        expect(ml.fetchMlTool).toHaveBeenCalledTimes(1);
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it('shows no chip and asks nothing for a guest or when the tools route refuses', async () => {
      api.list.mockResolvedValue(null);
      const view = render(
        <SubmissionHistoryPopover itemId="two-sum" entries={[acceptedRun]} onRestore={vi.fn()} />,
      );
      await click(screen.getByRole('button', { name: 'Submissions' }));
      await click(await screen.findByText('Accepted'));
      expect(ml.fetchMlTool).not.toHaveBeenCalled();
      view.unmount();

      ml.gate = 'open';
      ml.fetchMlTool.mockResolvedValue({
        available: false,
        reason: 'pad ML service not configured',
      });
      render(
        <SubmissionHistoryPopover itemId="two-sum" entries={[acceptedRun]} onRestore={vi.fn()} />,
      );
      await click(screen.getByRole('button', { name: 'Submissions' }));
      await click(await screen.findByText('Accepted'));
      await waitFor(() => expect(ml.fetchMlTool).toHaveBeenCalledTimes(1));
      expect(screen.queryByTestId('submission-approach')).toBeNull();
    });
  });
});
