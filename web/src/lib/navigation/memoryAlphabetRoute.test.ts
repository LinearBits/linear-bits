/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it } from 'vitest';
import {
  isMemoryAlphabetHash,
  parseMemoryAlphabetHash,
  writeMemoryAlphabetHash,
} from './memoryAlphabetRoute';

beforeEach(() => {
  window.history.replaceState(null, '', '/learn/memory/recall?view=alphabet');
});

describe('memoryAlphabetRoute', () => {
  it('parses studio modes on the memory recall route only', () => {
    expect(parseMemoryAlphabetHash('', '/learn/memory/recall')).toEqual({ mode: 'build' });
    expect(parseMemoryAlphabetHash('#build', '/learn/memory/recall')).toEqual({ mode: 'build' });
    expect(parseMemoryAlphabetHash('#stories', '/learn/memory/recall')).toEqual({
      mode: 'stories',
    });
    // Retired #room and #classic-board hashes degrade to the build studio.
    expect(parseMemoryAlphabetHash('#room', '/learn/memory/recall')).toEqual({ mode: 'build' });
    expect(parseMemoryAlphabetHash('#classic-board', '/learn/memory/recall')).toEqual({
      mode: 'build',
    });
    expect(parseMemoryAlphabetHash('#stories', '/learn/memory-alphabet')).toEqual({
      mode: 'stories',
    });
    expect(parseMemoryAlphabetHash('#stories', '/learn/plans')).toBeNull();
    expect(isMemoryAlphabetHash('#spell', '/learn/memory/recall')).toBe(true);
  });

  it('treats unknown hashes as build', () => {
    expect(parseMemoryAlphabetHash('#not-a-mode', '/learn/memory/recall')).toEqual({
      mode: 'build',
    });
  });

  it('writes studio modes onto /learn/memory/recall?view=alphabet', () => {
    writeMemoryAlphabetHash('stories');
    expect(window.location.pathname).toBe('/learn/memory/recall');
    expect(window.location.search).toBe('?view=alphabet');
    expect(window.location.hash).toBe('#stories');

    writeMemoryAlphabetHash('build');
    expect(window.location.hash).toBe('');

    window.history.replaceState(null, '', '/learn/memory/recall?view=alphabet#classic-board');
    writeMemoryAlphabetHash('drill');
    expect(window.location.hash).toBe('#drill');
  });
});
