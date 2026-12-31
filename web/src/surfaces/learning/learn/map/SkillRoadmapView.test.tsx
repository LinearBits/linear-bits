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

import { CourseCanvas } from './CourseCanvas';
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
          {
            id: 'sliding-window',
            title: 'Sliding Window',
            items: [
              {
                id: 'sliding-window-maximum',
                pluginId: 'sliding-window-maximum',
                kind: 'problem',
                title: 'Window Maximum',
                difficulty: 'Hard',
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
            id: 'prep-hash-maps-all',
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
    const onOpenCourse = vi.fn();
    render(
      <CourseCanvas>
        <SkillRoadmapView onOpenProblem={onOpenProblem} onOpenCourse={onOpenCourse} />
      </CourseCanvas>,
    );

    expect(screen.getByTestId('skill-roadmap-view')).toBeTruthy();
    const arraysNode = screen.getByTestId('roadmap-node-arrays');
    expect(arraysNode).toBeTruthy();

    fireEvent.click(arraysNode);
    const drawer = screen.getByTestId('roadmap-topic-drawer');
    expect(drawer).toBeTruthy();
    expect(drawer.textContent).toContain('Arrays & Two Pointers');
    expect(drawer.textContent).toContain('Two Sum');
    fireEvent.click(within(drawer).getByRole('button', { name: 'Practice Arrays & Two Pointers' }));
    expect(onOpenProblem).toHaveBeenCalledWith('two-sum');
    fireEvent.click(screen.getByTestId('roadmap-node-hash-maps'));
    const mapsDrawer = screen.getByTestId('roadmap-topic-drawer');
    expect(mapsDrawer.textContent).toContain('Group Anagrams');
    expect(mapsDrawer.textContent).not.toContain('Two Sum');
    fireEvent.click(within(mapsDrawer).getByRole('button', { name: 'Open full syllabus' }));
    expect(onOpenCourse).toHaveBeenCalledWith('hash-maps');
    fireEvent.click(screen.getByTestId('roadmap-node-sliding-window'));
    const windowDrawer = screen.getByTestId('roadmap-topic-drawer');
    expect(windowDrawer.textContent).toContain('Window Maximum');
    fireEvent.click(within(windowDrawer).getByRole('button', { name: 'Open full syllabus' }));
    expect(onOpenCourse).toHaveBeenLastCalledWith('arrays');
  });

  it('keeps the sheet filter reachable by keyboard while a custom list is chosen', () => {
    studyLists.lists = [{ id: 'mine', name: 'My list', itemIds: ['two-sum'] }];
    render(
      <CourseCanvas>
        <SkillRoadmapView onOpenProblem={vi.fn()} />
      </CourseCanvas>,
    );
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
    const onJumpToRoadmapTopic = vi.fn();
    render(
      <CourseCanvas>
        <PatternFlowchartView
          onOpenProblem={onOpenProblem}
          onJumpToRoadmapTopic={onJumpToRoadmapTopic}
        />
      </CourseCanvas>,
    );

    expect(screen.getByTestId('pattern-flowchart-view')).toBeTruthy();
    fireEvent.click(screen.getByTestId('pattern-node-q-array'));
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: /Contiguous subarray \/ substring window/i,
      }),
    );

    const resultCard = screen.getByTestId('flowchart-result-res-sliding-window');
    expect(resultCard).toBeTruthy();
    expect(resultCard.textContent).toContain('Sliding Window');
    expect(resultCard.textContent).toContain('O(n) time');
    fireEvent.click(within(resultCard).getByRole('button', { name: /skill map/i }));
    expect(onJumpToRoadmapTopic).toHaveBeenCalledWith('sliding-window');
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Close panel' }),
    );
    fireEvent.change(screen.getByRole('combobox', { name: 'Jump to pattern' }), {
      target: { value: 'res-two-pointers' },
    });
    const pointers = screen.getByTestId('flowchart-result-res-two-pointers');
    fireEvent.click(within(pointers).getByRole('button', { name: 'Two Sum II (Sorted)' }));
    expect(onOpenProblem).toHaveBeenCalledWith('two-sum-sorted');
  });
});
