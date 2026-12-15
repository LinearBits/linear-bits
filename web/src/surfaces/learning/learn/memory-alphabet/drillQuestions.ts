import { ALL_PEGS, pegOption, type Peg, type PegOption } from './pegs';

/**
 * The drill: does the alphabet actually come back?
 *
 * Building a peg set is half the job — an alphabet you cannot recall on demand
 * is a list, not a memory system. This module turns whatever the learner has
 * already answered into questions, in both directions, because encoding and
 * decoding are different skills: you go character → picture when you build a
 * scene, and picture → character when you read one back.
 *
 * Pure, with the random source injected, so every rule below is testable
 * rather than something you have to click at until you believe it.
 */

/** A peg the learner has actually answered — the only material a drill has. */
export interface DrillPeg {
  peg: Peg;
  option: PegOption;
}

type DrillDirection = 'to-picture' | 'to-character';

interface DrillChoice {
  /** Peg id of the peg this choice belongs to; the answer's matches `pegId`. */
  id: string;
  option: PegOption;
  symbol: string;
  label: string;
}

export interface DrillQuestion {
  direction: DrillDirection;
  /** The peg being asked about. */
  pegId: string;
  symbol: string;
  label: string;
  answer: DrillChoice;
  /** The answer plus decoys, already shuffled. */
  choices: readonly DrillChoice[];
}

/** Decoys plus the answer. Four is enough to be a real test and still scan. */
export const DRILL_CHOICES = 4;
/** Below this the pool cannot furnish decoys, so the drill stays shut. */
export const DRILL_MIN_PEGS = DRILL_CHOICES;

/** Every peg with a choice that still resolves, in board order. */
export function drillPool(
  pegs: readonly Peg[],
  choices: Readonly<Record<string, string>>,
): DrillPeg[] {
  return pegs.flatMap((peg) => {
    const option = pegOption(peg, choices[peg.id]);
    return option ? [{ peg, option }] : [];
  });
}

function pictureName(entry: DrillPeg): string {
  return entry.option.name.normalize('NFKC').trim().toLowerCase();
}

export function drillPictureCount(pool: readonly DrillPeg[]): number {
  return new Set(pool.map(pictureName)).size;
}

export type MemoryAlphabetRulesDestination = 'build' | 'drill' | 'spell';

/**
 * Where the How-it-works button goes. A full board spells a word. Fewer than
 * four distinct picture names keeps building, even when more peg slots are
 * filled, because the drill cannot ask a question from duplicate names.
 */
export function memoryAlphabetRulesDestination(
  chosenCount: number,
  readyPictureCount: number,
): MemoryAlphabetRulesDestination {
  const pegs = ALL_PEGS.length;
  const chosen = Number.isFinite(chosenCount)
    ? Math.min(pegs, Math.max(0, Math.trunc(chosenCount)))
    : 0;
  const pictures = Number.isFinite(readyPictureCount)
    ? Math.min(pegs, Math.max(0, Math.trunc(readyPictureCount)))
    : 0;
  if (chosen >= pegs) return 'spell';
  if (pictures >= DRILL_MIN_PEGS) return 'drill';
  return 'build';
}

function toChoice(entry: DrillPeg): DrillChoice {
  return {
    id: entry.peg.id,
    option: entry.option,
    symbol: entry.peg.symbol,
    label: entry.peg.label,
  };
}

/**
 * Fisher–Yates against the injected source. Copied rather than sorted with a
 * random comparator: that trick is not a uniform shuffle, and on a four-item
 * list the bias is big enough to make the answer's position guessable.
 */
export function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const a = out[i]!;
    const b = out[j]!;
    out[i] = b;
    out[j] = a;
  }
  return out;
}

/**
 * One question drawn from the pool.
 *
 * `avoidPegId` keeps the same peg from being asked twice running, which is the
 * difference between a drill and a coin flip on a small pool.
 */
export function buildDrillQuestion(
  pool: readonly DrillPeg[],
  random: () => number,
  avoidPegId?: string,
  subjectIds?: readonly string[],
): DrillQuestion | null {
  if (drillPictureCount(pool) < DRILL_MIN_PEGS) return null;

  // Draw order is part of this function's contract: direction, then subject,
  // then the shuffles. Reading `random()` inside the returned object literal
  // instead made the order an artefact of property order, which is not
  // something a test — or a reader — should have to work out.
  const direction: DrillDirection = random() < 0.5 ? 'to-picture' : 'to-character';

  const subjects = subjectIds ? pool.filter((entry) => subjectIds.includes(entry.peg.id)) : pool;
  if (!subjects.length) return null;
  const askable = subjects.filter((entry) => entry.peg.id !== avoidPegId);
  const candidates = askable.length ? askable : subjects;
  const subject = candidates[Math.floor(random() * candidates.length)] ?? candidates[0]!;

  const seenPictures = new Set([pictureName(subject)]);
  const decoys = shuffle(
    pool.filter((entry) => entry.peg.id !== subject.peg.id),
    random,
  )
    .filter((entry) => {
      const name = pictureName(entry);
      if (seenPictures.has(name)) return false;
      seenPictures.add(name);
      return true;
    })
    .slice(0, DRILL_CHOICES - 1);

  return {
    direction,
    pegId: subject.peg.id,
    symbol: subject.peg.symbol,
    label: subject.peg.label,
    answer: toChoice(subject),
    choices: shuffle([subject, ...decoys].map(toChoice), random),
  };
}

export interface DrillScore {
  right: number;
  asked: number;
  streak: number;
  best: number;
}

export const EMPTY_DRILL_SCORE: DrillScore = { right: 0, asked: 0, streak: 0, best: 0 };

export function scoreDrill(score: DrillScore, correct: boolean): DrillScore {
  const streak = correct ? score.streak + 1 : 0;
  return {
    right: score.right + (correct ? 1 : 0),
    asked: score.asked + 1,
    streak,
    best: Math.max(score.best, streak),
  };
}
