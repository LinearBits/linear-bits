/**
 * Progress within the server-owned quadratic level ladder.
 *
 * `profiles.level` opens level n at 100·(n−1)² XP and level n + 1 at 100·n² XP.
 * The server level remains authoritative; clamping keeps the UI safe if a profile
 * reaches the client while those values are briefly out of sync.
 */
export function serverLevelProgress(xp: number, level: number): { into: number; span: number } {
  // Math.max/min pass NaN straight through, so a missing field would render "NaN XP".
  const rung = Number.isFinite(level) ? Math.max(1, Math.round(level)) : 1;
  const base = 100 * (rung - 1) ** 2;
  const span = 100 * rung ** 2 - base;
  const points = Number.isFinite(xp) ? Math.round(xp) : base;
  return { into: Math.min(span, Math.max(0, points - base)), span };
}
