import { describe, expect, it } from 'vitest';
import { funcLineTone } from './snippetMeta';

describe('funcLineTone', () => {
  it('reads a node snippet as JavaScript, like the editor and runner alias tables do', () => {
    expect(funcLineTone('function solve(nums) {', 'node')).toBe('hl-line-entry');
    expect(funcLineTone('function solve(nums) {', 'javascript')).toBe('hl-line-entry');
  });
});
