/**
 * Derives a depth room's Build steps in Java and Python from the reference
 * solutions — the library behind build-depth-room-language-steps.mts.
 *
 * Depth rooms author each Build step as a slice of Go. Nothing here writes
 * Java or Python: every emitted line is copied from that language's reference
 * solution, and a room is emitted only when all of its steps pass
 * `checkLanguageSteps` (lines in order in the reference, no step repeating
 * another, well-formed blocks). Everything that fails stays on the Go steps.
 *
 * The alignment runs in three stages, each anchored on something more
 * trustworthy than free text:
 *
 *   A. Go step → Go reference. The step's statements are matched to the Go
 *      reference's statements, in order, preferring runs of adjacent ones —
 *      verbatim (whitespace aside) beats merely similar, and two assignments
 *      to different names never match. A verbatim line out of order, a
 *      paraphrased line between two found ones, and a paraphrased block header
 *      whose body was found are then placed by position. Authors write steps
 *      from that solution, so this is the same language and mostly verbatim.
 *   B. Go reference → target reference. The ports are structure-preserving
 *      translations, so each function's statements line up in order once the
 *      functions are paired by name (a Go closure is often a Java method
 *      declared after its caller). A monotone alignment (1:1, 1:2, 2:1 … up to
 *      3) scores statement groups by canonical tokens — control flow,
 *      operators, literals and identifiers, with `len(x)` ≈ `x.length` and the
 *      like — and a second pass learns the port's renames (`left` → `low`).
 *   C. Target lines → step snippet. Each step takes the target statements its
 *      Go statements map to, short unowned gaps between them (a swap the port
 *      spells through a temp), the declaration a taken line reads, and the
 *      closing brace of any block it opens and walks past; it is re-indented
 *      by the blocks it shows.
 *
 * Confidence gates drop a step (and so the room) when stage A finds less than
 * half of the step in the Go reference, or when the step's target lines share
 * too few tokens or names with the Go statements they stand for — a room
 * passes the mechanical check by construction far more easily than it earns it.
 */
import {
  checkLanguageSteps,
  type StepIssue,
  type StepLanguage,
} from '@/surfaces/learning/learn/memory-room/study/languageStepCheck';
import {
  alignSources,
  learnRenames,
  matchStep,
  referenceAtoms,
} from './lib/depthRoomLanguageStepsAlign.mts';
import {
  ancestors,
  bagOf,
  canonicalTokens,
  functionName,
  indentOf,
  lastDescendant,
  parseSource,
  similarity,
  snippetTokens,
  type Source,
  type Token,
} from './lib/depthRoomLanguageStepsParse.mts';

// ---------------------------------------------------------------------------
// Stage C: build each step's snippet from target units.
// ---------------------------------------------------------------------------

const STEP_COVERAGE_FLOOR = 0.5;
const TARGET_SIMILARITY_FLOOR = 0.35;
const TARGET_NAMING_FLOOR = 0.3;

type BuiltStep = { snippet: string | null; reason: string | null };

/** `} else {`, `else {`, `else:` — an arm header that says nothing on its own. */
function isBareElseArm(text: string): boolean {
  return /^(?:}\s*)?else\s*(?:\{|:)$/.test(text.trim());
}

/** The unit whose block this unit's leading `}` closes. */
function openerOf(target: Source, index: number): number | null {
  return target.units.find((candidate) => candidate.closer === index)?.index ?? null;
}

/** Identifiers a Java/Python statement declares or assigns at its start. */
function declaredNames(text: string): string[] {
  const head = /^(?:final\s+)?(?:[\w.]+(?:<.*>)?(?:\[\])*\s+)?([\w\s,]+?)\s*=(?!=)/.exec(text);
  return head ? head[1]!.split(',').map((name) => name.trim().split(/\s+/).at(-1)!) : [];
}

function buildSnippet(
  target: Source,
  selected: ReadonlySet<number>,
  /** Units some step owns; lines this step pulls in are added to it. */
  claimed: Set<number>,
): BuiltStep {
  const chosen = new Set(selected);
  const free = (index: number) =>
    !claimed.has(index) && !chosen.has(index) && target.units[index]!.kind === 'code';
  // A port that spells one Go statement as several (a swap through a temp)
  // leaves the middle lines unmatched: fill short gaps no other step owns.
  const sorted = [...chosen].sort((a, b) => a - b);
  for (let k = 1; k < sorted.length; k += 1) {
    const [from, to] = [sorted[k - 1]!, sorted[k]!];
    const gap = Array.from({ length: to - from - 1 }, (_, offset) => from + 1 + offset);
    const parents = new Set([target.units[from]!.parent, target.units[to]!.parent, from]);
    const inside = (index: number) =>
      parents.has(target.units[index]!.parent) &&
      functionName(target.units[index]!, target.language) == null;
    if (gap.length && gap.length <= 3 && gap.every((index) => free(index) && inside(index)))
      for (const index of gap) chosen.add(index);
  }
  // A line that reads a value the line just above it declares needs that
  // declaration (`long f = freq.getOrDefault(t, 0L) + 1;` before `freq.put(t, f);`).
  for (const index of [...chosen].sort((a, b) => a - b)) {
    let above = index - 1;
    while (
      above >= 0 &&
      free(above) &&
      target.units[above]!.parent === target.units[index]!.parent
    ) {
      const names = declaredNames(target.units[above]!.text);
      const reads = (name: string) => new RegExp(`\\b${name}\\b`).test(target.units[index]!.text);
      if (!names.length || !names.some(reads)) break;
      chosen.add(above);
      above -= 1;
    }
  }
  // An `else` arm whose `if` belongs to another step: show the arm's body
  // without the header that would dangle.
  for (const index of [...chosen]) {
    const unit = target.units[index]!;
    if (!isBareElseArm(unit.text)) continue;
    const head =
      target.language === 'python'
        ? target.units
            .slice(0, index)
            .reverse()
            .find((candidate) => candidate.indent === unit.indent && candidate.kind === 'code')
        : (() => {
            const opener = openerOf(target, index);
            return opener == null ? undefined : target.units[opener];
          })();
    if (!head || !chosen.has(head.index)) chosen.delete(index);
  }
  if (!chosen.size) return { snippet: null, reason: 'no target statements' };
  // Close every block the step opens and then walks past or finishes.
  for (let pass = 0; pass < 2; pass += 1) {
    const last = Math.max(...chosen);
    for (const index of [...chosen].sort((a, b) => a - b)) {
      const unit = target.units[index]!;
      if (unit.closer == null || chosen.has(unit.closer)) continue;
      const end = lastDescendant(target, index);
      if (!(last > unit.closer || (end !== index && chosen.has(end)))) continue;
      // `} else {` closes this block only by opening the next arm: take it
      // when the step shows something of that arm, else leave the block open.
      const arm = target.units[unit.closer]!;
      const compound = arm.kind === 'code';
      if (
        compound &&
        !(
          arm.index < last &&
          lastDescendant(target, arm.index) !== arm.index &&
          [...chosen].some(
            (other) => other > arm.index && other <= lastDescendant(target, arm.index),
          )
        )
      )
        continue;
      chosen.add(unit.closer);
    }
  }
  const ordered = [...chosen].sort((a, b) => a - b);
  for (const index of ordered) claimed.add(index);
  const unitText: string[] = [];
  for (const index of ordered) {
    const unit = target.units[index]!;
    let depth: number;
    if (unit.kind === 'closer' || /^}/.test(unit.text)) {
      const opener = openerOf(target, index);
      if (opener == null || !chosen.has(opener)) {
        if (unit.kind === 'closer') continue;
        return { snippet: null, reason: 'an else/catch arm without its opening block' };
      }
      depth = ancestors(target, opener).filter((at) => chosen.has(at)).length;
    } else {
      depth = ancestors(target, index).filter((at) => chosen.has(at)).length;
    }
    const pad = ' '.repeat(4 * depth);
    const first = target.lines[unit.lines[0]!]!;
    const base = indentOf(first);
    for (const line of unit.lines) {
      const raw = target.lines[line]!;
      const extra = Math.max(0, indentOf(raw) - base);
      unitText.push(pad + ' '.repeat(extra) + raw.trim());
    }
  }
  return { snippet: unitText.join('\n'), reason: null };
}

// ---------------------------------------------------------------------------
// The room pass.
// ---------------------------------------------------------------------------

export type RoomStepInput = Readonly<{
  factId: string;
  /** The Go snippet as the Build rung shows it (composed, one statement per line). */
  goSnippet: string;
}>;

type RoomTranslationInput = Readonly<{
  steps: readonly RoomStepInput[];
  goReference: string;
  targetReference: string;
  language: StepLanguage;
}>;

type RoomTranslation =
  | Readonly<{ ok: true; snippets: Readonly<Record<string, string>>; aligned: number }>
  | Readonly<{
      ok: false;
      /** Steps that individually produced a snippet before the room failed. */
      aligned: number;
      reason: string;
      issues?: readonly StepIssue[];
      /** The snippets that were built, for the report. */
      snippets?: Readonly<Record<string, string>>;
    }>;

export function translateRoomSteps(input: RoomTranslationInput): RoomTranslation {
  const { steps, language } = input;
  const go = parseSource(input.goReference, 'go');
  const target = parseSource(input.targetReference, language);
  const first = alignSources(go, target, new Map());
  const renames = learnRenames(go, target, first.pairs);
  const { alignment } = renames.size ? alignSources(go, target, renames) : first;
  const atoms = referenceAtoms(go);

  // Stage A, then resolve Go units two steps both claim: the stronger claim keeps it.
  const matches = steps.map((step) => matchStep(step.goSnippet.split('\n'), go, atoms));
  const owner = new Map<number, { step: number; sim: number }>();
  matches.forEach((match, step) => {
    for (const [unit, sim] of match.units) {
      const current = owner.get(unit);
      if (!current || sim > current.sim) owner.set(unit, { step, sim });
    }
  });

  // Each step's target units; a target unit two steps reach goes to the step
  // whose Go statements reach it most strongly.
  const claims = new Map<number, { step: number; weight: number }>();
  const stepTargets = steps.map(() => new Set<number>());
  for (const [goUnit, { step, sim }] of owner) {
    const mapped = alignment.get(goUnit);
    if (!mapped) continue;
    for (const unit of mapped.target) {
      const weight = sim * mapped.score;
      const current = claims.get(unit);
      if (current && current.weight >= weight) continue;
      if (current) stepTargets[current.step]!.delete(unit);
      claims.set(unit, { step, weight });
      stepTargets[step]!.add(unit);
    }
  }

  const claimedUnits = new Set(claims.keys());
  const owned = steps.map(() => new Set<number>());
  for (const [goUnit, { step }] of owner) owned[step]!.add(goUnit);
  const snippets: Record<string, string> = {};
  const ordered: string[] = [];
  let aligned = 0;
  let failure: string | null = null;
  steps.forEach((step, index) => {
    const match = matches[index]!;
    const built = buildSnippet(target, stepTargets[index]!, claimedUnits);
    if (match.coverage < STEP_COVERAGE_FLOOR) {
      failure ??= `step ${step.factId}: only ${Math.round(match.coverage * 100)}% found in the Go reference`;
      return;
    }
    if (!built.snippet) {
      failure ??= `step ${step.factId}: ${built.reason}`;
      return;
    }
    // Judged against the Go reference statements the step was found in, so a
    // step that paraphrases the reference is not held to the port's names.
    const goTokens = [...owned[index]!]
      .sort((a, b) => a - b)
      .flatMap((unit) => canonicalTokens(go.units[unit]!.text, 'go'));
    const targetTokens = snippetTokens(built.snippet, language);
    const meaning = similarity(bagOf(goTokens), bagOf(targetTokens), renames);
    // Operators alone make unrelated lines look alike (a port's bounds check
    // against a slice expression): the step's names must carry over too.
    const names = (tokens: readonly Token[]) => bagOf(tokens.filter((token) => token.ident));
    const naming = goTokens.some((token) => token.ident)
      ? similarity(names(goTokens), names(targetTokens), renames)
      : 1;
    if (meaning < TARGET_SIMILARITY_FLOOR || naming < TARGET_NAMING_FLOOR) {
      failure ??= `step ${step.factId}: target lines carry too little of the step (${meaning.toFixed(2)}, names ${naming.toFixed(2)})`;
      snippets[step.factId] = built.snippet;
      return;
    }
    aligned += 1;
    snippets[step.factId] = built.snippet;
    ordered.push(built.snippet);
  });
  if (failure) return { ok: false, aligned, reason: failure, snippets };
  const issues = checkLanguageSteps(ordered, input.targetReference, language);
  if (issues.length) {
    const { rule, detail } = issues[0]!;
    return { ok: false, aligned, reason: `check: ${rule} — ${detail}`, issues, snippets };
  }
  return { ok: true, snippets, aligned };
}

// ---------------------------------------------------------------------------
// The artifact.
// ---------------------------------------------------------------------------

/** Room id → content id → language → fact id → the step's lines. */
export type DepthRoomStepEntries = Record<
  string,
  Record<string, Partial<Record<StepLanguage, Readonly<Record<string, string>>>>>
>;

const BANNER =
  '// AUTO-GENERATED by scripts/generators/build-depth-room-language-steps.mts — do not edit by hand.\n' +
  '// Run `npm run build-depth-room-language-steps` after changing a depth room or a reference solution.\n';

const SHARD_TYPE =
  'Readonly<\n  Record<\n    string,\n    Readonly<Record<string, Readonly<Partial<Record<' +
  "'java' | 'python', Readonly<Record<string, string>>>>>>>\n  >\n>";

function sortedObject<T>(record: Readonly<Record<string, T>>): Record<string, T> {
  return Object.fromEntries(Object.entries(record).sort(([a], [b]) => a.localeCompare(b)));
}

/**
 * The committed files, as `[path relative to src/content/_generated, body]`:
 * the index of lazy shard loaders, then one shard per hash bucket.
 */
export function renderDepthRoomLanguageStepFiles(
  entries: Readonly<DepthRoomStepEntries>,
  options: Readonly<{ shardCount: number; shardOf: (roomId: string) => number; coverage: string }>,
): [string, string][] {
  const shards = Array.from({ length: options.shardCount }, () => ({}) as DepthRoomStepEntries);
  for (const roomId of Object.keys(entries).sort()) {
    const contents = entries[roomId]!;
    shards[options.shardOf(roomId)]![roomId] = Object.fromEntries(
      Object.entries(sortedObject(contents)).map(([contentId, languages]) => [
        contentId,
        Object.fromEntries(
          (['java', 'python'] as const).flatMap((language) =>
            languages[language] ? [[language, languages[language]]] : [],
          ),
        ),
      ]),
    );
  }
  const index =
    `${BANNER}\n` +
    `/**\n * Lazy shards of the depth rooms' Build steps in Java and Python, placed by\n` +
    ` * \`depthRoomStepShard(roomId)\`. Coverage — ${options.coverage}.\n */\n` +
    `export const DEPTH_ROOM_LANGUAGE_STEP_SHARDS = [\n` +
    shards
      .map((_, shard) => `  () => import('./depthRoomLanguageSteps/shard${shard}'),\n`)
      .join('') +
    `] as const;\n`;
  return [
    ['depthRoomLanguageSteps.ts', index],
    ...shards.map((shard, number): [string, string] => [
      `depthRoomLanguageSteps/shard${number}.ts`,
      `${BANNER}\n/** Room id → content id → language → fact id → the step, copied from that language's reference solution. */\n` +
        `export const DEPTH_ROOM_LANGUAGE_STEPS: ${SHARD_TYPE} = ${JSON.stringify(shard, null, 2)};\n`,
    ]),
  ];
}
