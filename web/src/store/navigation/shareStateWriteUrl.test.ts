// @vitest-environment happy-dom

import { describe, expect, it } from 'vitest';
import { writeShareToUrl } from './shareState';

describe('writeShareToUrl page target', () => {
  it('relocates a replacing write to the workspace when a page is named', () => {
    window.history.replaceState(null, '', '/learn?page=dashboard&theme=dark');

    // The guest bounce off /learn: it replaces (so Back does not loop) but is
    // still a relocation to the Library, not an in-place sync of /learn.
    writeShareToUrl({ page: 'gallery' }, { replace: true, page: 'workspace' });

    expect(window.location.pathname).toBe('/learn/studio');
    expect(window.location.search).toContain('page=gallery');
  });

  it('keeps an unnamed in-place replace on the page it is syncing', () => {
    window.history.replaceState(null, '', '/learn?theme=dark');

    writeShareToUrl({ page: 'dashboard' }, { replace: true });

    expect(window.location.pathname).toBe('/learn');
  });

  it('drops a library problem peek when returning to the gallery overview', () => {
    window.history.replaceState(
      null,
      '',
      '/learn/studio?page=gallery&track=data-structures&category=linked-lists#p/linked-list-cycle',
    );

    writeShareToUrl(
      { page: 'gallery' },
      { replace: true, page: 'workspace', clearGalleryProblemHash: true },
    );

    expect(window.location.pathname).toBe('/learn/studio');
    expect(window.location.search).toBe('?page=gallery');
    expect(window.location.hash).toBe('');
  });

  it('preserves view=grouped and gallery filters across in-place theme rewrites', () => {
    window.history.replaceState(
      null,
      '',
      '/learn/studio?page=gallery&view=grouped&blind=1&sheet=blind-75',
    );

    writeShareToUrl({ page: 'gallery', theme: 'light' }, { replace: true });

    expect(window.location.pathname).toBe('/learn/studio');
    expect(window.location.search).toContain('view=grouped');
    expect(window.location.search).toContain('blind=1');
    expect(window.location.search).toContain('sheet=blind-75');
    expect(window.location.search).toContain('theme=light');
  });
});
