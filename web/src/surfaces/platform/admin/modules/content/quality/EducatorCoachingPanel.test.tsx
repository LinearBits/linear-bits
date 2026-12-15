/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createCoachingNote,
  createEducatorAssignment,
  pullEducatorLearner,
  pullEducatorLearners,
} from '@linearbits/shared/api/coachingApi';
import type { EducatorLearnerDetail } from '@linearbits/shared/api/learningContracts';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { EducatorCoachingPanel } from './EducatorCoachingPanel';

vi.mock('@linearbits/shared/api/coachingApi', () => ({
  createCoachingNote: vi.fn(),
  createEducatorAssignment: vi.fn(),
  deleteCoachingNote: vi.fn(),
  pullEducatorLearner: vi.fn(),
  pullEducatorLearners: vi.fn(),
  updateEducatorAssignment: vi.fn(),
}));

const learners = [
  { id: 'dana', displayName: 'Dana', sharingScopes: ['progress'] },
  { id: 'ravi', displayName: 'Ravi', sharingScopes: ['progress', 'notes'] },
] as Awaited<ReturnType<typeof pullEducatorLearners>>;

function detailFor(id: string, scopes: string[]): EducatorLearnerDetail {
  return {
    learner: { id, displayName: id, sharingScopes: scopes },
    sharing: { educatorId: 'educator', scopes },
    assignments: [],
    coachingNotes: [],
    snapshot: null,
  } as unknown as EducatorLearnerDetail;
}

function renderPanel() {
  return render(
    <ToastProvider>
      <EducatorCoachingPanel />
    </ToastProvider>,
  );
}

describe('EducatorCoachingPanel', () => {
  beforeEach(() => {
    vi.mocked(pullEducatorLearners).mockResolvedValue(learners);
    vi.mocked(pullEducatorLearner).mockImplementation(async (id: string) =>
      detailFor(id, id === 'ravi' ? ['progress', 'notes'] : ['progress']),
    );
    vi.mocked(createCoachingNote).mockResolvedValue({
      ok: false,
      status: 403,
      error: 'coaching consent required',
    });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('locks the note composer unless the learner shared the notes scope', async () => {
    renderPanel();

    // Sharing 'progress' unlocks the evidence panels but the note routes check
    // for 'notes' specifically and 403 without it.
    expect(
      await screen.findByText('This learner has not shared coaching-note access.'),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save note' })).toBeNull();

    fireEvent.change(screen.getByLabelText('Selected learner'), { target: { value: 'ravi' } });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save note' })).toBeTruthy());
    expect(createCoachingNote).not.toHaveBeenCalled();
  });

  it('toasts the note outcome and labels the composer', async () => {
    vi.mocked(createCoachingNote).mockResolvedValueOnce({
      ok: true,
      status: 201,
      data: { id: 'note-1', body: 'Keep going', updatedAt: '2026-10-06T00:00:00Z' },
    } as never);
    renderPanel();
    fireEvent.change(await screen.findByLabelText('Selected learner'), {
      target: { value: 'ravi' },
    });
    const note = await screen.findByLabelText('Coaching note');
    fireEvent.change(note, { target: { value: 'Keep going' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }));
    await waitFor(() =>
      expect(within(screen.getByRole('status')).getByText('Note saved')).toBeTruthy(),
    );

    fireEvent.change(screen.getByLabelText('Coaching note'), { target: { value: 'Again' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }));
    await waitFor(() =>
      expect(
        within(screen.getByRole('status')).getByText('coaching consent required'),
      ).toBeTruthy(),
    );
  });

  it('drops a drafted note when the educator switches learner', async () => {
    vi.mocked(pullEducatorLearner).mockImplementation(async (id: string) =>
      detailFor(id, ['progress', 'notes']),
    );
    renderPanel();
    const note = (await screen.findByLabelText('Coaching note')) as HTMLTextAreaElement;
    fireEvent.change(note, { target: { value: 'About Dana' } });

    fireEvent.change(screen.getByLabelText('Selected learner'), { target: { value: 'ravi' } });
    await screen.findByText('Learner shared: progress, notes');
    expect((screen.getByLabelText('Coaching note') as HTMLTextAreaElement).value).toBe('');
    expect((screen.getByRole('button', { name: 'Save note' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it('labels the assignment inputs', async () => {
    vi.mocked(pullEducatorLearner).mockResolvedValueOnce(detailFor('dana', ['assignments']));
    renderPanel();
    expect(await screen.findByLabelText('Assignment title')).toBeTruthy();
    expect(screen.getByLabelText('Catalog item IDs')).toBeTruthy();
  });

  it('never renders the private-evidence branch it can no longer reach', async () => {
    renderPanel();

    await screen.findByText(/Learner shared: progress/);
    expect(screen.queryByText('Evidence remains private')).toBeNull();
  });

  it('keeps the selected learner in the picker when the search excludes them', async () => {
    renderPanel();
    const picker = (await screen.findByLabelText('Selected learner')) as HTMLSelectElement;
    expect(picker.value).toBe('dana');

    fireEvent.change(screen.getByPlaceholderText(/Search learners/), { target: { value: 'zz' } });

    // A blank picker over a workspace that still writes to Dana is how an
    // assignment lands on a learner the operator can no longer see named.
    expect(picker.value).toBe('dana');
    expect(screen.getByRole('option', { name: /Dana/ })).toBeTruthy();
  });

  it('shows assignment controls only when the learner grants that scope', async () => {
    renderPanel();
    expect(await screen.findByText('This learner has not shared assignment access.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Assign' })).toBeNull();

    vi.mocked(pullEducatorLearner).mockResolvedValueOnce(detailFor('dana', ['assignments']));
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(await screen.findByRole('button', { name: 'Assign' })).toBeTruthy();
  });

  it('clears learner detail when a refreshed share list is unavailable', async () => {
    renderPanel();
    await screen.findByText('Learner shared: progress');

    vi.mocked(pullEducatorLearners).mockResolvedValueOnce(null);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));

    expect(await screen.findByText(/Learners are unavailable/)).toBeTruthy();
    expect(screen.queryByText(/Learner shared:/)).toBeNull();
  });

  it('offers educators only the assignment statuses accepted by the API', async () => {
    vi.mocked(pullEducatorLearners).mockResolvedValueOnce([
      { id: 'dana', displayName: 'Dana', sharingScopes: ['assignments'] },
    ]);
    const detail = detailFor('dana', ['assignments']);
    detail.snapshot = {
      contractVersion: 1,
      learnerId: 'dana',
      learnerName: 'Dana',
      generatedAt: '2026-10-06T00:00:00Z',
      sharing: { educatorId: 'educator', scopes: ['assignments'] },
      completedItemIds: ['private-item'],
      reviewBacklog: 4,
      skills: [],
      evidenceTimeline: [],
    };
    detail.assignments = [
      {
        id: 'assignment-1',
        learnerId: 'dana',
        title: 'Practice',
        itemIds: ['item-1'],
        status: 'assigned',
      } as EducatorLearnerDetail['assignments'][number],
      {
        id: 'assignment-2',
        learnerId: 'dana',
        title: 'Finished',
        itemIds: ['item-2'],
        status: 'completed',
      } as EducatorLearnerDetail['assignments'][number],
    ];
    vi.mocked(pullEducatorLearner).mockResolvedValueOnce(detail);
    renderPanel();

    const status = (await screen.findByLabelText('Status for Practice')) as HTMLSelectElement;
    expect([...status.options].map((option) => option.value)).toEqual(['assigned', 'in_progress']);
    expect(screen.queryByLabelText('Status for Finished')).toBeNull();
    expect(screen.getByText('Completed')).toBeTruthy();
    expect(screen.getByText('No shared evidence is available for this educator.')).toBeTruthy();
    expect(screen.queryByText('Completed activities')).toBeNull();
  });

  it('shows only the metrics covered by the learner’s evidence scopes', async () => {
    const detail = detailFor('dana', ['reviews']);
    detail.snapshot = {
      contractVersion: 1,
      learnerId: 'dana',
      learnerName: 'Dana',
      generatedAt: '2026-10-06T00:00:00Z',
      sharing: { educatorId: 'educator', scopes: ['reviews'] },
      completedItemIds: [],
      reviewBacklog: 4,
      skills: [],
      evidenceTimeline: [],
    };
    vi.mocked(pullEducatorLearner).mockResolvedValueOnce(detail);
    renderPanel();

    expect(await screen.findByText('Reviews due')).toBeTruthy();
    expect(screen.queryByText('Completed activities')).toBeNull();
    expect(screen.queryByText('Weak skills')).toBeNull();
  });
  it('drops a drafted assignment when the educator switches learner', async () => {
    vi.mocked(pullEducatorLearners).mockResolvedValue([
      { id: 'dana', displayName: 'Dana', sharingScopes: ['assignments'] },
      { id: 'ravi', displayName: 'Ravi', sharingScopes: ['assignments'] },
    ] as Awaited<ReturnType<typeof pullEducatorLearners>>);
    vi.mocked(pullEducatorLearner).mockImplementation(async (id: string) =>
      detailFor(id, ['assignments']),
    );
    renderPanel();

    const title = (await screen.findByLabelText('Assignment title')) as HTMLInputElement;
    fireEvent.change(title, { target: { value: 'For Dana only' } });
    fireEvent.change(screen.getByLabelText('Catalog item IDs'), { target: { value: 'two-sum' } });
    fireEvent.change(screen.getByLabelText('Selected learner'), { target: { value: 'ravi' } });

    await waitFor(() => expect(pullEducatorLearner).toHaveBeenCalledWith('ravi'));
    const next = (await screen.findByLabelText('Assignment title')) as HTMLInputElement;
    expect(next.value).toBe('');
    expect((screen.getByLabelText('Catalog item IDs') as HTMLInputElement).value).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Assign' }));
    expect(createEducatorAssignment).not.toHaveBeenCalled();
  });

  it('keeps the learner detail mounted while a saved note refreshes it', async () => {
    vi.mocked(createCoachingNote).mockResolvedValue({
      ok: true,
      status: 200,
      data: {} as never,
    });
    renderPanel();
    fireEvent.change(await screen.findByLabelText('Selected learner'), {
      target: { value: 'ravi' },
    });
    const note = await screen.findByLabelText('Coaching note');
    let release: () => void = () => undefined;
    vi.mocked(pullEducatorLearner).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = () => resolve(detailFor('ravi', ['progress', 'notes']));
        }),
    );
    fireEvent.change(note, { target: { value: 'Great progress' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }));

    await waitFor(() => expect(createCoachingNote).toHaveBeenCalled());
    await waitFor(() => expect(pullEducatorLearner).toHaveBeenCalledTimes(3));
    expect(screen.getByLabelText('Coaching note')).toBeTruthy();
    expect(screen.queryByText('Loading learner detail…')).toBeNull();
    release();
  });
});
