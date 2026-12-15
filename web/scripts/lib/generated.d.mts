/**
 * Types for generated.mjs.
 *
 * The module is plain JS like every other script helper, but this one is
 * imported from `.mts` generators, and one of those — build-seo-assets.mts — is
 * itself imported by src/lib/seo/routes.seoFlags.test.ts. That pulls it into the
 * APP tsc program, where an untyped `.mjs` import is a TS7016 error and its
 * callback parameters widen to `any`. The scripts-only program never sees this,
 * so the sidecar is what keeps `npm run typecheck` green.
 *
 * Same pattern as scripts/productionServer.d.mts and
 * scripts/resolve-algo-path.d.mts. Keep it in step with the JSDoc on the
 * implementation.
 */

/** One artifact to emit: its path, its contents, and optionally the name to use in messages. */
export type GeneratedTarget = readonly [string, string] | readonly [string, string, string];

export interface EmitOptions {
  check: boolean;
  /** The npm script that regenerates the artifact. Required unless `staleMessage` supplies the whole line. */
  runCommand?: string;
  /** Printed after a successful run; a function receives how many files were written and may return null to stay silent. */
  summary?: string | ((written: number) => string | null) | null;
  /** Also report each written file, for generators whose individual artifacts are interesting on their own. */
  logWrites?: boolean;
  /** Replaces the whole drift line for a stale target. */
  staleMessage?: (label: string) => string;
}

type CamelCase<S extends string> = S extends `${infer Head}-${infer Tail}`
  ? `${Head}${Capitalize<CamelCase<Tail>>}`
  : S;

/** `'--from-static'` -> `'fromStatic'`, matching optionName() in the implementation. */
type OptionName<Flag extends string> = Flag extends `--${infer Rest}` ? CamelCase<Rest> : never;

/**
 * Keyed by the flags actually passed, not `Record<string, boolean>`: the app tsc
 * program runs with noUncheckedIndexedAccess, so an index signature would make
 * every destructured flag `boolean | undefined` at all nineteen call sites. The
 * `const` type parameter is what preserves the inline `['--check']` literal.
 */
export function parseArgs<const Known extends readonly string[]>(
  argv: string[],
  known: Known,
): { [Flag in Known[number] as OptionName<Flag & string>]: boolean };

export function emit(
  targets: ReadonlyArray<GeneratedTarget>,
  options: EmitOptions,
): { written: number; stale: string[] };
