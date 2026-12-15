import { describe, it, expect, vi } from 'vitest';
import type { Topic } from '@/content/types';
import { buildDeck } from './deckModel';

// One item's chunk import rejects (offline / stale-chunk 404); the other is a
// plugin-less reading lesson whose API-provided body resolves normally.
vi.mock('@/core/registry', () => ({
  loadPlugin: (id: string) =>
    id === 'boom' ? Promise.reject(new Error('chunk 404')) : Promise.resolve(null),
}));
vi.mock('@/platform/api/contentApi', () => ({
  pullContentProblem: () => Promise.resolve(null),
}));

describe('deckModel degraded build', () => {
  it('drops only the problem whose load failed, not the whole topic', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const topic = {
      id: 'browse-arrays',
      title: 'Arrays',
      courseId: 'golang-tiny',
      items: [
        { id: 'boom', title: 'Broken', kind: 'problem' },
        {
          id: 'ok',
          title: 'Fine',
          kind: 'reading',
          lessonBody: { blocks: [{ kind: 'prose', text: 'hi' }] },
        },
      ],
    } as unknown as Topic;
    const deck = await buildDeck(topic);
    expect(deck.blocks.map((b) => b.item.id)).toEqual(['ok']);
    expect(warn).toHaveBeenCalledWith(
      '[mobile-deck] skipping problem that failed to load',
      'boom',
      expect.any(Error),
    );
    warn.mockRestore();
  });
});
