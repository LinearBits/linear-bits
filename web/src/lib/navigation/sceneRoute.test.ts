/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it } from 'vitest';
import { isSceneHash, parseSceneHash, sceneHashBody, writeSceneHash } from './sceneRoute';

beforeEach(() => {
  window.history.replaceState(null, '', '/learn/scenes');
});

describe('sceneRoute', () => {
  it('parses a problem deep link on the scene route only', () => {
    expect(parseSceneHash('#p/two-sum-sorted', '/learn/scenes')).toEqual({
      problemId: 'two-sum-sorted',
    });
    expect(parseSceneHash('', '/learn/scenes')).toEqual({});
    expect(parseSceneHash('#p/two-sum-sorted', '/learn/studio')).toBeNull();
    expect(isSceneHash('#p/heap-sort', '/learn/scenes')).toBe(true);
    expect(isSceneHash('#p/heap-sort', '/learn/map')).toBe(false);
  });

  it('ignores hash bodies that are not problem targets', () => {
    expect(parseSceneHash('#g/vim/1', '/learn/scenes')).toEqual({});
    expect(parseSceneHash('#p/', '/learn/scenes')).toEqual({});
  });

  it('round-trips ids that need encoding', () => {
    expect(sceneHashBody('prep-arrays-two-sum')).toBe('p/prep-arrays-two-sum');
    expect(sceneHashBody('  ')).toBe('');
    expect(sceneHashBody(null)).toBe('');
    // Encoding survives the `/` split, so an id with separators round-trips whole.
    expect(sceneHashBody('a b/c')).toBe('p/a%20b%2Fc');
    expect(parseSceneHash(`#${sceneHashBody('a b/c')}`, '/learn/scenes')).toEqual({
      problemId: 'a b/c',
    });
  });

  it('writes the Memory House rooms route without stacking history by default', () => {
    const before = window.history.length;
    writeSceneHash('quick-sort');
    expect(window.location.pathname).toBe('/learn/memory/rooms');
    expect(decodeURIComponent(window.location.hash)).toBe('#p/quick-sort');
    expect(window.history.length).toBe(before);

    writeSceneHash(null);
    expect(window.location.hash).toBe('');
  });
});
