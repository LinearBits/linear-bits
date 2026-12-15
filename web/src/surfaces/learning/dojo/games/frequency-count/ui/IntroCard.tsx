import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import type { TallyLevel, TallyMode } from '../engine/tally';
import { useTallyGame } from '../FrequencyCountGameProvider';

/**
 * The legend is the persistent control dock as well as the briefing, so every
 * row leads with a clause short enough to survive the dock's 16-character trim,
 * and only the keys THIS level can legally press are listed: a ladder fixed to
 * one mode never sweeps buckets, and q on it is a refused key that costs an
 * action.
 */
export function keyLegendFor(mode: TallyMode): [string, string][] {
  const touch: Record<TallyMode, string> = {
    cancel: 'touch a cell — +1 counting s, -1 cancelling t',
    spend: 'touch a cell — +1 counting, -1 spending one',
    buckets: 'touch a cell — +1 for the item under the cursor',
    unique: 'touch a cell — +1 for the item under the cursor',
    mode: 'touch a cell — +1 counting, then pick the biggest',
    custom: 'touch a cell — +1 for the item under the cursor',
  };
  const yes: Record<TallyMode, string> = {
    cancel: 'settle yes — every cell came back to 0',
    spend: 'settle yes — the demand was paid in full',
    buckets: 'collect — the key under the sweep',
    unique: 'take it — this cell reads 1',
    mode: 'collect — this book is at the mode cost',
    custom: 'pour it out — all of this cell at once',
  };
  const no: Record<TallyMode, string> = {
    cancel: 'settle no — a cell is off 0',
    spend: 'declare short — this cell reads 0',
    buckets: '',
    unique: 'skip it — this cell reads more than 1',
    mode: 'skip it — not the mode cost',
    custom: 'skip it — s never held this letter',
  };
  return [
    ['1-9', touch[mode]],
    ['e / ↵', yes[mode]],
    ...(no[mode] ? ([['x', no[mode]!]] as [string, string][]) : []),
    ...(mode === 'buckets'
      ? ([['q', 'stop — k keys are out']] as [string, string][])
      : ([] as [string, string][])),
    ['esc', 'restart the level'],
  ];
}

/** What the second pass of each mode asks for, so the briefing matches the board. */
const MODE_DETAIL: Record<TallyMode, string> = {
  cancel:
    'Two passes over one rack: s adds one per letter, t takes one per letter. Then read the rack — e if every cell is 0, x otherwise. Different lengths would settle it with x before any counting; every pair on this ladder is the same length, so the count always runs.',
  spend:
    'Count the source once. Then each demand letter touches its cell to spend one; a cell that reads 0 when asked is short (x), and an empty demand rail settles with e.',
  buckets:
    'Count once, then the rack folds into buckets[count]. Sweep from the top bucket down with e until k keys are out, then stop with q.',
  unique:
    'Count once, then walk the original in order: x past any letter whose cell reads more than 1, e on the first that reads 1. No 1 anywhere means -1.',
  mode: 'Count the costs once, touch the cell with the biggest count to pick the mode, then walk the shelf: e collects a book at that cost, x skips the rest.',
  custom:
    'Count s once, then walk the order string: e pours a cell out (all its copies at once), x skips a letter s never had. The rack keys the order never named come out after, in rack order.',
};

/**
 * The restock clause is only true of a board that checks SEVERAL demands
 * against one tally — a single-demand rung never restocks, so it is not told
 * about a step it will not take.
 */
function modeDetail(level: TallyLevel): string {
  const detail = MODE_DETAIL[level.mode];
  return level.mode === 'spend' && level.demands.length > 1
    ? `${detail} Every word starts from the full tally again.`
    : detail;
}

export function IntroCard() {
  const game = useTallyGame();
  const { level } = game;

  return <DojoGameIntro game={game} keys={keyLegendFor(level.mode)} detail={modeDetail(level)} />;
}
