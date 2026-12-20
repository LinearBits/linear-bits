/**
 * The precache limits, enforced twice: vite.config.ts fails the build early and
 * gates/pwa-budget.mjs measures the finished dist. The byte limit measures the
 * first-visit cost; the file limit catches an accidental expansion of the core graph.
 *
 * 1.55 MiB since 2026-11-11: the mobile LCP hero (two-sum-sorted-room-800.avif,
 * 35 KB, preloaded by index.html) must be precached; the shell measured 1.52 MiB
 * with it (1.48 MiB on main before the LCP work).
 */
export const MAX_PRECACHE_BYTES = 1.55 * 1024 * 1024;
export const MAX_PRECACHE_FILES = 40;
