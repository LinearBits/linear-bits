/**
 * The performance signal shown under a suite result.
 *
 * There is exactly one number this client can honestly measure: the wall time
 * from issuing the run request to parsing the response. That is not execution
 * time — it also contains the proxy hop, sandbox queueing and (for compiled
 * languages) the compile. So the note says what it measured, and only claims
 * "close to the limit" in the direction where the measurement is conservative:
 * because it over-counts, a run that looks fine really is fine.
 */
import { PISTON_EXECUTION_LIMITS } from '@/lib/run/pistonRunner';
import { isHiddenCase, type SuiteReport } from './runStudioShared';
import { countLabel } from '@/lib/utils/plural';

/** Fraction of the sandbox's run cap above which the suite is worth flagging. */
const NEAR_LIMIT_RATIO = 0.6;

export interface SuitePerformanceNote {
  level: 'measured' | 'near-limit';
  message: string;
}

function formatMs(ms: number): string {
  return `${Math.round(ms).toLocaleString('en-US')} ms`;
}

/**
 * A note about how long the suite took, or null when there is nothing measured
 * yet (no cases, or every case failed to build and never reached the sandbox).
 */
export function suitePerformanceNote(report: SuiteReport | null): SuitePerformanceNote | null {
  if (!report || report.cases.length === 0 || report.durationMs <= 0) return null;
  const cap = PISTON_EXECUTION_LIMITS.runTimeoutMs;
  let measured = report.durationMs;
  if (report.measurement !== 'suite-total') {
    let max = 0;
    for (const item of report.cases) {
      if (item.result.timeMs > max) max = item.result.timeMs;
    }
    measured = max;
  }
  const scope =
    report.measurement === 'suite-total'
      ? `All ${countLabel(report.cases.length, 'case')} ran as one program`
      : 'The slowest case ran';
  const basis = `${formatMs(measured)} end to end (request to response — compile and network included, so this over-counts your algorithm).`;
  if (measured >= cap * NEAR_LIMIT_RATIO) {
    // Most problems have no held-out case yet; naming one that does not exist
    // would be the same invented signal this note was written to replace.
    const consequence = report.cases.some((item) => isHiddenCase(item.testCase))
      ? 'so a slower-than-required solution will start failing the held-out large inputs.'
      : 'so a slower-than-required solution will start being killed mid-run.';
    return {
      level: 'near-limit',
      message: `${scope} in ${basis} The sandbox kills a run at ${formatMs(cap)}, ${consequence}`,
    };
  }
  return { level: 'measured', message: `${scope} in ${basis}` };
}
