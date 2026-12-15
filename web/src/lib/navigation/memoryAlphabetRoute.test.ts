/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it } from 'vitest';
import {
  isMemoryAlphabetHash,
  parseMemoryAlphabetHash,
  writeMemoryAlphabetHash,
} from './memoryAlphabetRoute';

beforeEach(() => {
  window.history.replaceState(null, '', '/learn/memory-alphabet');
});

describe('memoryAlphabetRoute', () => {
  it('parses studio modes on the alphabet route only', () => {
    expect(parseMemoryAlphabetHash('', '/learn/memory-alphabet')).toEqual({ mode: 'build' });
    expect(parseMemoryAlphabetHash('#build', '/learn/memory-alphabet')).toEqual({ mode: 'build' });
    expect(parseMemoryAlphabetHash('#room', '/learn/memory-alphabet')).toEqual({ mode: 'room' });
    // The split board it named is gone; old links land on the build studio.
    expect(parseMemoryAlphabetHash('#classic-board', '/learn/memory-alphabet')).toEqual({
      mode: 'build',
    });
    expect(parseMemoryAlphabetHash('#room', '/learn/plans')).toBeNull();
    expect(isMemoryAlphabetHash('#spell', '/learn/memory-alphabet')).toBe(true);
  });

  it('treats unknown hashes as build', () => {
    expect(parseMemoryAlphabetHash('#not-a-mode', '/learn/memory-alphabet')).toEqual({
      mode: 'build',
    });
  });

  it('writes studio modes, replacing the retired classic-board hash', () => {
    writeMemoryAlphabetHash('stories');
    expect(window.location.hash).toBe('#stories');

    writeMemoryAlphabetHash('build');
    expect(window.location.hash).toBe('');

    window.history.replaceState(null, '', '/learn/memory-alphabet#classic-board');
    writeMemoryAlphabetHash('drill');
    expect(window.location.hash).toBe('#drill');
  });
});
