/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { getPatternCard } from '@/content/patterns';
import { BruteComparePanelBody } from './BruteComparePanelBody';

const mocks = vi.hoisted(() => ({ tags: ['two-pointers', 'greedy'] as string[] }));

vi.mock('@/surfaces/collaboration/canvas', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/surfaces/collaboration/canvas')>();
  return {
    ...actual,
    useCanvasStatic: () => ({ item: { id: 'p', title: 'P', tags: mocks.tags } }),
  };
});

vi.mock('@/store/workspace', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/store/workspace')>();
  return {
    ...actual,
    useWorkspaceChrome: () => ({ setSidePanelTab: vi.fn() }),
    useWorkspaceCanvasAdd: () => null,
  };
});

afterEach(cleanup);

describe('BruteComparePanelBody', () => {
  it('prints each tradeoff once instead of splitting it into mislabelled halves', () => {
    render(<BruteComparePanelBody />);
    const twoPointers = getPatternCard('two-pointers')!.tradeoff!;
    const greedy = getPatternCard('greedy')!.tradeoff!;
    // Neither sentence is duplicated under a second label…
    expect(screen.getAllByText(twoPointers)).toHaveLength(1);
    expect(screen.getAllByText(greedy)).toHaveLength(1);
    // …and Greedy (the cheap side of "Greedy … vs DP") is never filed as naive.
    expect(screen.queryByText('Naive approach')).toBeNull();
    expect(screen.getAllByText('Brute force vs optimal')).toHaveLength(2);
  });
});
