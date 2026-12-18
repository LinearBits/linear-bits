import { CATALOG_IMAGE_SAMPLE } from '../../../../../scripts/assets/catalog-runtime.mjs';

export const step = {
  id: 'asset-runtime',
  label: 'local catalog image delivery and browser decode',
  needs: [],
  async run(ctx) {
    await verifyCatalogRuntime(ctx);
    return 'catalog image decoded without production fallback';
  },
};

async function verifyCatalogRuntime({ config, endpoint, request, withAuditedBrowser }) {
  const health = await request(endpoint(config.assetUrl, '/healthz'));
  if (
    health.status !== 200 ||
    health.body?.service !== 'assets-cdn-local' ||
    health.body?.productionFallback !== false ||
    health.body?.fixtureMode !== true ||
    health.body?.proxy !== null
  ) {
    throw new Error(`local catalog fixture is unavailable (HTTP ${health.status})`);
  }

  const imageUrl = endpoint(config.assetUrl, `/catalog/${CATALOG_IMAGE_SAMPLE.key}`).href;
  await withAuditedBrowser(async (browser) => {
    await browser.navigate(config.appUrl.href, config.timeoutMs);
    const result = await browser.evaluate(`(async () => {
      try {
        const response = await fetch(${JSON.stringify(imageUrl)}, { cache: 'no-store' });
        if (!response.ok) return { ok: false, error: 'HTTP ' + response.status };
        if (!response.headers.get('content-type')?.includes('image/webp')) {
          return { ok: false, error: 'wrong image content type' };
        }
        const bitmap = await createImageBitmap(await response.blob());
        const ok = bitmap.width > 0 && bitmap.height > 0;
        bitmap.close();
        return { ok, error: ok ? null : 'empty decoded image' };
      } catch (error) {
        return { ok: false, error: String(error) };
      }
    })()`);
    if (!result?.ok) {
      throw new Error(
        `browser could not decode the local catalog image: ${result?.error ?? 'unknown error'}`,
      );
    }
  });
}
