import { describe, expect, it } from 'vitest';
import { legacyMemoryRedirectTarget, MEMORY_HUB_TABS } from '@/lib/navigation/memoryHubRoute';

describe('retired Code to Pattern experience', () => {
  it.each(['/code-to-pattern', '/learn/memory/code-to-pattern'])(
    'sends bookmarked %s links to the Memory dashboard',
    (path) => {
      expect(legacyMemoryRedirectTarget(path, '?ref=saved', '#practice')).toBe(
        '/learn/memory?ref=saved#practice',
      );
    },
  );

  it('exposes only the four current Memory areas', () => {
    expect(MEMORY_HUB_TABS.map(({ id }) => id)).toEqual(['grammar', 'rooms', 'worlds', 'recall']);
  });
});
