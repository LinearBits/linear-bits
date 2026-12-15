// @vitest-environment happy-dom

import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import type { Item } from '@/content/types';
import type { ProblemStudioMemory } from '@/surfaces/learning/panels/problem/problemStudioMemory';

const memoryState: { memory: ProblemStudioMemory | undefined; isCovered: boolean } = {
  memory: undefined,
  isCovered: false,
};

vi.mock('@/surfaces/learning/panels/problem/problemStudioMemory', () => ({
  useProblemStudioMemory: () => ({
    memory: memoryState.memory,
    isCovered: memoryState.isCovered,
    isLoading: false,
  }),
}));

vi.mock('@/surfaces/learning/panels/problem/ProblemMemoryVisual', () => ({
  ProblemMemoryVisual: () => <svg data-testid="memory-visual" />,
}));

vi.mock('@/surfaces/learning/panels/problem/ProblemIllustration', () => ({
  ProblemIllustration: ({ input }: { input: unknown }) => (
    <svg data-testid="problem-illustration" data-input={input === undefined ? '' : String(input)} />
  ),
}));

import { CatalogItemScenePreview } from './CatalogItemScenePreview';

function problem(overrides: Partial<Item> = {}): Item {
  return {
    id: 'two-sum-sorted',
    kind: 'problem',
    title: 'Two sum II (sorted)',
    summary: 'Two pointers from both ends of a sorted array.',
    difficulty: 'Medium',
    estimatedMinutes: 15,
    tags: ['array', 'two-pointers'],
    status: 'todo',
    prereqs: [],
    courseId: 'arrays',
    topicId: 'searching',
    curriculumRole: 'core',
    requiredForCompletion: true,
    skillIds: [],
    learningObjectives: [],
    contentVersion: 'v1',
    ...overrides,
  };
}

function memory(): ProblemStudioMemory {
  return {
    id: 'two-sum-sorted',
    hubId: 'memory-hub',
    sourceLabel: 'Array Memory Hub',
    familyTitle: 'Rails',
    sceneTitle: 'Squeezing rail guards',
    storyLocation: 'Rail yard',
    recognitionCue: 'sorted input, pair asked for',
    invariant: 'the answer stays between the pointers',
    moves: ['compare both ends', 'move one pointer', 'stop when they meet'],
    anchor: 'guards squeeze inward',
    story: 'Two guards walk a numbered rail.',
    storyEncoding: 'rail + guards',
    edgeChecks: ['pointers cross'],
    pitfall: 'moving the wrong pointer',
    contrast: 'Compare with unsorted two sum.',
    visual: { kind: 'array', problemId: 'two-sum-sorted' },
  } as ProblemStudioMemory;
}

describe('CatalogItemScenePreview', () => {
  beforeEach(() => {
    memoryState.memory = undefined;
    memoryState.isCovered = false;
    // Draw the first plate so the gallery order, not the shuffle, is asserted.
    vi.spyOn(Math, 'random').mockReturnValue(0);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows the public memory scene without loading a problem brief', async () => {
    memoryState.memory = memory();
    memoryState.isCovered = true;

    render(<CatalogItemScenePreview item={problem()} />);

    expect(await screen.findByTestId('memory-visual')).toBeTruthy();
    expect(screen.getByText('Squeezing rail guards')).toBeTruthy();
    expect(screen.queryByTestId('problem-illustration')).toBeNull();
  });

  it('uses the illustration model’s neutral sample instead of paid brief input', async () => {
    memoryState.memory = undefined;

    render(<CatalogItemScenePreview item={problem()} />);

    const art = await screen.findByTestId('problem-illustration');
    expect(art.getAttribute('data-input')).toBe('');
  });

  it('does not reuse a selected front illustration on the locked preview', () => {
    memoryState.memory = memory();
    render(
      <CatalogItemScenePreview item={problem({ id: 'binary-search', title: 'Binary Search' })} />,
    );
    expect(screen.queryByTestId('memory-visual')).toBeNull();
    expect(screen.queryByTestId('problem-illustration')).toBeNull();
    expect(document.querySelector('.cat-scene__plate')).toBeNull();
  });

  it('drops the generic illustration when a scene drawn for the problem exists', async () => {
    memoryState.memory = memory();
    memoryState.isCovered = true;

    render(<CatalogItemScenePreview item={problem()} />);

    expect(await screen.findByTestId('memory-visual')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('1 / 2')).toBeNull());
    expect(screen.queryByTestId('problem-illustration')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Next scene' })).toBeNull();
  });

  it('names the problem with public catalog facts', async () => {
    render(
      <CatalogItemScenePreview
        item={problem({ id: 'imp-0-01-bfs-shortest-reach', title: 'BFS Shortest Reach' })}
      />,
    );

    expect(await screen.findByText('BFS from start node')).toBeTruthy();
    expect(screen.getByText('Medium')).toBeTruthy();
    expect(screen.getByText('15 min')).toBeTruthy();
    expect(screen.getByText('Two pointers from both ends of a sorted array.')).toBeTruthy();
  });

  it('keeps the full generated problem brief table off the locked-wall path', () => {
    const source = readFileSync(
      'src/surfaces/learning/panels/problem/CatalogItemScenePreview.tsx',
      'utf8',
    );
    expect(source).not.toContain('_generated/problemBriefs');
  });
});
