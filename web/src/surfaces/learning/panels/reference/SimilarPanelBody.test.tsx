/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { setLiveCatalog } from '@/content/catalogStore';
import { staticCatalog } from '@/content/staticCatalog';
import { ensureSimilarProblemsIndex, similarProblemsFor } from '@/content/similarProblems';
import { FREE_PRACTICE_ITEM_IDS } from '@/lib/freePracticeContract';
import { SimilarPanelBody } from './SimilarPanelBody';

const mocks = vi.hoisted(() => ({ useCanvasStatic: vi.fn(), openProblem: vi.fn() }));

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

function renderPanel(item: { id: string; pluginId?: string }) {
  mocks.useCanvasStatic.mockReturnValue({
    item: {
      kind: 'problem',
      title: 'Similar probe',
      difficulty: 'Medium',
      status: 'todo',
      prereqs: [],
      tags: [],
      courseId: 'alg',
      topicId: 'arrays',
      ...item,
    },
  });
  render(<SimilarPanelBody />);
}

beforeEach(async () => {
  setLiveCatalog(staticCatalog, 'static');
  await ensureSimilarProblemsIndex();
});

afterEach(() => {
  cleanup();
  mocks.openProblem.mockReset();
  setLiveCatalog(staticCatalog, 'static');
});

describe('SimilarPanelBody', () => {
  it('lists public related problems with the reason each one is related', () => {
    const neighbours = similarProblemsFor({
      id: 'interval-scheduling',
      pluginId: 'interval-scheduling',
    });
    expect(neighbours.length).toBeGreaterThan(0);

    renderPanel({ id: 'interval-scheduling', pluginId: 'interval-scheduling' });

    for (const neighbour of neighbours) {
      expect(screen.getByText(neighbour.title)).toBeTruthy();
    }
    // The reason is visible text, not an aria-label, so it is readable by everyone.
    expect(screen.getAllByText(neighbours[0]!.relationLabel).length).toBeGreaterThan(0);
  });

  it('opens a public related problem in-app rather than navigating away', () => {
    const neighbours = similarProblemsFor({
      id: 'interval-scheduling',
      pluginId: 'interval-scheduling',
    });
    renderPanel({ id: 'interval-scheduling', pluginId: 'interval-scheduling' });

    fireEvent.click(screen.getByText(neighbours[0]!.title));
    expect(mocks.openProblem).toHaveBeenCalledWith(neighbours[0]!.itemId);
  });

  it('shows an empty state instead of an error when nothing is related', () => {
    renderPanel({ id: 'not-a-real-problem' });

    expect(screen.getByText('No related problems yet')).toBeTruthy();
    expect(mocks.openProblem).not.toHaveBeenCalled();
  });

  it('does not leak authored-only neighbours into the public catalog', () => {
    const publicIds = new Set<string>(FREE_PRACTICE_ITEM_IDS);
    const neighbours = staticCatalog.items.flatMap((item) => similarProblemsFor(item));
    const twoSumNeighbours = similarProblemsFor({
      id: 'two-sum-sorted',
      pluginId: 'two-sum-sorted',
    });

    expect(neighbours.length).toBeGreaterThan(0);
    expect(neighbours.every((neighbour) => publicIds.has(neighbour.itemId))).toBe(true);
    expect(twoSumNeighbours.length).toBeGreaterThan(0);
    renderPanel({ id: 'two-sum-sorted', pluginId: 'two-sum-sorted' });
    for (const neighbour of twoSumNeighbours) {
      expect(screen.getByText(neighbour.title)).toBeTruthy();
    }
  });

  it('keeps a related problem free despite stale catalog lock metadata', () => {
    const neighbours = similarProblemsFor({
      id: 'interval-scheduling',
      pluginId: 'interval-scheduling',
    });
    const target = staticCatalog.getItem(neighbours[0]!.itemId)!;
    const restore = { locked: target.locked, unlock: target.unlock };
    Object.assign(target, { locked: true, unlock: { required_plan: 'pro' } });

    try {
      renderPanel({ id: 'interval-scheduling', pluginId: 'interval-scheduling' });
      const row = screen.getByText(target.title).closest('button')!;
      expect(screen.queryByTestId('similar-panel-lock')).toBeNull();
      expect(row.getAttribute('aria-label')).toBe(target.title);
      fireEvent.click(row);
      expect(mocks.openProblem).toHaveBeenCalledWith(neighbours[0]!.itemId);
    } finally {
      Object.assign(target, restore);
    }
  });
});
