/**
 * Whole-percent completion that only reads 100 when the work is done.
 *
 * `Math.round` showed 380/381 (or a 99.6% average) as "100%" next to a count
 * or a locked award that said otherwise. Flooring keeps "100%" for complete
 * and caps everything short of it at 99.
 */
export function completionPercent(done: number, total: number): number {
  if (!Number.isFinite(done) || !Number.isFinite(total) || total <= 0 || done <= 0) return 0;
  if (done >= total) return 100;
  return Math.min(99, Math.floor((done / total) * 100));
}
