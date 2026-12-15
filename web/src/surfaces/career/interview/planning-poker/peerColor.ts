function hash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Stable hue for a teammate. Local to this folder so the games hub stays out. */
export function peerColor(peerId: string): string {
  return `hsl(${hash(peerId) % 360} 72% 44%)`;
}
