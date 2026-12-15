export type PerfLabBuild =
  | {
      ok: true;
      source: string;
      stdin: string;
      entrypoint: string;
      /** Names of the parameters that grow with n. */
      scaled: readonly string[];
    }
  | {
      ok: false;
      /** Learner-facing, one sentence. */
      reason: string;
    };

export interface PerfSample {
  n: number;
  /**
   * Nanoseconds per call at this size: the fastest batch mean of at least 1 ms
   * (20 ms in the browser, whose clock is coarse; the first, cold call
   * excluded), else the mean of the warm calls.
   */
  ns: number;
  reps: number;
}

type PerfLabStop = 'budget' | 'cap' | 'error' | 'missing';

export interface PerfLabOutput {
  samples: PerfSample[];
  /** `missing` = no end marker (the run was killed or timed out). */
  stop: PerfLabStop;
  error?: string;
  /** stdout with every lab marker (and the line break it ended with) removed. */
  cleanStdout: string;
}

export interface GrowthFit {
  /** e.g. 'O(n log n)' — readable by parseGrowth in lib/codeanalysis/growth. */
  label: string;
  confidence: 'high' | 'medium' | 'low';
  /** Samples used for the fit. */
  usable: number;
}
