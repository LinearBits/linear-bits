import { ASSETS_PROD_BASE } from '@linearbits/shared/assets/config';
import { memoryRoomPlateSrcSet } from '@/lib/memory/memoryRoomPlate';
import { hasOwn } from '@/lib/runtime/hasOwn';

export type PublicProblemPreviewAsset = Readonly<{
  imageUrl: string;
  imageWidth: number;
  imageHeight: number;
}>;

const ASSETS: Readonly<Record<string, PublicProblemPreviewAsset>> = Object.freeze({
  'two-sum-sorted': {
    imageUrl:
      '/catalog/memory-scenes/problems/arrays/two-sum-sorted/alternate/visual-cue-edit-1.91e792979d78.webp',
    imageWidth: 1376,
    imageHeight: 768,
  },
  'valid-palindrome-core': {
    imageUrl: '/catalog/memory-scenes/problems/strings/valid-palindrome/extended.c59b5239d0cc.webp',
    imageWidth: 1376,
    imageHeight: 768,
  },
  'frequency-counts-core': {
    imageUrl:
      '/catalog/memory-scenes/problems/hash-maps/build-frequency-table/extended.7c10b86d182a.webp',
    imageWidth: 1376,
    imageHeight: 768,
  },
  'reverse-linked-list': {
    imageUrl:
      '/catalog/memory-scenes/problems/linked-lists/reverse-linked-list/alternate/v2.5-review.9f828928c406.webp',
    imageWidth: 1376,
    imageHeight: 768,
  },
  'validate-parentheses-core': {
    imageUrl:
      '/catalog/memory-scenes/problems/stacks-queues/validate-parentheses/extended.93b8d267b371.webp',
    imageWidth: 1376,
    imageHeight: 768,
  },
  'tree-traversals': {
    imageUrl:
      '/catalog/memory-scenes/problems/trees/tree-traversals/alternate/visual-cue-v2.6.07ed2afa8edb.webp',
    imageWidth: 1376,
    imageHeight: 768,
  },
  'trie-methods-core': {
    imageUrl: '/catalog/memory-scenes/problems/tries/trie-methods-core/extended.91ab7d53acd4.webp',
    imageWidth: 1376,
    imageHeight: 768,
  },
  'heap-operations': {
    imageUrl: '/catalog/memory-scenes/problems/heaps/heap-operations/extended.2c499e58a331.webp',
    imageWidth: 1376,
    imageHeight: 768,
  },
  'sorted-matrix-search-core': {
    imageUrl:
      '/catalog/memory-scenes/problems/matrices/search-a-sorted-matrix/extended.0483a61688e0.webp',
    imageWidth: 1376,
    imageHeight: 768,
  },
  'department-salaries-core': {
    imageUrl:
      '/catalog/memory-scenes/problems/database/department-top-three-salaries/extended.acb81d0b0675.webp',
    imageWidth: 1376,
    imageHeight: 768,
  },
  subsets: {
    imageUrl: '/catalog/memory-scenes/problems/backtracking/subsets/extended.dd4049fae6cb.webp',
    imageWidth: 1376,
    imageHeight: 768,
  },
  'number-of-islands': {
    imageUrl: '/catalog/memory-scenes/problems/graphs/number-of-islands/extended.b9bf195e6522.webp',
    imageWidth: 1376,
    imageHeight: 768,
  },
  'topological-sort': {
    imageUrl: '/catalog/memory-scenes/problems/graphs/topological-sort/extended.19fab3f2b69b.webp',
    imageWidth: 1376,
    imageHeight: 768,
  },
  'binary-search': {
    imageUrl:
      '/catalog/memory-scenes/problems/binary-search/binary-search/alternate/visual-cue-v2.6.c185d903044f.webp',
    imageWidth: 1376,
    imageHeight: 768,
  },
  'climbing-stairs': {
    imageUrl:
      '/catalog/memory-scenes/problems/dynamic-programming/climbing-stairs/visual-cue.2f8ba093b20f.webp',
    imageWidth: 1376,
    imageHeight: 768,
  },
  'edit-distance': {
    imageUrl:
      '/catalog/memory-scenes/problems/dynamic-programming/edit-distance/visual-cue.f2387a56d335.webp',
    imageWidth: 1376,
    imageHeight: 768,
  },
  'interval-scheduling': {
    imageUrl:
      '/catalog/memory-scenes/problems/greedy/interval-scheduling/extended.1fc906b15023.webp',
    imageWidth: 1376,
    imageHeight: 768,
  },
  'minimum-window-substring-core': {
    imageUrl:
      '/catalog/memory-scenes/problems/sliding-window/minimum-window-substring/extended.0c1c59687a95.webp',
    imageWidth: 1376,
    imageHeight: 768,
  },
  'three-sum-core': {
    imageUrl: '/catalog/memory-scenes/problems/sorting/three-sum-core/visual-cue.0069581e5da4.webp',
    imageWidth: 1376,
    imageHeight: 768,
  },
  'merge-intervals-core': {
    imageUrl:
      '/catalog/memory-scenes/problems/intervals/merge-intervals/extended.f956935f7001.webp',
    imageWidth: 1376,
    imageHeight: 768,
  },
  'subarray-sum-k-core': {
    imageUrl:
      '/catalog/memory-scenes/problems/prefix-sum/subarray-sum-equals-k/extended.67e4c75d7041.webp',
    imageWidth: 1376,
    imageHeight: 768,
  },
  'powx-n-core': {
    imageUrl: '/catalog/memory-scenes/problems/math/pow-x-n/extended.36b06952c58b.webp',
    imageWidth: 1376,
    imageHeight: 768,
  },
  'file-line-iterator-core': {
    imageUrl:
      '/catalog/memory-scenes/problems/streams-io/file-line-iterator/extended.880499919913.webp',
    imageWidth: 1376,
    imageHeight: 768,
  },
  'lru-cache-core': {
    imageUrl: '/catalog/memory-scenes/problems/design/lru-cache/visual-cue.02081ed6f350.webp',
    imageWidth: 1376,
    imageHeight: 768,
  },
  // The registry-selected parent plate (problem-room-selections.json).
  'prep-arrays-two-sum': {
    imageUrl: '/catalog/memory-scenes/problems/arrays/two-sum.43110160036f.webp',
    imageWidth: 1376,
    imageHeight: 768,
  },
});

export function publicProblemPreviewAsset(itemId: string): PublicProblemPreviewAsset | null {
  return hasOwn(ASSETS, itemId) ? (ASSETS[itemId] ?? null) : null;
}

export function publicProblemRoomImageUrl(itemId: string, imageUrl: string): string {
  const approved = publicProblemPreviewAsset(itemId);
  if (!approved) return imageUrl;
  const normalized = imageUrl.startsWith(`${ASSETS_PROD_BASE}/`)
    ? imageUrl.slice(ASSETS_PROD_BASE.length)
    : imageUrl;
  if (
    normalized !== approved.imageUrl ||
    !normalized.startsWith('/catalog/memory-scenes/problems/')
  ) {
    return imageUrl;
  }
  return normalized;
}

export const PUBLIC_PROBLEM_ROOM_IMAGE_SIZES = '(max-width: 720px) calc(100vw - 18px), 1024px';

export function publicProblemRoomImageSrcSet(itemId: string, imageUrl: string): string | undefined {
  const approved = publicProblemPreviewAsset(itemId);
  const full = publicProblemRoomImageUrl(itemId, imageUrl);
  if (
    !approved ||
    full !== approved.imageUrl ||
    !full.startsWith('/catalog/memory-scenes/problems/')
  ) {
    return undefined;
  }
  return memoryRoomPlateSrcSet(full);
}
