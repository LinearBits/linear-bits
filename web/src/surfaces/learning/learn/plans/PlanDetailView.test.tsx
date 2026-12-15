// @vitest-environment happy-dom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlanDetailView } from './PlanDetailView';
import {
  clearGalleryPagerSession,
  readGalleryPagerSession,
} from '@/store/study/galleryPagerSession';
import { recordPracticePagerScope } from './practicePagerScope';

const openProblem = vi.hoisted(() => vi.fn());
vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ openProblem }),
}));

const planCompleted = vi.hoisted(() => ({ ids: new Set<string>() }));
const serverLocked = vi.hoisted(() => new Set<string>());
vi.mock('./PlanContext', () => ({
  usePlan: () => ({
    activePlan: {
      id: 'plan-1',
      title: 'Weekend drill',
      sourceTemplateId: null,
      items: ['two-sum', 'three-sum', 'four-sum'].map((itemId, position) => ({
        itemId,
        position,
        completed: false,
        locked: serverLocked.has(itemId),
      })),
    },
    itemIds: ['two-sum', 'three-sum', 'four-sum'],
    completed: planCompleted.ids,
    saving: false,
  }),
}));

const detailLock = vi.hoisted(() => ({ locked: false }));
const viewer = vi.hoisted(() => ({
  auth: null as null | { loading: boolean; userId: string | null; isAnonymous: boolean },
}));
vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => viewer.auth,
}));
vi.mock('@/shell/auth/LocalSaveNotice', () => ({
  LocalSaveNotice: ({ feature }: { feature?: string }) => (
    <div role="note" data-feature={feature} />
  ),
}));
vi.mock('@/shell/SaveToAccountHint', () => ({
  SaveToAccountHint: ({ what }: { what?: string }) => <span data-save-hint={what} />,
}));
vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({
  useCatalogItemVerdict: () => () =>
    detailLock.locked ? { locked: true, reason: 'plan' as const } : { locked: false },
}));

vi.mock('./cards/PlanCompanyTags', () => ({
  PlanCompanyTags: () => <span className="company-interview-tags">Meta</span>,
}));

vi.mock('@/surfaces/learning/learn/orbit/OrbitButton', () => ({
  OrbitButton: () => null,
}));

vi.mock('@/shell/chrome/AddToBoardButton', () => ({
  AddToBoardButton: () => null,
}));

vi.mock('./PlanDetailStudyTools', () => ({
  PlanDetailStudyTools: () => <div data-testid="plan-detail-study-tools" />,
}));

vi.mock('./PlanPrintActions', () => ({
  PlanPrintActions: () => <div role="group" aria-label="Printable study packs" />,
}));

vi.mock('./PlanProblemsTable', () => ({
  PlanProblemsTable: () => <div data-testid="plan-problems-table" />,
}));

afterEach(() => {
  cleanup();
});

describe('PlanDetailView layout', () => {
  afterEach(() => {
    detailLock.locked = false;
    viewer.auth = null;
    serverLocked.clear();
  });

  it('tells a guest the plan is saved on this device only, once auth has settled', () => {
    viewer.auth = { loading: true, userId: null, isAnonymous: true };
    const { rerender } = render(
      <PlanDetailView onBack={() => {}} onDelete={() => {}} onStart={() => {}} />,
    );
    expect(screen.queryByRole('note')).toBeNull();

    viewer.auth = { loading: false, userId: 'guest-1', isAnonymous: true };
    rerender(<PlanDetailView onBack={() => {}} onDelete={() => {}} onStart={() => {}} />);
    const note = screen.getByRole('note');
    expect(note.getAttribute('data-feature')).toBe('your plan');
    expect(note.parentElement?.classList.contains('plan-detail__body')).toBe(true);

    // A signed-in account gets the one-line hint, which stays silent when the
    // plan already saves to the account.
    viewer.auth = { loading: false, userId: 'user-1', isAnonymous: false };
    const { container } = render(
      <PlanDetailView onBack={() => {}} onDelete={() => {}} onStart={() => {}} />,
    );
    expect(container.querySelector('[data-save-hint="this plan"]')).toBeTruthy();
    expect(container.querySelector('[data-feature]')).toBeNull();
  });

  it('places printable packs at the end of the company row', () => {
    const { container } = render(
      <PlanDetailView onBack={() => {}} onDelete={() => {}} onStart={() => {}} />,
    );

    const header = container.querySelector('header');
    const packs = screen.getByRole('group', { name: 'Printable study packs' });
    const tags = container.querySelector('.company-interview-tags');
    expect(tags).toBeTruthy();
    expect(header?.contains(packs)).toBe(false);
    expect(tags?.parentElement?.contains(packs)).toBe(true);
    expect(
      tags !== null &&
        (tags.compareDocumentPosition(packs) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
    ).toBe(true);
  });

  it('shows compact study tools before the problems table', () => {
    render(<PlanDetailView onBack={() => {}} onDelete={() => {}} onStart={() => {}} />);

    const studyTools = screen.getByTestId('plan-detail-study-tools');
    const problemsTable = screen.getByTestId('plan-problems-table');
    expect(
      studyTools.compareDocumentPosition(problemsTable) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('shuffles the set into an isolated practice pass and opens its first problem', () => {
    clearGalleryPagerSession();
    render(<PlanDetailView onBack={() => {}} onDelete={() => {}} onStart={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /Shuffle/ }));
    const session = readGalleryPagerSession();
    expect(session).toMatchObject({ source: 'practice', planId: 'plan-1', shuffled: true });
    expect([...(session?.itemIds ?? [])].sort()).toEqual(['four-sum', 'three-sum', 'two-sum']);
    expect(openProblem).toHaveBeenCalledWith(session?.itemIds[0]);
    clearGalleryPagerSession();
  });

  it('keeps Skip done on through a reshuffle and opens a problem still to do', () => {
    planCompleted.ids = new Set(['two-sum', 'three-sum']);
    recordPracticePagerScope({
      planId: 'plan-1',
      title: 'Weekend drill',
      itemIds: ['two-sum', 'three-sum', 'four-sum'],
      todoOnly: true,
    });
    render(<PlanDetailView onBack={() => {}} onDelete={() => {}} onStart={() => {}} />);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      fireEvent.click(screen.getByRole('button', { name: /Shuffle/ }));
      expect(readGalleryPagerSession()).toMatchObject({ shuffled: true, todoOnly: true });
      expect(openProblem).toHaveBeenLastCalledWith('four-sum');
    }
    planCompleted.ids = new Set();
    clearGalleryPagerSession();
  });

  it('counts progress over the steps the server has not locked', () => {
    serverLocked.add('four-sum');
    render(<PlanDetailView onBack={() => {}} onDelete={() => {}} onStart={() => {}} />);
    expect(screen.getByText('0/2 available · 0%')).toBeTruthy();
  });

  it('says every problem is locked when none can be opened', () => {
    detailLock.locked = true;
    render(<PlanDetailView onBack={() => {}} onDelete={() => {}} onStart={() => {}} />);
    expect(screen.getByText('Every problem is locked')).toBeTruthy();
    expect(screen.queryByText(/0\/0/)).toBeNull();
  });
});
