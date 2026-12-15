/** A countdown or elapsed time as `m:ss` (`90` → `1:30`): digits only, so it reads the same in every locale. */
export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
