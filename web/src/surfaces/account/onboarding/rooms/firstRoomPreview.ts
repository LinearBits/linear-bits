/**
 * The painting the first room's memory room draws (the rod rack and caliper),
 * hung by the landing hero. Local WebPs, not catalog objects, so
 * index.html can preload the LCP image with no CDN hop. A 16:9 crop of
 * `public/assets/memory-scene-previews/arrays-two-sum-sorted-depth-v8-rug-2026-10-29.png`
 * (rows 64–928): the plates sit in 16:9 frames, so hotspot percentages are
 * percentages of this file.
 */
export const FIRST_ROOM_PLATE = {
  src: '/assets/landing/two-sum-sorted-room-1536.webp',
  mobileSrc: '/assets/landing/two-sum-sorted-room-800.webp',
  mobileAvifSrc: '/assets/landing/two-sum-sorted-room-800.avif',
  width: 1536,
  height: 864,
} as const;
