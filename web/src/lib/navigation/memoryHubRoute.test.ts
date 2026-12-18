import { describe, expect, it } from 'vitest';
import {
  legacyMemoryRedirectTarget,
  memoryHubPath,
  parseMemoryHubLocation,
} from './memoryHubRoute';

describe('memoryHubRoute', () => {
  it('builds canonical paths for each hub tab', () => {
    expect(memoryHubPath('grammar')).toBe('/learn/memory');
    expect(memoryHubPath('rooms')).toBe('/learn/memory/rooms');
    expect(memoryHubPath('worlds')).toBe('/learn/memory/worlds');
    expect(memoryHubPath('recall')).toBe('/learn/memory/recall');
  });

  it('parses sub-routes and query params cleanly', () => {
    expect(parseMemoryHubLocation('/learn/memory')).toEqual({ tab: 'grammar' });
    expect(parseMemoryHubLocation('/learn/memory/grammar/search-and-order')).toEqual({
      tab: 'grammar',
      chapterId: 'search-and-order',
    });
    expect(parseMemoryHubLocation('/learn/memory', '?drawer=grammar&chapter=trees')).toEqual({
      tab: 'grammar',
      chapterId: 'trees',
      drawer: 'grammar',
    });
    expect(parseMemoryHubLocation('/learn/memory/rooms/two-sum')).toEqual({
      tab: 'rooms',
      roomSlug: 'two-sum',
    });
    expect(parseMemoryHubLocation('/learn/memory/worlds/arrayCity', '?chamber=sliding')).toEqual({
      tab: 'worlds',
      worldId: 'arrayCity',
      chamberId: 'sliding',
    });
    expect(parseMemoryHubLocation('/learn/memory/recall/graphs')).toEqual({
      tab: 'recall',
      recallView: 'mind-maps',
      mapId: 'graphs',
    });
    expect(parseMemoryHubLocation('/learn/memory/recall', '?view=alphabet')).toEqual({
      tab: 'recall',
      recallView: 'alphabet',
    });
    expect(parseMemoryHubLocation('/learn/studio')).toBeNull();
  });

  it('redirects all retired Memory & Visual Learning routes with state preserved', () => {
    expect(legacyMemoryRedirectTarget('/learn/memory-language')).toBe('/learn/memory');
    expect(legacyMemoryRedirectTarget('/learn/memory-language/two-pointers')).toBe(
      '/learn/memory/grammar/two-pointers',
    );
    expect(legacyMemoryRedirectTarget('/learn/pattern-verse')).toBe('/learn/memory#cast');
    expect(legacyMemoryRedirectTarget('/learn/memory/city', '?chamber=sliding')).toBe(
      '/learn/memory/worlds?chamber=sliding&world=big-o-city',
    );
    expect(legacyMemoryRedirectTarget('/learn/memory/city/rooms', '?course=arrays')).toBe(
      '/learn/memory/rooms?course=arrays',
    );
    expect(legacyMemoryRedirectTarget('/learn/memory/city/rooms/two-sum')).toBe(
      '/learn/memory/rooms/two-sum',
    );
    expect(legacyMemoryRedirectTarget('/learn/memory/city/grammar', '?section=rules')).toBe(
      '/learn/memory?section=rules&drawer=grammar',
    );
    expect(legacyMemoryRedirectTarget('/learn/rooms-studio', '?palace=algorithms-quest')).toBe(
      '/learn/memory/worlds?world=algorithms-quest',
    );
    expect(legacyMemoryRedirectTarget('/learn/memory/palaces')).toBe(
      '/learn/memory/worlds?kind=2d',
    );
    expect(legacyMemoryRedirectTarget('/learn/memory/palaces/play/arrayCity')).toBe(
      '/learn/memory/worlds/arrayCity?kind=2d',
    );
    expect(legacyMemoryRedirectTarget('/learn/memory-rooms', '', '#p/two-sum')).toBe(
      '/learn/memory/rooms#p/two-sum',
    );
    expect(legacyMemoryRedirectTarget('/learn/scenes', '', '#p/two-sum')).toBe(
      '/learn/memory/rooms#p/two-sum',
    );
    expect(legacyMemoryRedirectTarget('/learn/mind-maps')).toBe('/learn/memory/recall');
    expect(legacyMemoryRedirectTarget('/learn/mind-maps/graphs')).toBe(
      '/learn/memory/recall/graphs',
    );
    expect(legacyMemoryRedirectTarget('/learn/memory-alphabet', '', '#spell')).toBe(
      '/learn/memory/recall?view=alphabet#spell',
    );
    expect(legacyMemoryRedirectTarget('/learn/memory-alphabet', '', '#room')).toBe(
      '/learn/memory/recall?view=alphabet',
    );
    expect(legacyMemoryRedirectTarget('/learn/problems')).toBe('/learn/memory/rooms');
    expect(
      legacyMemoryRedirectTarget('/learn/problems/two-sum-sorted', '', '', (slug) => ({
        itemId: slug,
        hasRoom: true,
      })),
    ).toBe('/learn/memory/rooms#p/two-sum-sorted');
    expect(
      legacyMemoryRedirectTarget('/learn/problems/plain-statement', '', '', (slug) => ({
        itemId: slug,
        hasRoom: false,
      })),
    ).toBe('/learn/studio?item=plain-statement&focus=problem');
    expect(legacyMemoryRedirectTarget('/big-o-atlas')).toBe('/learn/memory/recall');
    expect(legacyMemoryRedirectTarget('/showcase')).toBe('/learn/memory/rooms');
  });
});
