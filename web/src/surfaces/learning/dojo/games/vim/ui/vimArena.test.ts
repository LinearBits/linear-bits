import { describe, expect, it } from 'vitest';
import { pressableShortcuts } from '@/surfaces/learning/dojo/ui/DojoControlDock';
import { VIM_LEVELS, getVimLevel } from '../engine/levels';
import { createInputMachine } from '../engine/vimInput';
import { vimControls, vimLevelDetail } from './vimArena';

function level(id: string) {
  const found = getVimLevel(id);
  if (!found) throw new Error(`no Vim level ${id}`);
  return found;
}

function capKeys(steps: ReturnType<typeof vimControls>): string[] {
  return steps.flatMap(([key]) => pressableShortcuts(key).map((press) => press.key));
}

describe('vimLevelDetail', () => {
  it('names the motions a level introduces, with what each one does', () => {
    expect(vimLevelDetail(['h', 'j'])).toBe('New keys: h (move left) · j (move down)');
  });

  it('leaves the rule line to the lesson when nothing is new', () => {
    expect(vimLevelDetail([])).toBeUndefined();
  });
});

describe('vimControls', () => {
  it('offers exactly the level’s motions, then reset and hint', () => {
    expect(capKeys(vimControls(level('basic-01'), createInputMachine()))).toEqual([
      'h',
      'j',
      'k',
      'l',
      'Escape',
      '?',
    ]);
  });

  it('sends gg whole and turns nG into a count row', () => {
    const jump = VIM_LEVELS.find((entry) => entry.allowed.includes('nG'));
    if (!jump) throw new Error('no nG level');
    const keys = capKeys(vimControls(jump, createInputMachine()));
    expect(keys).toContain('gg');
    expect(keys).toContain('G');
    expect(keys).toEqual(expect.arrayContaining(['1', '5', '9']));
    expect(keys).not.toContain('nG');
  });

  it('switches to the maze’s characters while a find waits for its target', () => {
    const find = VIM_LEVELS.find((entry) => entry.allowed.includes('f'));
    if (!find) throw new Error('no find level');
    const keys = capKeys(vimControls(find, { countStr: '', pending: 'f' }));
    expect(keys.at(-1)).toBe('Escape');
    expect(keys.length).toBeGreaterThan(1);
    expect(keys).not.toContain('#');
    expect(keys).not.toContain('.');
  });
});
