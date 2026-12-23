/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { type AdminFeedbackRecord } from '@linearbits/shared/feedback/types';
import { fetchFeedbackDuplicates, fetchFeedbackTriage } from './mlLabApi';
import {
  FeedbackMlSignals,
  FeedbackPossibleDuplicate,
  FeedbackTriageChip,
} from './FeedbackMlSignals';

const auth = vi.hoisted(() => ({ role: 'owner' }));

vi.mock('@admin/shell/adminAuth', () => ({
  useAuth: () => ({
    profile: { id: 'admin-1', email: 'admin@linearbits.com', admin_role: auth.role },
  }),
}));

vi.mock('./mlLabApi', async () => ({
  ...(await vi.importActual<typeof import('./mlLabApi')>('./mlLabApi')),
  fetchFeedbackTriage: vi.fn(),
  fetchFeedbackDuplicates: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  auth.role = 'owner';
});

const billing = {
  category: 'billing',
  confidence: 0,
  priority: 'p1',
  keywords: ['charged', 'twice'],
  top: [],
  sentiment: { label: 'negative', score: -0.62 },
};

function report(overrides: Partial<AdminFeedbackRecord> = {}): AdminFeedbackRecord {
  return {
    id: 'fb-2',
    reference: 'FB-NEW',
    kind: 'bug',
    subject: 'Double charge',
    message: 'I was charged twice',
    status: 'new',
    priority: 'normal',
    app: 'pad',
    allowContact: false,
    createdAt: '2026-11-01T09:00:00Z',
    updatedAt: '2026-11-01T09:00:00Z',
    tags: [],
    duplicateCount: 0,
    ...overrides,
  } as AdminFeedbackRecord;
}

describe('FeedbackMlSignals', () => {
  it('shows the suggested category, priority and sentiment as chips', async () => {
    vi.mocked(fetchFeedbackTriage).mockResolvedValue(new Map([['fb-2', billing]]));
    render(<FeedbackMlSignals record={{ id: 'fb-2', updatedAt: 't1' }} />);

    const category = await screen.findByText('billing');
    expect(category.getAttribute('title')).toBe('Keywords: charged, twice');
    expect(screen.getByText('p1')).toBeTruthy();
    expect(screen.getByText('negative').getAttribute('title')).toContain('-0.62');
    expect(fetchFeedbackTriage).toHaveBeenCalledWith(
      [{ id: 'fb-2', updatedAt: 't1' }],
      expect.anything(),
    );
    expect(screen.getByRole('group', { name: 'Feedback triage suggestion' })).toBeTruthy();
  });

  it('renders nothing when the models are unavailable', async () => {
    vi.mocked(fetchFeedbackTriage).mockResolvedValue(new Map());
    const { container } = render(<FeedbackMlSignals record={{ id: 'fb-2' }} />);
    await waitFor(() => expect(fetchFeedbackTriage).toHaveBeenCalled());
    expect(container.textContent).toBe('');
  });
});

describe('FeedbackTriageChip', () => {
  it('labels the suggestion in text, not color alone', () => {
    render(<FeedbackTriageChip signals={billing} />);
    const chip = screen.getByText(/P1 · billing/);
    expect(chip.textContent).toBe('Suggested: P1 · billing');
    expect(chip.getAttribute('title')).toContain('Suggested by feedback rules.');
    expect(chip.getAttribute('title')).toContain('stay authoritative');
  });

  it('renders nothing without a category or priority', () => {
    const { container } = render(
      <FeedbackTriageChip signals={{ ...billing, category: '', priority: '' }} />,
    );
    expect(container.textContent).toBe('');
  });
});

describe('FeedbackPossibleDuplicate', () => {
  const original = {
    id: 'fb-1',
    reference: 'FB-ORIG',
    subject: 'Charged twice this month',
    status: 'triaged',
    createdAt: '2026-10-30T09:00:00Z',
    similarity: 0.82,
  };

  it('offers the existing merge, without emailing the reporter', async () => {
    vi.mocked(fetchFeedbackDuplicates).mockResolvedValue([original]);
    const onMerge = vi.fn().mockResolvedValue('');
    const onOpen = vi.fn();
    render(
      <FeedbackPossibleDuplicate record={report()} canMerge onMerge={onMerge} onOpen={onOpen} />,
    );

    const group = await screen.findByRole('group', { name: 'Possible duplicate' });
    expect(group.textContent).toContain('Possible duplicate of FB-ORIG (82%)');
    fireEvent.click(screen.getByRole('button', { name: 'Open FB-ORIG' }));
    expect(onOpen).toHaveBeenCalledWith('fb-1');
    fireEvent.click(screen.getByRole('button', { name: 'Merge into FB-ORIG' }));
    await waitFor(() => expect(onMerge).toHaveBeenCalledWith('FB-ORIG', false));
  });

  it('shows a merge error inline and can be dismissed', async () => {
    vi.mocked(fetchFeedbackDuplicates).mockResolvedValue([original]);
    const onMerge = vi.fn().mockResolvedValue('merge target not found');
    render(<FeedbackPossibleDuplicate record={report()} canMerge onMerge={onMerge} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Merge into FB-ORIG' }));
    expect((await screen.findByRole('alert')).textContent).toBe('merge target not found');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss the duplicate suggestion' }));
    expect(screen.queryByRole('group', { name: 'Possible duplicate' })).toBeNull();
  });

  it('hides the merge for a read-only operator', async () => {
    vi.mocked(fetchFeedbackDuplicates).mockResolvedValue([original]);
    render(<FeedbackPossibleDuplicate record={report()} canMerge={false} onMerge={vi.fn()} />);
    await screen.findByRole('group', { name: 'Possible duplicate' });
    expect(screen.queryByRole('button', { name: /Merge into/ })).toBeNull();
  });

  it('never asks about a merged or closed report, and stays silent when unavailable', async () => {
    const { container, rerender } = render(
      <FeedbackPossibleDuplicate record={report({ duplicateOf: 'fb-1' })} canMerge />,
    );
    rerender(<FeedbackPossibleDuplicate record={report({ status: 'resolved' })} canMerge />);
    expect(fetchFeedbackDuplicates).not.toHaveBeenCalled();

    vi.mocked(fetchFeedbackDuplicates).mockResolvedValue(null);
    rerender(<FeedbackPossibleDuplicate record={report()} canMerge />);
    await waitFor(() => expect(fetchFeedbackDuplicates).toHaveBeenCalledTimes(1));
    expect(container.textContent).toBe('');
  });
});
