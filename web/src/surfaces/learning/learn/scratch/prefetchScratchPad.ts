/**
 * Warm the My Scratch pad chunks. A leaf module on purpose: the hub-chunk
 * warmer file dynamically imports the dashboard and plans graphs, and both of
 * those render surfaces that want THIS warm (DashboardBoard's panel,
 * PlanStudyTools / ScratchPadCard) — importing it from there closed a
 * prefetch → page → surface → prefetch cycle.
 *
 * The route chunk is a thin shell around a second lazy body, so both are
 * warmed — a page-only warm still left the body a cold network hop away. The
 * page's module scope also kicks off learn-studio.css, the real payoff when
 * hovering from the standalone plans hub. The `.catch` eviction is
 * load-bearing: a failed speculative fetch must not poison the later real
 * navigation.
 */
type ScratchPadMod = typeof import('./ScratchPadPage');

let scratchPromise: Promise<ScratchPadMod> | undefined;

export function prefetchScratchPad() {
  if (!scratchPromise) {
    scratchPromise = Promise.all([import('./ScratchPadPage'), import('./ScratchPadContent')]).then(
      ([page]) => page,
    );
    scratchPromise.catch(() => {
      scratchPromise = undefined;
    });
  }
  return scratchPromise;
}
