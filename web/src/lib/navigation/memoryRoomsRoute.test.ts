/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  bindMemoryRoomsUrlHost,
  isMemoryRoomsFoyerTarget,
  isPlainMemoryRoomTarget,
  isMemoryRoomsHash,
  memoryRoomsHashBody,
  parseMemoryRoomsHash,
  writeMemoryRoomsHash,
  type MemoryRoomsHashTarget,
} from './memoryRoomsRoute';

beforeEach(() => {
  window.history.replaceState(null, '', '/learn/memory/rooms');
});

describe('memoryRoomsRoute', () => {
  it('answers only on the memory rooms route', () => {
    expect(isMemoryRoomsHash('#p/two-sum', '/learn/memory/rooms')).toBe(true);
    expect(isMemoryRoomsHash('', '/learn/memory/rooms')).toBe(true);
    expect(isMemoryRoomsHash('', '/learn/memory/rooms/two-sum')).toBe(true);
    // Legacy route also parses during client-side migration; nested legacy paths do not.
    expect(isMemoryRoomsHash('#p/two-sum', '/learn/memory-rooms')).toBe(true);
    expect(isMemoryRoomsHash('', '/learn/memory-rooms/two-sum')).toBe(false);
    expect(isMemoryRoomsHash('#p/two-sum', '/learn/plans')).toBe(false);
    expect(parseMemoryRoomsHash('#p/two-sum', '/learn/plans')).toBeNull();
  });

  it.each([
    { hash: '', expected: { view: 'room' } },
    { hash: '#', expected: { view: 'room' } },
    { hash: '#p/two-sum', expected: { problemId: 'two-sum', view: 'room' } },
    {
      hash: '#p/two-sum/plate/technique-two-pointers',
      expected: { problemId: 'two-sum', roomId: 'technique-two-pointers', view: 'room' },
    },
    {
      hash: '#p/two-sum/vs/three-sum',
      expected: { problemId: 'two-sum', compareId: 'three-sum', view: 'room' },
    },
    { hash: '#p/two-sum/code', expected: { problemId: 'two-sum', view: 'code' } },
    {
      hash: '#p/prep-sliding-window-minimum-window-substring',
      expected: { problemId: 'minimum-window-substring-core', view: 'room' },
    },
    {
      hash: '#p/two-sum/code/three-sum',
      expected: { problemId: 'two-sum', compareId: 'three-sum', view: 'code' },
    },
    // The due queue is a flag over the same grammar, not a second grammar.
    { hash: '#due', expected: { due: true, view: 'room' } },
    { hash: '#due/p/two-sum', expected: { due: true, problemId: 'two-sum', view: 'room' } },
    {
      hash: '#due/p/two-sum/vs/three-sum',
      expected: { due: true, problemId: 'two-sum', compareId: 'three-sum', view: 'room' },
    },
    { hash: '#due/p/two-sum/code', expected: { due: true, problemId: 'two-sum', view: 'code' } },
  ])('parses $hash', ({ hash, expected }) => {
    expect(parseMemoryRoomsHash(hash, '/learn/memory-rooms')).toEqual(expected);
  });

  it('treats a bare or unrecognised hash as the foyer', () => {
    expect(isMemoryRoomsFoyerTarget({ view: 'room' })).toBe(true);
    expect(isMemoryRoomsFoyerTarget({ due: true, view: 'room' })).toBe(false);
    expect(isMemoryRoomsFoyerTarget({ problemId: 'two-sum', view: 'room' })).toBe(false);
    expect(isMemoryRoomsFoyerTarget({ scope: { kind: 'topic', id: 'arrays' }, view: 'room' })).toBe(
      false,
    );
  });

  it('degrades an unrecognised hash to the foyer instead of 404ing', () => {
    expect(parseMemoryRoomsHash('#g/vim/1', '/learn/memory-rooms')).toEqual({ view: 'room' });
    expect(parseMemoryRoomsHash('#p/', '/learn/memory-rooms')).toEqual({ view: 'room' });
    // A dangling comparison keeps the room it does know about.
    expect(parseMemoryRoomsHash('#p/two-sum/vs', '/learn/memory-rooms')).toEqual({
      problemId: 'two-sum',
      view: 'room',
    });
    expect(parseMemoryRoomsHash('#p/two-sum/nonsense', '/learn/memory-rooms')).toEqual({
      problemId: 'two-sum',
      view: 'room',
    });
  });

  it.each([
    { target: { view: 'room' }, body: '' },
    { target: { problemId: '  ', view: 'room' }, body: '' },
    { target: { problemId: 'two-sum', view: 'room' }, body: 'p/two-sum' },
    {
      target: { problemId: 'two-sum', roomId: 'technique-two-pointers', view: 'room' },
      body: 'p/two-sum/plate/technique-two-pointers',
    },
    {
      target: { problemId: 'two-sum', compareId: 'three-sum', view: 'room' },
      body: 'p/two-sum/vs/three-sum',
    },
    { target: { problemId: 'two-sum', view: 'code' }, body: 'p/two-sum/code' },
    {
      target: { problemId: 'two-sum', compareId: 'three-sum', view: 'code' },
      body: 'p/two-sum/code/three-sum',
    },
    // A bodyless target has no problem to compare against either.
    { target: { compareId: 'three-sum', view: 'code' }, body: '' },
    // The due flag survives with or without a door to stand at.
    { target: { due: true, view: 'room' }, body: 'due' },
    { target: { due: true, problemId: 'two-sum', view: 'room' }, body: 'due/p/two-sum' },
    {
      target: { due: true, problemId: 'two-sum', compareId: 'three-sum', view: 'room' },
      body: 'due/p/two-sum/vs/three-sum',
    },
  ] as { target: MemoryRoomsHashTarget; body: string }[])(
    'builds the hash body $body',
    ({ target, body }) => {
      expect(memoryRoomsHashBody(target)).toBe(body);
    },
  );

  it.each([
    { problemId: 'two-sum', view: 'room' },
    { problemId: 'two-sum', roomId: 'technique-two-pointers', view: 'room' },
    { problemId: 'two-sum', compareId: 'three-sum', view: 'room' },
    { problemId: 'two-sum', view: 'code' },
    { problemId: 'two-sum', compareId: 'three-sum', view: 'code' },
    // Encoding survives the `/` split, so ids with separators round-trip whole.
    { problemId: 'a b/c', view: 'room' },
    { problemId: 'a b/c', compareId: 'd/e', view: 'code' },
    { due: true, problemId: 'two-sum', view: 'room' },
    { due: true, problemId: 'two-sum', compareId: 'three-sum', view: 'code' },
  ] as MemoryRoomsHashTarget[])('round-trips %o through memoryRoomsHashBody', (target) => {
    const body = memoryRoomsHashBody(target);
    expect(parseMemoryRoomsHash(`#${body}`, '/learn/memory-rooms')).toEqual(target);
  });

  it('writes the memory rooms route without stacking history by default', () => {
    const before = window.history.length;
    writeMemoryRoomsHash({ problemId: 'quick-sort', view: 'room' });
    expect(window.location.pathname).toBe('/learn/memory/rooms');
    expect(decodeURIComponent(window.location.hash)).toBe('#p/quick-sort');
    expect(window.history.length).toBe(before);

    writeMemoryRoomsHash({ problemId: 'quick-sort', compareId: 'merge-sort', view: 'code' });
    expect(decodeURIComponent(window.location.hash)).toBe('#p/quick-sort/code/merge-sort');

    writeMemoryRoomsHash({ view: 'room' });
    expect(window.location.hash).toBe('');
  });

  it('pushes a history entry for a deliberate jump', () => {
    const before = window.history.length;
    writeMemoryRoomsHash({ problemId: 'quick-sort', view: 'room' }, { replace: false });
    expect(window.history.length).toBe(before + 1);
  });

  it('refuses to write from another route — entering belongs to enterMemory', () => {
    window.history.replaceState(null, '', '/learn/studio');
    writeMemoryRoomsHash({ problemId: 'quick-sort', view: 'room' });
    expect(window.location.pathname).toBe('/learn/studio');
    expect(window.location.hash).toBe('');
  });
});

describe('a page that shows one room at its own URL', () => {
  it('reads the door through the bound host, only for the address bar, until unbound', () => {
    window.history.replaceState(null, '', '/learn/problems/two-sum-sorted');
    const write = vi.fn();
    const unbind = bindMemoryRoomsUrlHost({
      read: () => ({ problemId: 'two-sum-sorted', view: 'room' }),
      write,
    });
    expect(parseMemoryRoomsHash('', '/learn/problems/two-sum-sorted')?.problemId).toBe(
      'two-sum-sorted',
    );
    // A pasted URL elsewhere is not the host's page.
    expect(parseMemoryRoomsHash('', '/learn/problems/subsets')).toBeNull();
    writeMemoryRoomsHash({ problemId: 'subsets', view: 'room' }, { replace: false });
    expect(write).toHaveBeenCalledWith({ problemId: 'subsets', view: 'room' }, { replace: false });
    unbind();
    expect(parseMemoryRoomsHash('', '/learn/problems/two-sum-sorted')).toBeNull();
  });

  it('calls a target plain only when a problem path can carry all of it', () => {
    expect(isPlainMemoryRoomTarget({ problemId: 'a', view: 'room' })).toBe(true);
    expect(isPlainMemoryRoomTarget({ problemId: 'a', view: 'code' })).toBe(false);
    expect(isPlainMemoryRoomTarget({ problemId: 'a', compareId: 'b', view: 'room' })).toBe(false);
    expect(isPlainMemoryRoomTarget({ problemId: 'a', due: true, view: 'room' })).toBe(false);
    expect(isPlainMemoryRoomTarget({ problemId: 'a', roomId: 'p', view: 'room' })).toBe(false);
    expect(isPlainMemoryRoomTarget({ view: 'room' })).toBe(false);
  });
});
