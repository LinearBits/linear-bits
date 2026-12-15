/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it } from 'vitest';
import {
  parseStudioGalleryProblemId,
  studioGalleryHashBody,
  studioGalleryShareUrl,
  subscribeStudioGalleryHash,
  writeStudioGalleryHash,
} from './studioGalleryRoute';

beforeEach(() => {
  window.history.replaceState(null, '', '/learn/studio?page=gallery&theme=light');
});

describe('studioGalleryRoute', () => {
  it('parses a problem deep link on the studio library only', () => {
    expect(parseStudioGalleryProblemId('#p/two-sum-sorted', '/learn/studio')).toBe(
      'two-sum-sorted',
    );
    expect(parseStudioGalleryProblemId('#p/two-sum-sorted', '/learn/scenes')).toBeUndefined();
    expect(parseStudioGalleryProblemId('#p/two-sum-sorted', '/learn/memory-rooms')).toBeUndefined();
    expect(parseStudioGalleryProblemId('', '/learn/studio')).toBeUndefined();
  });

  it('ignores share fragments and incomplete targets', () => {
    expect(parseStudioGalleryProblemId('#guestToken=abc', '/learn/studio')).toBeUndefined();
    expect(parseStudioGalleryProblemId('#s=legacy', '/learn/studio')).toBeUndefined();
    expect(parseStudioGalleryProblemId('#p/', '/learn/studio')).toBeUndefined();
    expect(parseStudioGalleryProblemId('#data-structures', '/learn/studio')).toBeUndefined();
  });

  it('keeps a guest token from stealing a problem id', () => {
    expect(parseStudioGalleryProblemId('#p/two-sum-sorted&guestToken=tok', '/learn/studio')).toBe(
      'two-sum-sorted',
    );
  });

  it('round-trips ids that need encoding', () => {
    expect(studioGalleryHashBody('two-sum-sorted')).toBe('p/two-sum-sorted');
    expect(studioGalleryHashBody('  ')).toBe('');
    expect(studioGalleryHashBody(null)).toBe('');
    expect(studioGalleryHashBody('a b/c')).toBe('p/a%20b%2Fc');
    expect(parseStudioGalleryProblemId(`#${studioGalleryHashBody('a b/c')}`, '/learn/studio')).toBe(
      'a b/c',
    );
  });

  it('builds a share URL that keeps gallery query and sets the problem hash', () => {
    expect(
      studioGalleryShareUrl(
        'two-sum-sorted',
        'http://127.0.0.1:55463/learn/studio?page=gallery&theme=light',
      ),
    ).toBe('http://127.0.0.1:55463/learn/studio?page=gallery&theme=light#p/two-sum-sorted');
  });

  it('writes the library hash without dropping the gallery query', () => {
    writeStudioGalleryHash('two-sum-sorted');
    expect(window.location.pathname).toBe('/learn/studio');
    expect(window.location.search).toContain('page=gallery');
    expect(decodeURIComponent(window.location.hash)).toBe('#p/two-sum-sorted');

    writeStudioGalleryHash(null);
    expect(window.location.hash).toBe('');
    expect(window.location.search).toContain('page=gallery');
  });

  it('notifies on hashchange event', () => {
    let observed: string | undefined;
    const unsub = subscribeStudioGalleryHash((id) => {
      observed = id;
    });
    window.location.hash = '#p/binary-search';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    expect(observed).toBe('binary-search');
    unsub();
  });
});
