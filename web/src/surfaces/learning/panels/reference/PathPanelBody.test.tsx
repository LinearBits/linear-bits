/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { buildCatalog } from '@/content/catalog';
import { setLiveCatalog } from '@/content/catalogStore';
import { staticCatalog } from '@/content/staticCatalog';
import type { CourseDef } from '@/content/types';
import { PathPanelBody } from './PathPanelBody';

const mocks = vi.hoisted(() => ({
  useCanvasStatic: vi.fn(),
  openProblem: vi.fn(),
  completed: new Set<string>(),
  mastered: new Set<string>(),
}));

vi.mock('@/surfaces/collaboration/canvas', async () => {
  const actual = await vi.importActual<typeof import('@/surfaces/collaboration/canvas')>(
    '@/surfaces/collaboration/canvas',
  );
  return { ...actual, useCanvasStatic: mocks.useCanvasStatic };
});

vi.mock('@/store/workspace', async () => {
  const actual = await vi.importActual<typeof import('@/store/workspace')>('@/store/workspace');
  return { ...actual, useWorkspaceNavigation: () => ({ openProblem: mocks.openProblem }) };
});

vi.mock('@/store/study', async () => {
  const actual = await vi.importActual<typeof import('@/store/study')>('@/store/study');
  return {
    ...actual,
    useLearningStateResolver: () => (item: { id: string }) => {
      const mastered = mocks.mastered.has(item.id);
      const completed = mastered || mocks.completed.has(item.id);
      return {
        attempted: completed,
        completed,
        mastered,
        status: mastered ? 'mastered' : completed ? 'completed' : 'not-started',
        countsTowardCompletion: true,
      };
    },
  };
});

const course: CourseDef = {
  id: 'path-probe',
  title: 'Path probe',
  topics: [
    {
      id: 'steps',
      title: 'Steps',
      items: [
        { id: 'intro-lesson', kind: 'reading', title: 'Intro lesson' },
        { id: 'p-one', kind: 'problem', pluginId: 'p-one', title: 'First problem' },
        {
          id: 'p-two',
          kind: 'problem',
          pluginId: 'p-two',
          title: 'Second problem',
          prereqs: ['p-one', 'intro-lesson'],
        },
        {
          id: 'p-three',
          kind: 'problem',
          pluginId: 'p-three',
          title: 'Third problem',
          prereqs: ['p-two', 'no-such-item'],
        },
        {
          id: 'p-ref',
          kind: 'problem',
          pluginId: 'p-ref',
          title: 'Reference problem',
          curriculumRole: 'reference',
        },
      ],
    },
  ],
};

function renderPanel(id: string) {
  mocks.useCanvasStatic.mockReturnValue({
    item: {
      id,
      kind: 'problem',
      pluginId: id,
      title: id,
      status: 'todo',
      prereqs: [],
      tags: [],
      courseId: 'path-probe',
      topicId: 'steps',
    },
  });
  render(<PathPanelBody />);
}

const rowNames = () =>
  screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'));

beforeEach(() => {
  setLiveCatalog(buildCatalog([course]), 'static');
});

afterEach(() => {
  cleanup();
  mocks.openProblem.mockReset();
  mocks.completed.clear();
  mocks.mastered.clear();
  setLiveCatalog(staticCatalog, 'static');
});

describe('PathPanelBody', () => {
  it('lists only required problems, in order, and marks the current step', () => {
    renderPanel('p-two');

    expect(screen.getByText('Step 2 of 3')).toBeTruthy();
    const list = screen.getByRole('list', { name: 'Learning path' });
    expect(list.tagName).toBe('OL');
    expect(screen.queryByText('Intro lesson')).toBeNull();
    expect(screen.queryByText('Reference problem')).toBeNull();
    expect(rowNames()).toEqual([
      '1. First problem',
      '2. Second problem — locked, suggested first: First problem, Intro lesson',
      '3. Third problem — locked, suggested first: Second problem',
    ]);
    const current = screen.getByRole('button', { current: 'step' });
    expect(current.textContent).toContain('Second problem');
    expect(current.className).toContain('is-current');
  });

  it('announces the current step once it is unlocked', () => {
    mocks.completed.add('p-one').add('intro-lesson');
    renderPanel('p-two');

    expect(rowNames()[1]).toBe('2. Second problem — current step');
  });

  it('ignores a prerequisite the catalog does not know', () => {
    mocks.completed.add('p-two');
    renderPanel('p-three');

    const row = screen.getByRole('button', { current: 'step' });
    expect(row.className).not.toContain('is-locked');
    expect(row.getAttribute('aria-label')).not.toContain('no-such-item');
  });

  it('counts mastery separately from completion and never locks a completed step', () => {
    mocks.completed.add('p-one');
    mocks.mastered.add('p-two');
    renderPanel('p-one');

    expect(screen.getByText('1 mastered')).toBeTruthy();
    expect(
      screen.getByRole('progressbar', { name: 'Steps mastered' }).getAttribute('aria-valuenow'),
    ).toBe('1');
    expect(rowNames()).toEqual([
      '1. First problem — current step',
      '2. Second problem — mastered',
      '3. Third problem',
    ]);
  });

  it('reports a problem that is off the core path without inventing a step', () => {
    renderPanel('p-ref');

    expect(screen.getByText('Not on the core path · 3 steps')).toBeTruthy();
    expect(screen.queryByRole('button', { current: 'step' })).toBeNull();
  });

  it('opens a step in-app, even a locked one', () => {
    renderPanel('p-one');

    fireEvent.click(screen.getByText('Third problem'));
    expect(mocks.openProblem).toHaveBeenCalledWith('p-three');
  });

  it('shows an empty state while the catalog has no required problems', () => {
    setLiveCatalog(buildCatalog([]), 'static');
    renderPanel('p-one');

    expect(screen.getByText('No learning path yet')).toBeTruthy();
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('never names a lesson the public offline catalog does not carry', () => {
    setLiveCatalog(staticCatalog, 'static');
    const items = staticCatalog.requiredItems.filter((it) => it.pluginId);
    const missing = items.flatMap((it) =>
      it.prereqs.filter((prereq) => staticCatalog.getItem(prereq) == null),
    );
    expect(missing.length).toBeGreaterThan(0);
    renderPanel(items[0]!.id);

    const names = rowNames();
    expect(names).toHaveLength(items.length);
    for (const id of missing) {
      expect(names.some((name) => name?.includes(id))).toBe(false);
    }
    const locked = names.filter((name) => name?.includes('locked')).length;
    const expectedLocked = items.filter((it) =>
      it.prereqs.some((prereq) => staticCatalog.getItem(prereq) != null),
    ).length;
    expect(locked).toBe(expectedLocked);
  });
});
