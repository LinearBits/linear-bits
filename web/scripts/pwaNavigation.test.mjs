import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  isIsolatedCoreSpaNavigation,
  isPwaHashedMedia,
  isPwaLazyAsset,
  isPwaPublicMedia,
  isPwaSpaNavigation,
} from './pwaNavigation.mts';

function receivesAppShell(url) {
  return isPwaSpaNavigation({
    request: { mode: 'navigate' },
    url: new URL(url, 'https://linearbits.com'),
  });
}

describe('PWA navigation offline fallback', () => {
  it('keeps book downloads and their metadata out of the application shell', () => {
    for (const path of [
      '/downloads/memory-language-book.pdf',
      '/downloads/memory-language-book.pdf?version=v2.5',
      '/downloads/memory-language-book-cover.webp',
      '/downloads/memory-language-book.json',
      '/downloads/missing-book.pdf',
    ]) {
      assert.equal(receivesAppShell(path), false, path);
    }
  });

  it('preserves offline navigation for the landing and interactive Memory System hub', () => {
    for (const path of [
      '/',
      '/?source=book',
      '/learn/memory',
      '/learn/memory/grammar/read-between-the-clues',
      '/learn/memory/rooms#p/two-sum-sorted',
      '/?ref=news.ycombinator.com',
      '/pricing?utm_source=x.com',
    ]) {
      assert.equal(receivesAppShell(path), true, path);
    }
  });

  it('keeps existing assets, admin, and service endpoints outside the shell', () => {
    for (const path of [
      '/assets/missing.js',
      '/assets?probe=1',
      '/api/progress',
      '/api?probe=1',
      '/downloads?from=book',
      '/catalog/problems/diagram.svg',
      '/fonts/inter.woff2',
      '/erp-apps/catalog.json',
      '/admin?tab=content',
      '/admin/content',
      '/healthz',
      '/healthz/',
      '/readyz?check=1',
      '/robots.txt',
      '/robots.txt?v=2',
    ]) {
      assert.equal(receivesAppShell(path), false, path);
    }
  });

  it('handles only document navigations and excludes isolated ERP/Jobs mounts', () => {
    assert.equal(
      isPwaSpaNavigation({ request: { mode: 'no-cors' }, url: new URL('https://linearbits.com/') }),
      false,
    );
    assert.equal(receivesAppShell('/erp'), false);
    assert.equal(receivesAppShell('/erp/finance'), false);
    assert.equal(receivesAppShell('/jobs'), false);
    assert.equal(receivesAppShell('/jobs/tracker'), false);
    assert.equal(
      isIsolatedCoreSpaNavigation({
        request: { mode: 'navigate' },
        url: new URL('/learn/memory', 'https://linearbits.com'),
      }),
      false,
    );
    for (const isolatedPath of [
      '/learn',
      '/courses/algorithms',
      '/workspace',
      '/dojo',
      '/experiments/trees',
      '/articles',
      '/games',
      '/erp/finance',
      '/accept-invite/tok-123',
      '/jobs',
      '/r/abc',
      '/__runner/py',
    ]) {
      assert.equal(
        isIsolatedCoreSpaNavigation({
          request: { mode: 'navigate' },
          url: new URL(isolatedPath, 'https://linearbits.com'),
        }),
        false,
        `isolatedPath=${isolatedPath}`,
      );
    }
    for (const corePath of ['/', '/pricing', '/interviews', '/profile', '/ext']) {
      assert.equal(
        isIsolatedCoreSpaNavigation({
          request: { mode: 'navigate' },
          url: new URL(corePath, 'https://linearbits.com'),
        }),
        true,
        `corePath=${corePath}`,
      );
    }
  });
});

describe('PWA public media cache', () => {
  const cached = (url, sameOrigin = true) =>
    isPwaPublicMedia({ url: new URL(url, 'https://linearbits.com'), sameOrigin });

  it('keeps same-origin chrome images and fonts', () => {
    for (const path of ['/logo.svg', '/favicon.png', '/fonts/inter.woff2', '/og/home.webp']) {
      assert.equal(cached(path), true, path);
    }
  });

  it('never stores access-checked API images such as YouTube Studio screenshots', () => {
    for (const path of [
      '/api/admin/youtube/studio/assets/problems/three-sum/01-studio-overview.jpg',
      '/api/media/scene.png',
      '/api/x.svg',
    ]) {
      assert.equal(cached(path), false, path);
    }
  });

  it('ignores other origins, query-string spoofs, and non-media files', () => {
    assert.equal(cached('https://cdn.example.com/logo.png', false), false);
    assert.equal(cached('/logo.png?v=2'), false);
    assert.equal(cached('/api/private?x=.png'), false);
    assert.equal(cached('/dashboard?redirect=/logo.png'), false);
    assert.equal(cached('/app.js'), false);
    assert.equal(
      isPwaLazyAsset({
        url: new URL('/api/proxy/assets/app.js', 'https://linearbits.com'),
        sameOrigin: true,
      }),
      false,
    );
    assert.equal(
      isPwaLazyAsset({
        url: new URL('/assets/app-1234.js', 'https://linearbits.com'),
        sameOrigin: true,
      }),
      true,
    );
    assert.equal(
      isPwaHashedMedia({
        url: new URL('/api/assets/pic-A1b2C3d4.png', 'https://linearbits.com'),
        sameOrigin: true,
      }),
      false,
    );
  });
});
