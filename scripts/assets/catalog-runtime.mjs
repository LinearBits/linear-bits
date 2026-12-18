import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const manifest = JSON.parse(
  readFileSync(
    new URL(
      '../../node_modules/@linearbits/shared/dist/assets/catalog-manifest.json',
      import.meta.url,
    ),
    'utf8',
  ),
);
const sample = manifest.assets['memory-scenes/algorithms-house/binary-search.webp'];

if (!sample?.key || !sample?.sha256 || !Number.isSafeInteger(sample?.bytes)) {
  throw new Error('Catalog manifest is missing the binary-search image');
}

export const CATALOG_IMAGE_SAMPLE = Object.freeze({
  key: sample.key,
  sha256: sample.sha256,
  bytes: sample.bytes,
});

export async function verifyCatalogImage(
  baseUrl,
  { timeoutMs = 8_000, allowFixture = false, sample: image = CATALOG_IMAGE_SAMPLE, headers } = {},
) {
  const response = await fetch(new URL(`/catalog/${image.key}`, baseUrl), {
    headers,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`catalog image returned HTTP ${response.status}`);
  if (!response.headers.get('content-type')?.includes('image/webp')) {
    throw new Error('catalog image has the wrong content type');
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  if (
    bytes.length < 12 ||
    bytes.toString('ascii', 0, 4) !== 'RIFF' ||
    bytes.toString('ascii', 8, 12) !== 'WEBP'
  ) {
    throw new Error('catalog image has no WebP header');
  }
  const fixture = response.headers.get('x-assets-proxy') === 'fixture';
  if (fixture && !allowFixture) {
    throw new Error('catalog image came from a fixture outside an isolated audit');
  }
  if (
    !fixture &&
    (bytes.length !== image.bytes ||
      createHash('sha256').update(bytes).digest('hex') !== image.sha256)
  ) {
    throw new Error('catalog image does not match the committed manifest');
  }
  return fixture ? 'fixture' : 'manifest match';
}
