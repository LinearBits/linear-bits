import { createContext, useContext, useRef } from 'react';
import {
  newRunNonce,
  reuseRunChargeNonce,
  runCode,
  type RunDenial,
  type RunQuotaInfo,
  type RunResult,
} from '@/lib/run';

/**
 * What a post-accept tool needs to run the learner's code on their behalf,
 * through the SAME meter and prompts as the Run button: the editor buffer, the
 * language, the problem, and the meter's pre-flight, charge and denial seams.
 * Run Studio provides it; a surface without it renders its tools inert.
 */
export interface HostedLab {
  slug: string;
  lang: string;
  readDraft: () => string;
  expectedProfileId?: string | undefined;
  /** Pre-flight for one run. False means the meter already opened its prompt. */
  allowRun: () => boolean;
  noteCharged: (balance?: number, quota?: RunQuotaInfo) => void;
  handleDenial: (denial: RunDenial) => void;
}

export const HostedLabContext = createContext<HostedLab | null>(null);

export function useHostedLab(): HostedLab | null {
  return useContext(HostedLabContext);
}

export type HostedLabRun =
  | { kind: 'ran'; result: RunResult }
  | { kind: 'denied' }
  | { kind: 'failed'; message: string };

/**
 * One metered execution with a charge key that survives a retry: a run that
 * never reached the sandbox keeps its key, so trying again does not pay twice.
 */
export function useHostedLabRunner(): (
  lab: HostedLab,
  program: { source: string; stdin: string },
  signal: AbortSignal,
) => Promise<HostedLabRun> {
  const retryNonce = useRef<string | null>(null);
  return async (lab, program, signal) => {
    const meterAttempt = retryNonce.current ?? newRunNonce();
    retryNonce.current = null;
    const result = await runCode({
      code: program.source,
      lang: lab.lang,
      stdin: program.stdin,
      signal,
      meterAttempt,
      meterProblemId: lab.slug,
      ...(lab.expectedProfileId ? { expectedProfileId: lab.expectedProfileId } : {}),
    });
    if (reuseRunChargeNonce(result)) retryNonce.current = meterAttempt;
    if (result.quota) lab.noteCharged(result.charged?.balance, result.quota);
    else if (result.charged && !result.charged.unlimited) lab.noteCharged(result.charged.balance);
    if (result.denied) {
      lab.handleDenial(result.denied);
      return { kind: 'denied' };
    }
    if (!result.ok && result.error && result.engine === 'piston' && !result.stdout) {
      return { kind: 'failed', message: result.error };
    }
    return { kind: 'ran', result };
  };
}

/**
 * The one stderr line worth showing: a Python traceback ends with the error,
 * a Java or Go trace starts with it.
 */
export function runDiagnostic(stderr: string | undefined): string | undefined {
  const lines = (stderr ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0) return undefined;
  return lines[0]!.startsWith('Traceback') ? lines[lines.length - 1] : lines[0];
}
