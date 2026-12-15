import { describe, expect, it } from 'vitest';
import { parseMobileHash } from './mobileRoute';

describe('parseMobileHash quest routes', () => {
  it('parses quest picker', () => {
    expect(parseMobileHash('#quest', '/learn/mobile')).toEqual({ quest: true });
  });

  it('parses quest session topic', () => {
    expect(parseMobileHash('#quest/graphs', '/learn/mobile')).toEqual({
      quest: true,
      questTopicId: 'graphs',
    });
  });

  it('opens legacy links that used the synthetic catalog topic id', () => {
    expect(parseMobileHash('#quest/binary-search-pattern-quest-topic', '/learn/mobile')).toEqual({
      quest: true,
      questTopicId: 'binary-search',
    });
  });

  it('still parses track routes', () => {
    expect(parseMobileHash('#track/algorithms/category/graphs', '/learn/mobile')).toEqual({
      trackId: 'algorithms',
      categoryId: 'graphs',
    });
  });
});
