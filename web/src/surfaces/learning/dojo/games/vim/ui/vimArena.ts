import type { DojoStep } from '@/surfaces/learning/dojo/ui/DojoStage';
import { MOTION_HELP, type VimLevel } from '../engine/levels';
import type { InputMachine } from '../engine/vimInput';
import type { VimMotionKind } from '../engine/vimMotions';

/** The level's rule line on the mission card: the motions it introduces. */
export function vimLevelDetail(newKeys: readonly VimMotionKind[]): string | undefined {
  if (!newKeys.length) return undefined;
  return `New keys: ${newKeys.map((kind) => `${kind} (${MOTION_HELP[kind]})`).join(' · ')}`;
}

/** The characters a find motion can land on: everything in the maze but walls and floor. */
function findTargets(grid: readonly string[]): string[] {
  const chars = new Set<string>();
  for (const row of grid) {
    for (const ch of row) {
      if (ch !== '#' && ch !== '.' && ch !== '@' && ch !== ' ') chars.add(ch);
    }
  }
  return [...chars].sort();
}

/**
 * The controller's keys for a Vim level: its motions, a count when it teaches
 * `nG`, and reset and hint. While f/F/t/T waits for its target the keys become
 * the maze's characters, so a find can be finished without a keyboard.
 */
export function vimControls(level: VimLevel, machine: InputMachine): DojoStep[] {
  if (machine.pending && machine.pending !== 'g') {
    const targets = findTargets(level.grid);
    return [
      ...(targets.length
        ? [[targets.join(' / '), `${machine.pending} lands on this character`] as DojoStep]
        : []),
      ['esc', 'cancel the find'],
    ];
  }
  const steps: DojoStep[] = level.allowed
    .filter((kind) => kind !== 'nG')
    .map((kind) => [kind, MOTION_HELP[kind]]);
  if (level.allowed.includes('nG')) steps.push(['1–9', 'count: the line G jumps to']);
  steps.push(['esc', 'back to the start'], ['?', 'show a hint']);
  return steps;
}
