import type { RunResult } from '@/lib/run';
import { remapCompilerLines } from './compilerLines';
import type { SuiteReport } from './runStudioShared';

/** Longer messages are cut in the editor; the console keeps the full text. */
const MAX_MESSAGE_LENGTH = 160;
const MAX_DIAGNOSTICS = 20;

/** Python 3.13+ colours its tracebacks when told a terminal is listening. */
// eslint-disable-next-line no-control-regex
const ANSI_COLOR = /\u001b\[[\d;]*m/g;

/** `main.ts(12,5): error TS2345: message` */
const TS_DIAGNOSTIC = /^[\w$./-]+\.ts\((\d+),\d+\):\s*(?:error\s+)?(?:TS\d+:\s*)?(.+)$/;
/** `./main.go:12:2: message`, `Main.java:12: error: message` */
const FILE_DIAGNOSTIC = /^[\w$./-]+\.(?:go|java|ts|js):(\d+)(?::\d+)?:\s*(?:error:\s*)?(.+)$/;
const PYTHON_FRAME = /^\s*File "([^"]+\.py)", line (\d+)/;
const PYTHON_ERROR = /^(?:\w+\.)*\w*(?:Error|Exception|Interrupt|Exit|Iteration)\b.*$/;
/** An interpreter's own modules: their line numbers mean nothing in the editor. */
const PYTHON_LIBRARY = /\/(?:lib\/python|python\d|site-packages\/)/;
/**
 * `\tat Solution.solve(Main.java:12)`, where a package before the class means the
 * JDK, and Go's `\t/tmp/main.go:12 +0x1d`, where any other file is the toolchain's.
 */
const STACK_FRAME =
  /^\s*(?:at [\w$]+\.[\w$<>]+\([\w$.-]+\.java:(\d+)\)|(?:\S*\/)?main\.go:(\d+)(?:\s|$))/;
const RUNTIME_HEAD = /^(?:Exception in thread "[^"]*"\s+(.+)|panic:\s*(.+)|fatal error:\s*(.+))$/;

function clip(message: string): string {
  const text = message.trim();
  return text.length > MAX_MESSAGE_LENGTH ? `${text.slice(0, MAX_MESSAGE_LENGTH - 1)}…` : text;
}

/**
 * Errors in the runner's raw `text` by editor line. The draft starts `lineOffset`
 * lines into the assembled program; lines before or after it belong to the
 * generated harness and are dropped rather than pinned to code the learner did
 * not write.
 */
export function runDiagnostics(
  text: string,
  draftLineCount: number,
  lineOffset = 0,
): Map<number, string> {
  const found = new Map<number, string>();
  const editorLine = (programLine: string | undefined): number | null => {
    const line = Number(programLine ?? NaN) - lineOffset;
    return line >= 1 && line <= draftLineCount ? line : null;
  };
  const add = (line: number | null, message: string) => {
    if (line === null || found.has(line) || found.size >= MAX_DIAGNOSTICS) return;
    const clipped = clip(remapCompilerLines(message, lineOffset));
    if (clipped) found.set(line, clipped);
  };

  const lines = text.replace(ANSI_COLOR, '').replace(/\r\n?/g, '\n').split('\n');
  let pythonLine: number | null = null;
  let runtimeMessage: string | null = null;

  for (const line of lines) {
    const compiler = TS_DIAGNOSTIC.exec(line) ?? FILE_DIAGNOSTIC.exec(line);
    if (compiler) {
      add(editorLine(compiler[1]), compiler[2] ?? '');
      continue;
    }
    const frame = PYTHON_FRAME.exec(line);
    if (frame) {
      // The innermost frame inside the draft is where it broke; a deeper one in
      // the harness or the standard library names a line the learner cannot see.
      if (!PYTHON_LIBRARY.test(frame[1] ?? '')) pythonLine = editorLine(frame[2]) ?? pythonLine;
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
      const at = editorLine(stack?.[1] ?? stack?.[2]);
      if (at !== null) {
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
  const found = runDiagnostics(text, options.draftLineCount, options.compileLineOffset);
  return found.size > 0 ? found : undefined;
}
