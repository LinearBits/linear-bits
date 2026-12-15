import index from './catalog-image-variants.json';
import { assetsBaseUrl, sameOriginCatalogUrl } from './catalog-url';

type VariantSize = [number, string];
type VariantRow = [number, VariantSize[]];
const variants = index.assets as unknown as Record<string, VariantRow>;

/** The prebuilt WebP sizes of a catalog preview PNG, ascending, while variants are on. */
function variantsOf(src: string): { hash: string; sizes: VariantSize[] } | undefined {
  if (import.meta.env.VITE_CATALOG_IMAGE_VARIANTS !== 'true') return undefined;
  const path = sameOriginCatalogUrl(src);
  const match = /^\/catalog\/memory-room-previews\/[^/?#]+\.([a-f0-9]{12})\.png$/.exec(path);
  if (!match?.[1]) return undefined;
  const sizes = variants[match[1]]?.[1];
  return sizes?.length ? { hash: match[1], sizes } : undefined;
}

function variantUrl(hash: string, [width, variantHash]: VariantSize): string {
  return `${assetsBaseUrl()}/catalog/image-variants/${hash}.w${width}.${variantHash}.webp`;
}

export function catalogImageSrcSet(src: string): string | undefined {
  const found = variantsOf(src);
  return found?.sizes.map((size) => `${variantUrl(found.hash, size)} ${size[0]}w`).join(', ');
}

/**
 * The WebP a preview shows by default: the widest prebuilt size not wider than
 * `width` (800px), so an `<img>` that ignores srcset never downloads the
 * multi-megabyte PNG. Undefined while variants are off or for other images;
 * callers keep the PNG as the fallback when the WebP fails.
 */
export function catalogImagePreviewSrc(src: string, width = 800): string | undefined {
  const found = variantsOf(src);
  if (!found) return undefined;
  const fit = found.sizes.filter(([size]) => size <= width).at(-1) ?? found.sizes[0]!;
  return variantUrl(found.hash, fit);
}
