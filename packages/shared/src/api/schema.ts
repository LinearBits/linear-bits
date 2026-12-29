/**
 * Runtime validation for API response bodies.
 *
 * A generic `platformFetchResult<T>` only *claims* the body is a `T`; the JSON
 * is whatever the server sent. A body that is valid JSON but the wrong shape
 * used to travel into the UI and fail later as an `undefined` dereference far
 * from the request. A caller that passes a `schema` gets a typed failure result
 * at the boundary instead.
 *
 * `ResponseSchema` is deliberately the smallest contract a Zod schema already
 * satisfies (`parse` throws on mismatch), so packages that cannot depend on zod
 * can still accept one. Write response schemas loose (`z.looseObject`): unknown
 * keys must survive, because the parsed value replaces the raw body.
 */
export interface ResponseSchema<T> {
  parse(input: unknown): T;
}

/** Shown when a 2xx body is valid JSON but not the shape the client was built for. */
export const INVALID_RESPONSE_ERROR_MESSAGE =
  'The server sent an unexpected response — please try again';

/** `code` carried on the failed result so callers can tell a bad body from a refusal. */
export const INVALID_RESPONSE_CODE = 'invalid-response';

export type SchemaCheck<T> = { ok: true; data: T } | { ok: false; issues: string };

type IssueLike = { path?: unknown; code?: unknown; message?: unknown };

/**
 * A short, value-free description of why a body failed. Paths and issue codes
 * only: the offending values may be personal data and must not reach telemetry.
 */
export function summarizeSchemaFailure(error: unknown): string {
  const issues = (error as { issues?: unknown } | null)?.issues;
  if (Array.isArray(issues) && issues.length > 0) {
    return (issues as IssueLike[])
      .slice(0, 5)
      .map((issue) => {
        const path = Array.isArray(issue.path) ? issue.path.map(String).join('.') : '';
        const code = typeof issue.code === 'string' ? issue.code : 'invalid';
        return `${path || '(root)'}:${code}`;
      })
      .join(', ');
  }
  return error instanceof Error ? error.name : 'invalid';
}

/** Runs `schema` over an already-parsed body without ever throwing. */
export function checkResponse<T>(schema: ResponseSchema<T>, body: unknown): SchemaCheck<T> {
  try {
    return { ok: true, data: schema.parse(body) };
  } catch (error) {
    return { ok: false, issues: summarizeSchemaFailure(error) };
  }
}

export type SchemaFailureReport = {
  path: string;
  method: string;
  status: number;
  issues: string;
};

type SchemaFailureReporter = (report: SchemaFailureReport) => void;

let reporter: SchemaFailureReporter | null = null;

/**
 * Installs the app's error reporter. The shared client has no telemetry of its
 * own; the web app wires `reportError` in at boot.
 */
export function setSchemaFailureReporter(next: SchemaFailureReporter | null): void {
  reporter = next;
}

/** Best-effort: a reporter that throws must not turn a typed failure into a crash. */
export function reportSchemaFailure(report: SchemaFailureReport): void {
  try {
    reporter?.({ ...report, path: report.path.split(/[?#]/)[0] ?? report.path });
  } catch {
    // Reporting is best-effort.
  }
}
