import { describe, expect, it, vi } from 'vitest';
import type { Topic } from '@/content/types';
import { buildDeck } from './deckModel';

const calls = vi.hoisted(() => ({ order: [] as string[], releasePlugin: () => {} }));

vi.mock('@/core/registry', () => ({
  loadPlugin: (id: string) => {
    calls.order.push(`plugin:${id}`);
    if (id !== 'two-sum') return Promise.resolve(undefined);
    return new Promise((resolve) => {
      calls.releasePlugin = () => resolve({ meta: { id }, inputs: [] });
    });
  },
}));
vi.mock('@/platform/api/contentApi', () => ({
  pullContentProblem: (id: string) => {
    calls.order.push(`content:${id}`);
    return Promise.resolve(null);
  },
}));

const topic = {
  id: 'browse-arrays',
  title: 'Arrays',
  courseId: 'golang-tiny',
  items: [
    { id: 'two-sum', title: 'Two Sum', kind: 'problem', pluginId: 'two-sum' },
    { id: 'locked', title: 'Locked', kind: 'problem', pluginId: 'locked' },
    {
      id: 'lesson',
      title: 'Lesson',
      kind: 'reading',
      lessonBody: { blocks: [{ kind: 'prose', text: 'hi' }] },
    },
  ],
} as unknown as Topic;

describe('deckModel loading', () => {
  it('pulls a problem body beside its plugin and never loads skipped items', async () => {
    calls.order = [];
    const built = buildDeck(topic, undefined, { skipItem: (item) => item.id === 'locked' });
    // The body request goes out while the plugin chunk is still pending.
    await vi.waitFor(() => expect(calls.order).toContain('content:two-sum'));
    calls.releasePlugin();
    const deck = await built;

    expect(deck.blocks.map((block) => block.item.id)).toEqual(['two-sum', 'lesson']);
    expect(calls.order.some((call) => call.endsWith(':locked'))).toBe(false);
    // A plugin-less lesson never asks the problem content API.
    expect(calls.order).not.toContain('content:lesson');
  });
});
