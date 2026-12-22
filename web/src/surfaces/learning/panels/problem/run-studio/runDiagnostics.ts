import type { RunResult } from '@/lib/run';
import { remapCompilerLines } from './compilerLines';
import type { SuiteReport } from './runStudioShared';

/** Longer messages are cut in the editor; the console keeps the full text. */
const MAX_MESSAGE_LENGTH = 160;
const MAX_DIAGNOSTICS = 20;

/** `main.ts(12,5): error TS2345: message` */
const TS_DIAGNOSTIC = /^[\w$./-]+\.ts\((\d+),\d+\):\s*(?:error\s+)?(?:TS\d+:\s*)?(.+)$/;
/** `./main.go:12:2: message`, `Main.java:12: error: message` */
const FILE_DIAGNOSTIC = /^[\w$./-]+\.(?:go|java|ts|js):(\d+)(?::\d+)?:\s*(?:error:\s*)?(.+)$/;
const PYTHON_FRAME = /^\s*File "[^"]+\.py", line (\d+)/;
const PYTHON_ERROR = /^(?:\w+\.)*\w*(?:Error|Exception|Interrupt|Exit|Iteration)\b.*$/;
/** `\tat Solution.solve(Main.java:12)` and Go's `\t/tmp/main.go:12 +0x1d` */
const STACK_FRAME = /(?:\([\w$.-]+\.java:(\d+)\)|[\w$./-]+\.go:(\d+)(?:\s|$))/;
const RUNTIME_HEAD = /^(?:Exception in thread "[^"]*"\s+(.+)|panic:\s*(.+)|fatal error:\s*(.+))$/;

function clip(message: string): string {
  const text = message.trim();
  return text.length > MAX_MESSAGE_LENGTH ? `${text.slice(0, MAX_MESSAGE_LENGTH - 1)}…` : text;
}

/**
 * Errors in `text` by editor line. `text` must already be in editor coordinates
 * (`remapCompilerLines`); lines past the draft belong to the generated harness
 * and are dropped rather than pinned to code the learner did not write.
 */
export function runDiagnostics(text: string, draftLineCount: number): Map<number, string> {
  const found = new Map<number, string>();
  const add = (line: number, message: string) => {
    if (line < 1 || line > draftLineCount || found.has(line) || found.size >= MAX_DIAGNOSTICS) {
      return;
    }
    const clipped = clip(message);
    if (clipped) found.set(line, clipped);
  };

  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  let pythonLine: number | null = null;
  let runtimeMessage: string | null = null;

  for (const line of lines) {
    const compiler = TS_DIAGNOSTIC.exec(line) ?? FILE_DIAGNOSTIC.exec(line);
    if (compiler) {
      add(Number(compiler[1]), compiler[2] ?? '');
      continue;
    }
    const frame = PYTHON_FRAME.exec(line);
    if (frame) {
      // The innermost frame inside the draft is where it broke; a deeper one in
      // the standard library names a line the learner cannot see.
      const at = Number(frame[1]);
      if (at <= draftLineCount) pythonLine = at;
      continue;
    }
    if (pythonLine !== null && PYTHON_ERROR.test(line)) {
      add(pythonLine, line);
      pythonLine = null;
      continue;
    }
    const head = RUNTIME_HEAD.exec(line);
    if (head) {
      runtimeMessage = head[1] ?? head[2] ?? head[3] ?? null;
      continue;
    }
    if (runtimeMessage) {
      const stack = STACK_FRAME.exec(line);
      const at = Number(stack?.[1] ?? stack?.[2] ?? NaN);
      if (Number.isFinite(at) && at <= draftLineCount) {
        add(at, runtimeMessage);
        runtimeMessage = null;
      }
    }
  }
  return found;
}

/** The failed run the editor should annotate: the single run, else the suite's first error. */
function failedResult(result: RunResult | null, suite: SuiteReport | null): RunResult | null {
  if (result) return result.ok ? null : result;
  return suite?.cases.find((item) => !item.result.ok)?.result ?? null;
}

export function diagnosticsForRun(options: {
  result: RunResult | null;
  suiteReport: SuiteReport | null;
  compileLineOffset: number;
  draftLineCount: number;
}): Map<number, string> | undefined {
  const failed = failedResult(options.result, options.suiteReport);
  if (!failed) return undefined;
  const text = [failed.stderr, failed.error].filter(Boolean).join('\n');
  if (!text) return undefined;
  const found = runDiagnostics(
    remapCompilerLines(text, options.compileLineOffset),
    options.draftLineCount,
  );
  return found.size > 0 ? found : undefined;
}
