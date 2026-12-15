/**
 * m:ss for a beat offset in whole seconds — timeline rows, note stamps and the
 * debrief export. Floors, clamps at zero, and lets minutes run past 59.
 */
export function formatBeat(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/**
 * m:ss for every interview countdown — transport clock, agenda pacer, practice
 * HUD and timed assessment. Rounds to the nearest second instead of flooring.
 */
export function formatClock(ms: number): string {
  return formatBeat(Math.round(ms / 1000));
}
