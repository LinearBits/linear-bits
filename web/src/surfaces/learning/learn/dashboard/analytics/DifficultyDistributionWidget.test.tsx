// @vitest-environment happy-dom
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Catalog } from '@/content/catalog';
import type { Item } from '@/content/types';
import type { ProgressData } from '@/store/persistence';
import { DifficultyDistributionWidget } from './DifficultyDistributionWidget';

function problem(id: string, difficulty: Item['difficulty']): Item {
  return { id, title: id, kind: 'problem', pluginId: id, difficulty } as Item;
}

const catalog = {
  items: [problem('a', 'Easy'), problem('b', 'Medium'), problem('c', 'Hard')],
} as unknown as Catalog;

function segmentWidths(container: HTMLElement): string[] {
  return [...container.querySelectorAll<HTMLElement>('.da-diff-segment')].map(
    (segment) => segment.style.width,
  );
}

describe('DifficultyDistributionWidget', () => {
  it('draws an empty track when nothing is solved', () => {
    const progress = { stats: {}, mistakes: [] } as unknown as ProgressData;
    const { container, getByText } = render(
      <DifficultyDistributionWidget catalog={catalog} progress={progress} />,
    );
    expect(getByText('0 Solved Total')).toBeTruthy();
    expect(segmentWidths(container)).toEqual(['0%', '0%', '0%']);
  });

  it('splits the bar by solved difficulty', () => {
    const progress = {
      stats: { a: { attempts: 1, correct: 1 }, b: { attempts: 1, correct: 1 } },
      mistakes: [],
    } as unknown as ProgressData;
    const { container } = render(
      <DifficultyDistributionWidget catalog={catalog} progress={progress} />,
    );
    expect(segmentWidths(container)).toEqual(['50%', '50%', '0%']);
  });
});
