/** Narrower derivatives sit next to the explicitly bundled problem plates. */
import { sameOriginCatalogUrl } from '@linearbits/shared/assets/catalog-url';
import {
  catalogImagePreviewSrc,
  catalogImageSrcSet,
} from '@linearbits/shared/assets/catalog-image-variants';

const LEARN_PROBLEM_PLATES = '/catalog/memory-scenes/problems/';

/**
 * The 800px files that actually sit in `public/catalog`. Every other extended
 * plate lives only as the full image on the assets host, so a guessed
 * `.w800.webp` URL 404s (and local Vite used to answer it with the app HTML).
 * `memoryRoomPlate.test.ts` checks this list against that directory.
 */
const SHIPPED_PLATE_DERIVATIVES = new Set([
  '/catalog/memory-scenes/problems/arrays/two-sum.43110160036f.w800.webp',
  '/catalog/memory-scenes/problems/arrays/two-sum-sorted/alternate/visual-cue-edit-1.91e792979d78.w800.webp',
  '/catalog/memory-scenes/problems/backtracking/subsets/extended.dd4049fae6cb.w800.webp',
  '/catalog/memory-scenes/problems/binary-search/binary-search/alternate/visual-cue-v2.6.c185d903044f.w800.webp',
  '/catalog/memory-scenes/problems/database/department-top-three-salaries/extended.acb81d0b0675.w800.webp',
  '/catalog/memory-scenes/problems/design/lru-cache/visual-cue.02081ed6f350.w800.webp',
  '/catalog/memory-scenes/problems/dynamic-programming/climbing-stairs/visual-cue.2f8ba093b20f.w800.webp',
  '/catalog/memory-scenes/problems/dynamic-programming/edit-distance/visual-cue.f2387a56d335.w800.webp',
  '/catalog/memory-scenes/problems/graphs/number-of-islands/extended.b9bf195e6522.w800.webp',
  '/catalog/memory-scenes/problems/graphs/topological-sort/extended.19fab3f2b69b.w800.webp',
  '/catalog/memory-scenes/problems/greedy/interval-scheduling/extended.1fc906b15023.w800.webp',
  '/catalog/memory-scenes/problems/hash-maps/build-frequency-table/extended.7c10b86d182a.w800.webp',
  '/catalog/memory-scenes/problems/heaps/heap-operations/extended.2c499e58a331.w800.webp',
  '/catalog/memory-scenes/problems/intervals/merge-intervals/extended.f956935f7001.w800.webp',
  '/catalog/memory-scenes/problems/linked-lists/reverse-linked-list/alternate/v2.5-review.9f828928c406.w800.webp',
  '/catalog/memory-scenes/problems/math/pow-x-n/extended.36b06952c58b.w800.webp',
  '/catalog/memory-scenes/problems/matrices/search-a-sorted-matrix/extended.0483a61688e0.w800.webp',
  '/catalog/memory-scenes/problems/prefix-sum/subarray-sum-equals-k/extended.67e4c75d7041.w800.webp',
  '/catalog/memory-scenes/problems/sliding-window/minimum-window-substring/extended.0c1c59687a95.w800.webp',
  '/catalog/memory-scenes/problems/sorting/three-sum-core/visual-cue.0069581e5da4.w800.webp',
  '/catalog/memory-scenes/problems/stacks-queues/validate-parentheses/extended.93b8d267b371.w800.webp',
  '/catalog/memory-scenes/problems/streams-io/file-line-iterator/extended.880499919913.w800.webp',
  '/catalog/memory-scenes/problems/strings/valid-palindrome/extended.c59b5239d0cc.w800.webp',
  '/catalog/memory-scenes/problems/trees/tree-traversals/alternate/visual-cue-v2.6.07ed2afa8edb.w800.webp',
  '/catalog/memory-scenes/problems/tries/trie-methods-core/extended.91ab7d53acd4.w800.webp',
]);

export function shippedPlateDerivativePaths(): readonly string[] {
  return [...SHIPPED_PLATE_DERIVATIVES];
}

/**
 * Only explicitly bundled plates have 800px derivatives, so guessing a
 * `.w800.webp` URL for another catalog painting 404s.
 */
function memoryRoomPlateWidthVariant(src: string): string | null {
  const path = sameOriginCatalogUrl(src);
  const sameOrigin =
    path.startsWith(LEARN_PROBLEM_PLATES) && /\.[a-f0-9]{12}\.webp$/i.test(path) ? path : null;
  if (!sameOrigin) return null;
  const variant = sameOrigin.replace(/\.webp$/i, '.w800.webp');
  return SHIPPED_PLATE_DERIVATIVES.has(variant) ? variant : null;
}

export function memoryRoomPlateSrcSet(url: string | null | undefined): string | undefined {
  const src = url?.trim() ?? '';
  const catalogVariants = catalogImageSrcSet(src);
  if (catalogVariants) return catalogVariants;
  if (!src || !/\.webp$/i.test(src) || /\.w\d+\.webp$/i.test(src)) return undefined;
  const variant = memoryRoomPlateWidthVariant(src);
  if (!variant) return undefined;
  return `${variant} 800w, ${sameOriginCatalogUrl(src)} 1376w`;
}

export function memoryRoomPlateThumb(url: string | null | undefined): string | null {
  const src = url?.trim() ?? '';
  if (!src) return null;
  const preview = catalogImagePreviewSrc(src);
  if (preview) return preview;
  const path = sameOriginCatalogUrl(src);
  if (!/\.webp$/i.test(path) || /\.w\d+\.webp$/i.test(path)) return path;
  return memoryRoomPlateWidthVariant(path) ?? path;
}

export function memoryRoomPlateSrcAttrs(
  url: string | null | undefined,
  sizes: string,
): { srcSet: string; sizes: string } | undefined {
  const srcSet = memoryRoomPlateSrcSet(url);
  return srcSet ? { srcSet, sizes } : undefined;
}

export type MemoryRoomPlateImgAttrs = Readonly<{ src: string; srcSet?: string; sizes?: string }>;

/**
 * `<img>` attributes for a plate: the 800px WebP as `src` while catalog
 * variants are on, with the srcset beside it. When it fails, show the plate's
 * own file (`{ src: url }`) before giving up: see `memoryRoomPlateFallsBack`.
 */
export function memoryRoomPlateImgAttrs(
  url: string | null | undefined,
  sizes: string,
): MemoryRoomPlateImgAttrs | undefined {
  const src = url?.trim() ?? '';
  if (!src) return undefined;
  return {
    src: catalogImagePreviewSrc(src) ?? src,
    ...(memoryRoomPlateSrcAttrs(src, sizes) ?? {}),
  };
}

/** True when a failed plate load has the original file left to try. */
export function memoryRoomPlateFallsBack(
  attrs: MemoryRoomPlateImgAttrs | undefined,
  url: string | null | undefined,
): boolean {
  return Boolean(attrs && (attrs.srcSet || attrs.src !== url?.trim()));
}
