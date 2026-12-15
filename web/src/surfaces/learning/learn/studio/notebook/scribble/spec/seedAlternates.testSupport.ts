import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { problemContentIdForItem } from '@/lib/content/itemAliases';

/*
 * The Go alternate solutions each problem ships, read from backend/db/seeds/content_seed.sql
 * (the committed export of every solution row, kept fresh by
 * `npm run check-content-sql`). An alternate method's doodle spec must name one
 * of these rows and end on its code verbatim. Test-only.
 */

export interface SeedAlternate {
  file: string;
  approachId: string;
  label: string;
  code: string;
}

/**
 * A repo file found by walking up from the working directory: under happy-dom
 * (the render checks) `import.meta.url` is not a file: URL.
 */
export function readRepoFile(relative: string): string {
  for (let dir = process.cwd(); ; dir = dirname(dir)) {
    const candidate = join(dir, relative);
    if (existsSync(candidate)) return readFileSync(candidate, 'utf8');
    if (dirname(dir) === dir) throw new Error(`${relative} not found above ${process.cwd()}`);
  }
}

const seed = readRepoFile('backend/db/seeds/content_seed.sql');

const SOLUTIONS =
  'insert into public.solutions (problem_id, language, file, code, is_primary, sort_order) values';
const APPROACHES =
  'with authored(problem_id, language, file, approach_id, approach_label) as (values';

const unquote = (text: string) => text.replaceAll("''", "'");

/** The SQL string literal whose opening quote sits at `quote`. */
function literalAt(quote: number): string {
  let out = '';
  let at = quote + 1;
  for (;;) {
    const next = seed.indexOf("'", at);
    if (next < 0) throw new Error('unterminated SQL string in content_seed.sql');
    out += seed.slice(at, next);
    if (seed[next + 1] !== "'") return out;
    out += "'";
    at = next + 2;
  }
}

let byProblem: Map<string, SeedAlternate[]> | null = null;

function alternatesByProblem(): Map<string, SeedAlternate[]> {
  if (byProblem) return byProblem;
  const solutions = seed.indexOf(SOLUTIONS);
  const approaches = seed.indexOf(APPROACHES);
  const solutionsEnd = seed.indexOf('\non conflict (problem_id, language, file)', solutions);
  if (solutions < 0 || solutionsEnd < 0 || approaches < 0) {
    throw new Error('content_seed.sql lost its solution rows');
  }
  const block = seed.slice(approaches, seed.indexOf('\n) update', approaches));
  byProblem = new Map();
  const row =
    /\('((?:[^']|'')+)', 'go', '(variants\/(?:[^']|'')+)', '([^']+)', '((?:[^']|'')+)'\)/g;
  for (const [, problemId, file, approachId, label] of block.matchAll(row)) {
    const head = `('${problemId}', 'go', '${file}', '`;
    const at = seed.indexOf(head, solutions);
    // A retired row keeps its approach metadata but no longer ships code.
    if (at < 0 || at > solutionsEnd) continue;
    const list = byProblem.get(unquote(problemId!)) ?? [];
    list.push({
      file: unquote(file!),
      approachId: approachId!,
      label: unquote(label!),
      code: literalAt(at + head.length - 1),
    });
    byProblem.set(unquote(problemId!), list);
  }
  return byProblem;
}

/** The Go alternates of a catalog problem, in seed order (none → []). */
export function seedGoAlternates(itemId: string): readonly SeedAlternate[] {
  return alternatesByProblem().get(problemContentIdForItem({ id: itemId })) ?? [];
}
