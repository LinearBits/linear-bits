// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { buildCatalog } from '@/content/catalog';
import { setLiveCatalog } from '@/content/catalogStore';

const studyLists = vi.hoisted(() => ({
  lists: [] as { id: string; name: string; itemIds: string[] }[],
}));
vi.mock('@/hooks/useStudyListsSync', async (original) => ({
  ...(await original<object>()),
  useSyncedStudyLists: () => studyLists,
}));

import { SkillRoadmapView } from './SkillRoadmapView';
import { PatternFlowchartView } from './PatternFlowchartView';

function seedRoadmapCatalog() {
  setLiveCatalog(
    buildCatalog([
      {
        id: 'arrays',
        title: 'Arrays & Two Pointers',
        topics: [
          {
            id: 'searching',
            title: 'Searching',
            items: [
              {
                id: 'two-sum',
                pluginId: 'two-sum',
                kind: 'problem',
                title: 'Two Sum',
                difficulty: 'Easy',
                accessTier: 'free',
              },
              {
                id: 'two-sum-sorted',
                pluginId: 'two-sum-sorted',
                kind: 'problem',
                title: 'Two Sum II (Sorted)',
                difficulty: 'Medium',
                accessTier: 'free',
              },
            ],
          },
        ],
      },
      {
        id: 'hash-maps',
        title: 'Hash Maps & Sets',
        topics: [
          {
            id: 'hash-maps-core',
            title: 'Hash Maps Core',
            items: [
              {
                id: 'group-anagrams',
                pluginId: 'group-anagrams',
                kind: 'problem',
                title: 'Group Anagrams',
                difficulty: 'Medium',
                accessTier: 'free',
              },
            ],
          },
        ],
      },
    ]),
  );
}

describe('SkillRoadmapView & PatternFlowchartView', () => {
  beforeEach(() => {
    seedRoadmapCatalog();
  });

  it('renders prerequisite roadmap nodes and opens the topic problem drawer on click', () => {
    const onOpenProblem = vi.fn();
    render(<SkillRoadmapView onOpenProblem={onOpenProblem} />);

    expect(screen.getByTestId('skill-roadmap-view')).toBeTruthy();
    const arraysNode = screen.getByTestId('roadmap-node-arrays');
    expect(arraysNode).toBeTruthy();

    fireEvent.click(arraysNode);
    const drawer = screen.getByTestId('roadmap-topic-drawer');
    expect(drawer).toBeTruthy();
    expect(drawer.textContent).toContain('Arrays & Two Pointers');
    expect(drawer.textContent).toContain('Two Sum');
  });

  it('keeps the sheet filter reachable by keyboard while a custom list is chosen', () => {
    studyLists.lists = [{ id: 'mine', name: 'My list', itemIds: ['two-sum'] }];
    render(<SkillRoadmapView onOpenProblem={vi.fn()} />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Filter roadmap by custom list' }), {
      target: { value: 'mine' },
    });
    const tabs = within(screen.getByRole('tablist', { name: 'Roadmap sheet filter' })).getAllByRole(
      'tab',
    );
    expect(tabs.map((tab) => tab.tabIndex)).toEqual([0, ...tabs.slice(1).map(() => -1)]);
    studyLists.lists = [];
  });

  it('walks the Pattern Decision Flowchart to a diagnosed pattern card with template and problems', () => {
    const onOpenProblem = vi.fn();
    render(<PatternFlowchartView onOpenProblem={onOpenProblem} />);

    expect(screen.getByTestId('pattern-flowchart-view')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Array or String/i }));
    fireEvent.click(
      screen.getByRole('button', { name: /Contiguous subarray \/ substring window/i }),
    );

    const resultCard = screen.getByTestId('flowchart-result-res-sliding-window');
    expect(resultCard).toBeTruthy();
    expect(resultCard.textContent).toContain('Sliding Window');
    expect(resultCard.textContent).toContain('O(n) time');
  });
});
