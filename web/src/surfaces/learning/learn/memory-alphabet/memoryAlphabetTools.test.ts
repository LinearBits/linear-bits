import { describe, expect, it } from 'vitest';
import { encodeMemoryAlphabetPersonal } from '@/lib/memory/memoryAlphabetPersonal';
import {
  composeRoomScene,
  DEFAULT_ROOM_CUES,
  matchingPegOptions,
  shuffleRoomCues,
} from './memoryAlphabetTools';
import { pegById } from './pegs';

describe('alphabet object discovery', () => {
  it('finds unchosen alternatives and respects their connection types', () => {
    const peg = pegById('a')!;
    expect(matchingPegOptions(peg, 'a-anchor', 'avocado', 'initial').map((o) => o.id)).toEqual([
      'a-avocado',
    ]);
    expect(matchingPegOptions(peg, undefined, 'avocado', 'shape')).toEqual([]);
    expect(matchingPegOptions(pegById('z')!, undefined, 'bridge', 'shape')[0]?.id).toBe('z-zap');
  });
  it('includes a personal picture without leaking it to another symbol', () => {
    const id = encodeMemoryAlphabetPersonal('a', {
      name: 'My attic',
      emoji: '🏠',
      why: 'A place I know',
    })!;
    expect(matchingPegOptions(pegById('a')!, id, 'attic', 'personal')[0]?.id).toBe(id);
    expect(matchingPegOptions(pegById('b')!, id, 'attic', 'personal')).toEqual([]);
  });
});

describe('room scene composition', () => {
  it('carries the chosen object, memory, place and time into a saveable hook', () => {
    const scene = composeRoomScene(
      'Zigzag bridge',
      'Bring notebook',
      { ...DEFAULT_ROOM_CUES, room: 1, place: 2, time: '17:30', action: 1 },
      'en',
    );
    expect(scene).toContain('Tomorrow at 17:30');
    expect(scene).toContain('in my kitchen');
    expect(scene).toContain('Zigzag bridge by the window');
    expect(scene).toContain('Balance “Bring notebook”');
  });
  it('keeps each supported language within the stored hook limit', () => {
    for (const language of ['en', 'es', 'fr', 'ar'] as const) {
      const scene = composeRoomScene('A'.repeat(60), 'B'.repeat(120), DEFAULT_ROOM_CUES, language);
      expect(scene.length).toBeLessThanOrEqual(400);
      expect(scene).toContain('08:00');
      expect(scene).toContain('B'.repeat(120));
    }
  });
  it('shuffles each cue away from its current value and stays in bounds', () => {
    for (const random of [() => 0, () => 0.999]) {
      const changed = shuffleRoomCues(DEFAULT_ROOM_CUES, random);
      for (const key of ['room', 'place', 'day', 'action', 'time'] as const)
        expect(changed[key]).not.toBe(DEFAULT_ROOM_CUES[key]);
      expect(composeRoomScene('Bridge', 'Memory', changed, 'en')).not.toContain('undefined');
    }
  });
});
