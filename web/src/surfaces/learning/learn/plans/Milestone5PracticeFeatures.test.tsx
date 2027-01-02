// @vitest-environment happy-dom

import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import {
  clearProblemConfidence,
  setProblemConfidence,
} from '@/store/persistence/problemConfidence';
import { MockInterviewQuickLauncher } from './MockInterviewQuickLauncher';
import { PlanConfidenceSummaryBar } from './PlanConfidenceSummaryBar';
import { CompanyLoopBriefToolbar } from './companyLoops/CompanyLoopBriefToolbar';
import type { Catalog } from '@/content/catalog';
import type { Item } from '@/content/types';

const openProblem = vi.fn();

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ openProblem }),
  useOptionalWorkspaceNavigation: () => ({ openProblem }),
}));

const MOCK_ITEMS: Item[] = [
  {
    id: 'two-sum',
    title: 'Two Sum',
    kind: 'problem',
    difficulty: 'Easy',
    pluginId: 'two-sum',
  } as Item,
  {
    id: 'lru-cache',
    title: 'LRU Cache',
    kind: 'problem',
    difficulty: 'Medium',
    pluginId: 'lru-cache',
  } as Item,
  {
    id: 'word-ladder',
    title: 'Word Ladder',
    kind: 'problem',
    difficulty: 'Hard',
    pluginId: 'word-ladder',
  } as Item,
];

const MOCK_CATALOG = {
  items: MOCK_ITEMS,
  getItem: (id: string) => MOCK_ITEMS.find((item) => item.id === id),
} as unknown as Catalog;

vi.mock('@/content/catalogStore', () => ({
  useLiveCatalog: () => MOCK_CATALOG,
  getLiveCatalog: () => MOCK_CATALOG,
}));

describe('Milestone 5 Practice Hub & Company Loop features', () => {
  beforeEach(() => {
    localStorage.clear();
    openProblem.mockClear();
    clearProblemConfidence('lru-cache');
  });

  it('launches a 45-min blind SWE mock immediately on click', () => {
    const runtime = createTestRuntime();
    render(
      <RuntimeProvider runtime={runtime}>
        <MockInterviewQuickLauncher
          catalog={MOCK_CATALOG}
          progressStats={{}}
          verdictFor={() => ({ locked: false, read: true, practice: true })}
        />
      </RuntimeProvider>,
    );

    fireEvent.click(screen.getByTestId('launch-mock-swe-45'));
    expect(openProblem).toHaveBeenCalledWith('lru-cache');
  });

  it('shows difficulty mix and drills the highest-priority flagged problem in a plan', () => {
    setProblemConfidence('lru-cache', 'tricky-edge', 'Doubly linked list sentinel pointers');
    const onOpen = vi.fn();

    render(
      <PlanConfidenceSummaryBar
        itemIds={['two-sum', 'lru-cache', 'word-ladder']}
        unreachableIds={new Set()}
        onOpenProblem={onOpen}
      />,
    );

    expect(screen.getByTestId('plan-confidence-summary').textContent).toContain('1 Easy');
    expect(screen.getByTestId('plan-confidence-summary').textContent).toContain('1 Med');
    fireEvent.click(screen.getByTestId('plan-drill-flagged-btn'));
    expect(onOpen).toHaveBeenCalledWith('lru-cache');
  });

  it('prioritizes highest-cut unfinished round and exports loop brief markdown', () => {
    render(
      <CompanyLoopBriefToolbar
        companyName="Stripe"
        level="senior"
        locked={false}
        completedSet={new Set(['r1'])}
        notes="Focus on idempotency keys"
        rounds={[
          {
            id: 'r1',
            title: 'Phone Screen',
            durationMinutes: 45,
            highCut: false,
            summary: 'Practical API coding',
          } as never,
          {
            id: 'r2',
            title: 'Integration & Debugging',
            durationMinutes: 60,
            highCut: true,
            summary: 'Live codebase debugging',
          } as never,
        ]}
      />,
    );

    expect(screen.getByText('High-cut priority')).toBeTruthy();
    expect(screen.getByText(/Integration & Debugging/)).toBeTruthy();
    expect(screen.getByTestId('copy-loop-brief-btn')).toBeTruthy();
  });
});
