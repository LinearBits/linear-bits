import { existsSync } from 'node:fs';
import path from 'node:path';

export function preloadImageUrl(value, publicAppUrl, publicDir) {
  const url = new URL(value, publicAppUrl);
  const bundledSiteAsset =
    (url.hostname === 'linearbits.com' || url.hostname === 'www.linearbits.com') &&
    (url.pathname.startsWith('/assets/') ||
      url.pathname.startsWith('/catalog/memory-scenes/problems/')) &&
    existsSync(path.resolve(publicDir, `.${url.pathname}`));
  return url.origin === new URL(publicAppUrl).origin || bundledSiteAsset
    ? `${url.pathname}${url.search}`
    : url.hostname === 'assets.linearbits.com' && url.pathname.startsWith('/catalog/')
      ? `${url.pathname}${url.search}`
      : url.href;
}
