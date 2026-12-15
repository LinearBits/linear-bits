/**
 * Deterministic Fisher–Yates shuffle keyed by `seed`.
 * Uses 32-bit LCG math (`Math.imul` + `>>> 0`) so JS Number precision cannot bias short lists,
 * and picks each swap from the state's high bits: the low k bits of a power-of-two LCG repeat
 * every 2^k steps, so `state % (i + 1)` tied a four-choice shuffle's last swap to its first.
 */
export function shuffleSeeded<T>(arr: readonly T[], seed: number): T[] {
  const a = arr.slice();
  let s = (Math.imul(Number.isFinite(seed) ? Math.trunc(seed) : 0, 2654435761) + 1) >>> 0;
  if (s === 0) s = 1;
  for (let i = a.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    const j = Math.floor((s / 0x1_0000_0000) * (i + 1));
    const current = a[i]!;
    a[i] = a[j]!;
    a[j] = current;
  }
  return a;
}
