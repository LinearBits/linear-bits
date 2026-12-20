/** "Resets in ~5h" inside a day, otherwise "Resets Dec 24"; null without a usable date. */
export function formatResetDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const diffMs = d.getTime() - Date.now();
  if (diffMs > 0 && diffMs < 24 * 60 * 60 * 1000) {
    const hrs = Math.max(1, Math.ceil(diffMs / (60 * 60 * 1000)));
    return `Resets in ~${hrs}h`;
  }
  return `Resets ${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
}
