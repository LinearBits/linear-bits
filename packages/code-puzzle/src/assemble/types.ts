export interface AssembleGameStats {
  mistakes: number;
  /** Wall-clock time from first interaction to win. */
  ms: number;
  perfect: boolean;
}

export function createAssembleGameStats(
  startMs: number,
  endMs = Date.now(),
  mistakes = 0,
): AssembleGameStats {
  return {
    mistakes,
    ms: Math.max(0, endMs - startMs),
    perfect: mistakes === 0,
  };
}

export function assembleGameSeconds(stats: AssembleGameStats): number {
  return stats.ms / 1000;
}

export function parseAssembleBestSeconds(value: string | null): number | null {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function isBetterAssembleTime(seconds: number, best: number | null): boolean {
  return Number.isFinite(seconds) && seconds > 0 && (best === null || seconds < best);
}
