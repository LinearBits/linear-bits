import { normalizeRunLang } from './runnerTypes';
import { instrumentGo } from './debugTraceGo';
import { instrumentJava } from './debugTraceJava';
import { instrumentPython, instrumentScript } from './debugTraceScript';
import {
  DBG_CAP_SENTINEL,
  DBG_PREFIX,
  type DebugInstrumentResult,
  type DebugStep,
  type DebugTraceExtract,
} from './debugTraceShared';

export {
  DEBUG_STEP_CAP,
  type DebugInstrumentResult,
  type DebugStep,
  type DebugTraceExtract,
} from './debugTraceShared';

export function debugTraceSupported(lang?: string): boolean {
  const normalized = normalizeRunLang(lang);
  return (
    normalized === 'go' ||
    normalized === 'javascript' ||
    normalized === 'typescript' ||
    normalized === 'python' ||
    normalized === 'java'
  );
}

/** Human reason shown when the Debug toggle is unavailable for a language. */
export function debugUnsupportedReason(lang?: string): string {
  return `Step tracing isn't available for ${normalizeRunLang(lang) || 'this language'} yet.`;
}

/** Replace string literal contents with spaces so brace/paren scanning ignores them. */
/**
 * Instrument a draft so running it emits `__DBG__{json}` step lines. The caller builds the
 * runnable program from the instrumented code and must verify the entrypoint is unchanged.
 */
export function instrumentDebugSource(
  code: string,
  lang: string | undefined,
  entrypoint: string,
): DebugInstrumentResult {
  const normalized = normalizeRunLang(lang);
  if (normalized === 'go') return instrumentGo(code, entrypoint);
  if (normalized === 'javascript' || normalized === 'typescript') {
    return instrumentScript(code, entrypoint, normalized);
  }
  if (normalized === 'python') return instrumentPython(code, entrypoint);
  if (normalized === 'java') return instrumentJava(code, entrypoint);
  return { ok: false, error: debugUnsupportedReason(lang) };
}

/** Split a debug run's stdout into trace steps and the program's own output. */
/** A bare non-finite token where a JSON value belongs: `: Infinity,`, `[-Infinity]`. */
const NON_FINITE_TOKEN_RE = /([:[,]\s*)(-?Infinity|NaN)(?=\s*[,\]}])/g;

/**
 * JSON.parse, retried once with bare Infinity / NaN quoted. Some emitters
 * (Python's json.dumps by default) write them unquoted, and one such local
 * made every step unparseable, so the raw lines fell into the learner's output.
 */
function parseTracePayload(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    const quoted = text.replace(NON_FINITE_TOKEN_RE, '$1"$2"');
    if (quoted === text) throw error;
    return JSON.parse(quoted);
  }
}

export function extractDebugTrace(stdout: string, lineOffset = 0): DebugTraceExtract {
  const steps: DebugStep[] = [];
  const rest: string[] = [];
  let truncated = false;
  for (const line of stdout.split('\n')) {
    const trimmed = line.trim();
    if (trimmed === DBG_CAP_SENTINEL) {
      truncated = true;
      continue;
    }
    if (trimmed.startsWith(DBG_PREFIX)) {
      try {
        const payload = parseTracePayload(trimmed.slice(DBG_PREFIX.length)) as {
          l?: unknown;
          v?: unknown;
        };
        const line = Number(payload.l);
        if (Number.isFinite(line)) {
          steps.push({
            line: line + lineOffset,
            vars:
              payload.v && typeof payload.v === 'object' && !Array.isArray(payload.v)
                ? (payload.v as Record<string, unknown>)
                : {},
          });
          continue;
        }
      } catch {
        // Malformed sentinel line — treat as program output.
      }
    }
    rest.push(line);
  }
  return { steps, truncated, cleanStdout: rest.join('\n').trim() };
}
