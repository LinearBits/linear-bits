/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

vi.mock('@/platform', () => ({ platformFetchResult: vi.fn() }));
vi.mock('@/hooks/useEntitlements', () => ({
  useEntitlements: () => ({ can: () => false }),
}));
vi.mock('@/hooks/useFreeSetConfig', () => ({
  useFreeSetConfig: () => ({ enabled: false, itemIds: [], guestTasteCount: 0, rules: undefined }),
}));

import { platformFetchResult } from '@/platform';
import { useFreePracticeTemplate, usePlanTemplates } from './planTemplatesApi';

const apiRow = {
  id: 'graphs-deep-dive',
  title: 'Graphs Deep Dive',
  tagline: 'BFS rings to Dijkstra.',
  icon: 'Network',
  accent: '#0ea5e9',
  targetMinutes: 240,
  sortOrder: 1,
  itemIds: ['a', 'b', 'c'],
  stats: { itemCount: 3, resolvedCount: 3, estimatedMinutes: 55, easy: 1, medium: 1, hard: 1 },
};

describe('usePlanTemplates', () => {
  it('shares one in-flight request between the page and the hub, then serves the cache', async () => {
    const mockFetch = vi.mocked(platformFetchResult);
    let release!: (value: unknown) => void;
    mockFetch.mockReturnValue(
      new Promise((resolve) => {
        release = resolve;
      }) as never,
    );

    const hub = renderHook(() => usePlanTemplates());
    const page = renderHook(() => useFreePracticeTemplate());
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(hub.result.current.loading).toBe(true);
    expect(hub.result.current.source).toBe('static');

    release({ ok: true, status: 200, data: { templates: [apiRow] } });
    await waitFor(() => expect(hub.result.current.source).toBe('api'));
    await waitFor(() => expect(page.result.current.loading).toBe(false));
    expect(hub.result.current.templates.map((t) => t.id)).toEqual(['graphs-deep-dive']);

    const later = renderHook(() => usePlanTemplates());
    expect(later.result.current.source).toBe('api');
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });
});
