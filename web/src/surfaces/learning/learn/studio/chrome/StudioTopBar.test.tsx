// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { setNotebookSkinEnabled } from '@/lib/content/notebookSkin';
import {
  recordGalleryPagerSession,
  clearGalleryPagerSession,
} from '@/store/study/galleryPagerSession';
import { StudioTopBar } from './StudioTopBar';

const workspaceState = vi.hoisted(() => ({
  activeItemId: 'two-sum',
  openProblem: vi.fn(),
  present: false,
  setPresent: vi.fn(),
  problemFocused: true,
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => workspaceState,
  useWorkspaceChrome: () => workspaceState,
}));

vi.mock('@/surfaces/learning/learn/plans/PlanContext', () => ({
  usePlan: () => ({ isRunning: false }),
  usePlanRunState: () => ({ isRunning: false }),
}));

vi.mock('@/content/catalogLive', () => ({
  useCatalog: () => ({
    catalog: {
      items: [
        { id: 'a', title: 'A', pluginId: 'a' },
        { id: 'b', title: 'B', pluginId: 'b' },
        { id: 'c', title: 'C', pluginId: 'c' },
      ],
      requiredItems: [
        { id: 'lesson-arrays', title: 'Arrays intro', kind: 'reading' },
        { id: 'lesson-stacks', title: 'Stacks intro', kind: 'reading' },
      ],
      getItem: (id: string) =>
        ({
          a: { id: 'a', title: 'A', pluginId: 'a', kind: 'problem' },
          b: { id: 'b', title: 'B', pluginId: 'b', kind: 'problem' },
          c: { id: 'c', title: 'C', pluginId: 'c', kind: 'problem' },
          'lesson-arrays': {
            id: 'lesson-arrays',
            title: 'Arrays intro',
            kind: 'reading',
            courseId: 'algorithms',
          },
          'lesson-stacks': {
            id: 'lesson-stacks',
            title: 'Stacks intro',
            kind: 'reading',
            courseId: 'algorithms',
          },
          'go-tiny-program-shape-output': {
            id: 'go-tiny-program-shape-output',
            title: 'A complete Go program',
            kind: 'reading',
            courseId: 'golang-tiny',
          },
          'two-sum': { id: 'two-sum', title: 'Two Sum', pluginId: 'two-sum', kind: 'problem' },
        })[id],
      breadcrumb: (id: string) => {
        if (id === 'lesson-arrays' || id === 'lesson-stacks') {
          return {
            course: {
              id: 'algorithms',
              topics: [
                {
                  items: [{ id: 'lesson-arrays' }, { id: 'lesson-stacks' }],
                },
              ],
            },
            item: {
              id,
              kind: 'reading',
              title: id === 'lesson-arrays' ? 'Arrays intro' : 'Stacks intro',
            },
          };
        }
        if (id === 'go-tiny-program-shape-output') {
          return {
            course: {
              id: 'golang-tiny',
              topics: [{ items: [{ id: 'go-tiny-program-shape-output' }] }],
            },
            item: {
              id,
              kind: 'reading',
              title: 'A complete Go program',
              courseId: 'golang-tiny',
            },
          };
        }
        return {};
      },
      adjacent: (id: string) => {
        if (id === 'lesson-arrays' || id === 'lesson-stacks') {
          return { total: 0 };
        }
        return {
          prev: { id: 'a', title: 'A' },
          next: { id: 'c', title: 'C' },
          index: 2,
          total: 3,
        };
      },
      curriculumAdjacent: () => ({ total: 0 }),
    },
  }),
}));

vi.mock('@/store/study/studioStageCarry', () => ({
  carryCurrentStage: vi.fn(),
  studioStageFromShare: () => new URLSearchParams(location.search).get('tab') ?? 'overview',
}));

describe('StudioTopBar', () => {
  beforeEach(() => {
    workspaceState.activeItemId = 'two-sum';
  });

  afterEach(() => {
    cleanup();
  });

  it('keeps company collection navigation beside Run and on the book itself in overview', () => {
    recordGalleryPagerSession({
      source: 'practice',
      itemIds: ['a', 'two-sum', 'c'],
      filterDescription: 'Google Interview Practice',
    });
    window.history.replaceState(null, '', '/learn/studio?item=two-sum&tab=run');
    try {
      const { unmount } = render(<StudioTopBar title="Two Sum" />);
      expect(
        screen.getByRole('button', { name: /Practice set Google Interview Practice/ }),
      ).toBeTruthy();
      unmount();
      window.history.replaceState(null, '', '/learn/studio?item=two-sum');
      render(<StudioTopBar title="Two Sum" />);
      expect(screen.queryByRole('navigation', { name: 'Problem pagination' })).toBeNull();
    } finally {
      clearGalleryPagerSession();
      window.history.replaceState(null, '', '/');
    }
  });

  it('renders nothing for problems — pager lives on the masthead, View in AppHeader', () => {
    const { container } = render(<StudioTopBar title="Max rectangle in histogram" />);

    expect(container.querySelector('.studio-top-bar')).toBeNull();
    expect(screen.queryByLabelText('Learning hub')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Max rectangle in histogram' })).toBeNull();
    expect(screen.queryByLabelText('Problem pagination')).toBeNull();
    expect(screen.queryByLabelText('View options')).toBeNull();
  });

  it('keeps the classic lesson catalog pager in a compact top bar when the notebook skin is off', () => {
    // Every lesson opens as a notebook book by default; the classic bar is the
    // fallback when the skin is switched off.
    setNotebookSkinEnabled(false);
    try {
      workspaceState.activeItemId = 'lesson-arrays';
      render(<StudioTopBar title="Arrays intro" />);

      const bar = document.querySelector('.studio-top-bar');
      expect(bar?.className).toContain('min-h-(--studio-toolbar-h)');

      const pager = screen.getByLabelText('Lesson pagination');
      expect(pager).toBeTruthy();
      expect(pager.textContent?.replace(/\s+/g, '')).toContain('1of2');
      expect(screen.queryByLabelText('View options')).toBeNull();
    } finally {
      setNotebookSkinEnabled(true);
    }
  });

  it('leaves a lesson pager to the book when the notebook skin is on', () => {
    workspaceState.activeItemId = 'lesson-arrays';
    const { container } = render(<StudioTopBar title="Arrays intro" />);
    expect(container.querySelector('.studio-top-bar')).toBeNull();
  });

  it('renders nothing for book-page lessons — pager lives on the masthead binding', () => {
    workspaceState.activeItemId = 'go-tiny-program-shape-output';
    const { container } = render(<StudioTopBar title="A complete Go program" />);

    expect(container.querySelector('.studio-top-bar')).toBeNull();
    expect(screen.queryByLabelText('Lesson pagination')).toBeNull();
  });
});
