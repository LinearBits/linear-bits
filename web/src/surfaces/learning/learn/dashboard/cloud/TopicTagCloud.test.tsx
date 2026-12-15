/** @vitest-environment happy-dom */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Catalog } from '@/content/catalog';
import type { ProgressData } from '@/store/persistence';
import { buildLearnerTagCloud, TopicTagCloud, type TagCloudItem } from './TopicTagCloud';

const one: TagCloudItem = {
  id: 'stack',
  label: 'Stack',
  category: 'ds',
  count: 1,
  solved: 0,
  accuracy: 0,
  tone: 'fresh',
};

describe('TopicTagCloud', () => {
  it('says one problem when the selected tag has a single problem', () => {
    render(<TopicTagCloud items={[one]} />);
    fireEvent.click(screen.getByRole('button', { name: /Stack, 1 problem/ }));
    expect(screen.getByText('1 problem')).toBeTruthy();
    expect(screen.queryByText('1 problems')).toBeNull();
  });

  it('does not quote an empty search for a category with nothing in it', () => {
    render(<TopicTagCloud items={[one]} />);
    fireEvent.click(screen.getByRole('tab', { name: /Mastered/ }));
    expect(screen.getByText('No patterns in this category yet.')).toBeTruthy();
    expect(screen.queryByText(/No patterns match/)).toBeNull();
  });

  it('sizes the least-used tag at the smallest scale', () => {
    render(
      <TopicTagCloud
        items={[
          { ...one, count: 5 },
          { ...one, id: 'heap', label: 'Heap', count: 9 },
        ]}
      />,
    );
    const stack = screen.getByRole('button', { name: /Stack, 5 problems/ });
    expect(stack.style.getPropertyValue('--tag-scale')).toBe('0.88');
  });

  it('features the first problem on a tag the viewer can open', () => {
    const catalog = {
      items: [
        { id: 'pro-a', pluginId: 'p', tags: ['stack'] },
        { id: 'free-b', pluginId: 'p', tags: ['stack'] },
        { id: 'pro-c', pluginId: 'p', tags: ['stack'] },
      ],
    } as unknown as Catalog;
    const progress = { stats: {} } as unknown as ProgressData;
    const [stack] = buildLearnerTagCloud(catalog, progress, [], (id) => id.startsWith('free-'));
    expect(stack?.featuredProblemId).toBe('free-b');
    const [locked] = buildLearnerTagCloud(catalog, progress, [], () => false);
    expect(locked?.featuredProblemId).toBeUndefined();
  });
});
