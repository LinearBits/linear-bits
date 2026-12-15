/**
 * The room read in depth: from the painting down to the code you build on it.
 *
 * Grammar v3.1 asks every room to carry a causal chain — visual paradox →
 * constraint question → invariant rule → code mapping. Most rooms do not ship
 * that block as data, but they ship its parts: the probe's impossible detail
 * and its meaning, the oddity, the trap door, the turn, and a `code` line on
 * each cue. This folds those parts into one ladder every room can show, so the
 * learner is never left looking at a pretty picture wondering what to write.
 *
 *   Notice — what is impossible in the frame (the paradox)
 *   Ask    — what the room rules out (the trap) given what it hands you
 *   Rule   — what must stay true (the invariant, then the five-word turn)
 *   Build  — each object in the frame, in the order you write its code
 *
 * Pure on purpose: three hosts render it and the tests pin it without a DOM.
 */
import type { MemoryRoomSceneFact, MemoryRoomSceneSpec } from '../decoder/types';
import { cueCodeBlock } from './inferredCode';
import { composeStepCode, formatStepCode } from './formatStepCode';

export type MemoryRoomDepthRungId = 'notice' | 'ask' | 'rule' | 'build';

type MemoryRoomDepthRung = Readonly<{
  id: Exclude<MemoryRoomDepthRungId, 'build'>;
  question: string;
  answer: string;
  detail: string | null;
  /** The cue this rung points at on the plate; null when the room has none. */
  factId: string | null;
}>;

export type MemoryRoomBuildStep = Readonly<{
  fact: MemoryRoomSceneFact;
  /** The verb of this step — "Pick the structure", or an authored step title. */
  title: string;
  /** What to look at in the painting. */
  object: string;
  /** Code laid out one statement per line; null when the cue is prose only. */
  snippet: string | null;
  /** The plan in words when there is no literal code, or the note under it. */
  prose: string | null;
  /** Why this line — the cue's authored detail, when it adds something. */
  why: string | null;
}>;

export type MemoryRoomDepthLadder = Readonly<{
  rungs: readonly MemoryRoomDepthRung[];
  steps: readonly MemoryRoomBuildStep[];
  /** The trap door — the line you must not write. */
  guard: MemoryRoomSceneFact | null;
  /** The climb — the cost the finished code must meet. */
  cost: MemoryRoomSceneFact | null;
}>;

/** Write order for rooms without numbered steps: structure, input, move, decision. */
const BUILD_ORDER = [
  'setting',
  'data',
  'anchor',
  'support',
  'modifier',
  'prop',
  'oddity',
  'turn',
  'null',
] as const;

const BUILD_VERBS: Readonly<Record<(typeof BUILD_ORDER)[number], string>> = {
  setting: 'Pick the structure',
  data: 'Lay out the input',
  anchor: 'Start the core move',
  support: 'Add the helper',
  modifier: 'Apply the twist',
  prop: 'Reach for the tool',
  oddity: 'Encode the strange part',
  turn: 'Decide each step',
  null: 'Guard the empty case',
};

/** "1 · Seed every letter", "2. Fasten", "3) Release" — an authored step. */
const NUMBERED = /^\s*(\d+)\s*[·.:)\-–—]\s*/;

function stepNumber(fact: MemoryRoomSceneFact): number | null {
  const match = NUMBERED.exec(fact.label);
  return match ? Number(match[1]) : null;
}

function clean(text: string | null | undefined): string | null {
  const trimmed = text?.replace(/\s+/g, ' ').trim();
  return trimmed ? trimmed : null;
}

function firstOf(
  spec: MemoryRoomSceneSpec,
  slot: MemoryRoomSceneFact['slot'],
): MemoryRoomSceneFact | null {
  return spec.facts.find((fact) => fact.slot === slot) ?? null;
}

/**
 * A cue's code as the Build rung shows it. Authored Go runs are real code and
 * get laid out; lexicon lines are prose with backticked fragments, which lead.
 * Lexicon prefixes ("the structure in play: …") are the decoder's phrasing for
 * a hover card, not something to write, so they stay in the prose.
 */
export function buildStepCode(
  code: string | null | undefined,
  language: string | undefined,
): Readonly<{ snippet: string | null; prose: string | null }> {
  const text = clean(code);
  if (!text) return { snippet: null, prose: null };
  const block = cueCodeBlock(text);
  if (block.fragments.length) {
    return { snippet: block.fragments.join('\n'), prose: block.prose };
  }
  if (isLiteralGoStep(text, language)) {
    return { snippet: formatStepCode(text), prose: null };
  }
  return { snippet: null, prose: block.prose };
}

/** A code language as the page names it: `go` → Go. */
export function codeLanguageName(language: string): string {
  const key = language.toLowerCase();
  if (key === 'go') return 'Go';
  if (key === 'java') return 'Java';
  if (key === 'python') return 'Python';
  if (key === 'sql') return 'SQL';
  return language;
}

/**
 * The language the Build steps are written in, when they are literal code —
 * null for lexicon cues, which are prose with code-font fragments.
 */
export function buildStepLanguage(
  ladder: MemoryRoomDepthLadder,
  language: string | undefined,
): string | null {
  if (language?.toLowerCase() !== 'go') return null;
  return ladder.steps.some((step) => {
    const text = clean(step.fact.code);
    return Boolean(text && step.snippet && isLiteralGoStep(text, language));
  })
    ? 'go'
    : null;
}

/** An authored Go statement run, as opposed to a lexicon line with backticked fragments. */
function isLiteralGoStep(text: string, language: string | undefined): boolean {
  return (
    language?.toLowerCase() === 'go' &&
    /[;{}=()[\]]/.test(text) &&
    !cueCodeBlock(text).fragments.length
  );
}

export function memoryRoomDepthLadder(spec: MemoryRoomSceneSpec): MemoryRoomDepthLadder {
  const oddity = firstOf(spec, 'oddity');
  const anchor = firstOf(spec, 'anchor');
  const data = firstOf(spec, 'data');
  const turn = firstOf(spec, 'turn');
  const trap = firstOf(spec, 'trap');
  const cost = firstOf(spec, 'climb');
  const rungs: MemoryRoomDepthRung[] = [];

  const paradox = clean(spec.probe?.impossible) ?? clean(oddity?.value);
  if (paradox) {
    const where = oddity ?? turn ?? anchor;
    rungs.push({
      id: 'notice',
      question: 'What is impossible in this room?',
      answer: paradox,
      detail: clean(spec.probe?.who) ?? (anchor && where !== anchor ? clean(anchor.value) : null),
      factId: where?.id ?? null,
    });
  }

  const forbidden = clean(trap?.value);
  const given = clean(data?.value);
  if (forbidden || given) {
    rungs.push({
      id: 'ask',
      question: forbidden
        ? 'Which shortcut does the room rule out?'
        : 'What does the room hand you?',
      answer: forbidden ?? given!,
      detail: forbidden ? given : null,
      factId: (forbidden ? trap?.id : data?.id) ?? null,
    });
  }

  const turnLine = clean(spec.turn) ?? clean(turn?.value);
  const invariant = clean(spec.probe?.means) ?? clean(turn?.detail) ?? turnLine;
  if (invariant) {
    rungs.push({
      id: 'rule',
      question: 'What must stay true at every step?',
      answer: invariant,
      detail: turnLine && turnLine !== invariant ? turnLine : null,
      factId: turn?.id ?? null,
    });
  }

  const numbered = spec.facts.some((fact) => stepNumber(fact) !== null);
  const steps = spec.facts
    .map((fact, index) => ({ fact, index, number: stepNumber(fact) }))
    .filter(({ fact, number }) => {
      if (numbered) {
        return (
          number !== null || (fact.slot !== 'trap' && fact.slot !== 'climb' && Boolean(fact.code))
        );
      }
      if (!BUILD_ORDER.includes(fact.slot as (typeof BUILD_ORDER)[number])) return false;
      // The rule rung already says the turn in words; its code is the same
      // sentence on a v2 room, and a step that repeats a rung is noise.
      if (fact.slot === 'turn' && clean(fact.code) === invariant) return false;
      return Boolean(fact.code) || fact.slot === 'data';
    })
    .sort((left, right) => {
      if (numbered) {
        return (
          (left.number ?? Number.MAX_SAFE_INTEGER) - (right.number ?? Number.MAX_SAFE_INTEGER) ||
          left.index - right.index
        );
      }
      return (
        BUILD_ORDER.indexOf(left.fact.slot as (typeof BUILD_ORDER)[number]) -
          BUILD_ORDER.indexOf(right.fact.slot as (typeof BUILD_ORDER)[number]) ||
        left.index - right.index
      );
    })
    .map(({ fact, number }): MemoryRoomBuildStep => {
      const { snippet, prose } = buildStepCode(fact.code, spec.cueCodeLanguage);
      const title =
        number !== null
          ? fact.label.replace(NUMBERED, '').trim()
          : (BUILD_VERBS[fact.slot as (typeof BUILD_ORDER)[number]] ?? clean(fact.label) ?? '');
      const detail = clean(fact.detail);
      const object = clean(fact.value) ?? clean(fact.label) ?? '';
      return {
        fact,
        title,
        object,
        snippet,
        // "the structure in play: Array / list" under "Array / list" says it twice.
        prose: prose && !(object && prose.includes(object)) ? prose : null,
        why: detail && detail !== clean(fact.code) && detail !== prose ? detail : null,
      };
    });

  return { rungs, steps: composeGoSteps(steps, spec.cueCodeLanguage), guard: trap, cost };
}

/**
 * Literal Go steps are slices of one program: lay them out together so a block
 * one step opens is closed where the program closes it, not as a stray brace.
 */
function composeGoSteps(
  steps: readonly MemoryRoomBuildStep[],
  language: string | undefined,
): readonly MemoryRoomBuildStep[] {
  const codes = steps.map((step) => {
    const text = clean(step.fact.code);
    return text && isLiteralGoStep(text, language) ? text : null;
  });
  if (codes.filter(Boolean).length < 2) return steps;
  const composed = composeStepCode(codes);
  return steps.map((step, index) => {
    const snippet = composed[index];
    return snippet != null && snippet !== step.snippet ? { ...step, snippet } : step;
  });
}
