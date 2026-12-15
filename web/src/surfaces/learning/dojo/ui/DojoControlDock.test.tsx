/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest';
import { activateShortcut, compactShortcutHelp, pressableShortcuts } from './DojoControlDock';

describe('compactShortcutHelp', () => {
  it('keeps the first clause and shortens restart', () => {
    expect(compactShortcutHelp('save next — before anything else')).toBe('save next');
    expect(compactShortcutHelp('wire curr backwards to prev')).toBe('wire curr backwards to prev');
    expect(compactShortcutHelp('walk curr forward to the saved node')).toBe(
      'walk curr forward to the saved node',
    );
    expect(compactShortcutHelp('restart the level')).toBe('restart');
    expect(compactShortcutHelp('pop the stack top')).toBe('pop the stack top');
  });
});

describe('pressableShortcuts', () => {
  it('maps glyphs, aliases, and ranges onto keyboard keys', () => {
    expect(pressableShortcuts('&')).toEqual([{ label: '&', key: '&' }]);
    expect(pressableShortcuts('↵')).toEqual([{ label: '↵', key: 'Enter' }]);
    expect(pressableShortcuts('esc')).toEqual([{ label: 'esc', key: 'Escape' }]);
    expect(pressableShortcuts('⌫')).toEqual([{ label: '⌫', key: 'Backspace' }]);
    expect(pressableShortcuts('^ / x').map((press) => press.key)).toEqual(['^', 'x']);
    expect(pressableShortcuts('= or e').map((press) => press.key)).toEqual(['=', 'e']);
    expect(pressableShortcuts('←/→').map((press) => press.key)).toEqual([
      'ArrowLeft',
      'ArrowRight',
    ]);
    expect(pressableShortcuts('[ ]').map((press) => press.key)).toEqual(['[', ']']);
    expect(pressableShortcuts('0–9').map((press) => press.key)).toEqual([
      '0',
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
      '8',
      '9',
    ]);
    expect(pressableShortcuts('0-9 -').map((press) => press.key)).toEqual([
      '0',
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
      '8',
      '9',
      '-',
    ]);
    expect(pressableShortcuts('a–z').map((press) => press.key)).toEqual(
      'abcdefghijklmnopqrstuvwxyz'.split(''),
    );
    expect(pressableShortcuts('− / c').map((press) => press.key)).toEqual(['-', 'c']);
    expect(pressableShortcuts(', .').map((press) => press.key)).toEqual([',', '.']);
  });
});

describe('activateShortcut', () => {
  it('sends a shortcut click through the same keydown path as the keyboard', () => {
    const keys: string[] = [];
    const onKey = (event: KeyboardEvent) => keys.push(event.key);
    window.addEventListener('keydown', onKey);
    const button = document.createElement('button');
    for (const legend of ['&', '^ / x', '↵', 'esc', '0–9']) {
      const presses = pressableShortcuts(legend);
      activateShortcut(presses[presses.length - 1]!.key, button);
    }
    expect(keys).toEqual(['&', 'x', 'Enter', 'Escape', '9']);
    window.removeEventListener('keydown', onKey);
  });
});
