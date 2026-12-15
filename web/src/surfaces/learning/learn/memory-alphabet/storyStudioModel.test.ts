import { describe, expect, it } from 'vitest';
import { encodeMemoryAlphabetPersonal } from '@/lib/memory/memoryAlphabetPersonal';
import { STORY_LIMITS } from '@/store/user-prefs/memoryAlphabetStories';
import {
  chunkStoryDigits,
  generateStoryScene,
  resolveStoryCast,
  storyFrames,
} from './storyStudioModel';

describe('number story model', () => {
  const cast = resolveStoryCast('moon-diner', {});
  it('preserves leading zeros, repeated cues and chunk order across digit scripts', () => {
    const frames = storyFrames('٠٠-٧ ٣۱۴', cast, 2);
    expect(frames.map((frame) => frame.digit).join('')).toBe('007314');
    expect(frames.map((frame) => frame.group)).toEqual([0, 0, 1, 1, 2, 2]);
    expect(frames[0]!.option).toBe(frames[1]!.option);
    expect(chunkStoryDigits('0010203', 3)).toEqual(['001', '020', '3']);
  });
  it('rejects invalid input and unavailable snapshot pictures instead of changing their meaning', () => {
    for (const digits of ['12a3', '1.5', '', '1'.repeat(33)]) {
      expect(storyFrames(digits, cast, 1)).toEqual([]);
      expect(
        generateStoryScene({ digits, cast, themeId: 'moon-diner', intensity: 'silly' }),
      ).toBeNull();
    }
    expect(storyFrames('00', { n0: 'n0-retired-picture' }, 1)).toEqual([]);
  });
  it('snapshots personal defaults and applies an override to every occurrence', () => {
    const choices = { n0: cast.n0! };
    const snapshot = resolveStoryCast('personal', choices);
    choices.n0 = 'n0-undersea-heist';
    expect(snapshot.n0).toBe(cast.n0);
    expect(Object.keys(snapshot)).toHaveLength(10);
    const changed = resolveStoryCast('moon-diner', {}, { n0: 'n0-undersea-heist' });
    expect(
      storyFrames('010', changed, 1)
        .filter((frame) => frame.digit === '0')
        .map((frame) => frame.option.id),
    ).toEqual(['n0-undersea-heist', 'n0-undersea-heist']);
    expect(cast.n0).toBe('n0-moon-diner');
  });
  it('remixes deterministic actions and changes intensity within the scenes without changing cast', () => {
    const input = {
      digits: '0012',
      cast,
      themeId: 'moon-diner' as const,
      intensity: 'silly' as const,
    };
    const scene = generateStoryScene(input)!;
    expect(generateStoryScene(input)).toBe(scene);
    expect(generateStoryScene({ ...input, remix: 1 })).not.toBe(scene);
    expect(scene.match(/squeaky clown shoes/g)).toHaveLength(1);
    expect(scene).toContain('another Donut astronaut');
    const gentle = generateStoryScene({ ...input, intensity: 'gentle' })!.split('\n\n')[1]!;
    const wild = generateStoryScene({ ...input, intensity: 'wild' })!.split('\n\n')[1]!;
    expect(gentle).not.toBe(wild);
    expect(gentle).toContain('quiet chime');
    expect(wild).toContain('rainbow fireworks');
    expect(cast.n0).toBe('n0-moon-diner');
  });
  it.each([
    ['en', 'another Donut astronaut'],
    ['es', 'otra versión de Donut astronaut'],
    ['fr', 'une autre version de Donut astronaut'],
    ['ar', 'نسخة أخرى من Donut astronaut'],
  ] as const)('distinguishes adjacent matching pictures in %s', (language, nextName) => {
    const scene = generateStoryScene({
      digits: '00',
      cast,
      themeId: 'moon-diner',
      intensity: 'silly',
      language,
    })!;
    expect(scene).toContain(nextName);
    expect(scene).not.toContain('{name}');
  });
  it('fits all 32 full-length personal names in saved scenes without truncating any occurrence', () => {
    const personal = Object.fromEntries(
      Array.from({ length: 10 }, (_, digit) => [
        `n${digit}`,
        encodeMemoryAlphabetPersonal(`n${digit}`, {
          name: `${digit} ${'x'.repeat(58)}`,
          emoji: '🐈',
          why: '',
        })!,
      ]),
    );
    const digits = '01234567890123456789012345678901';
    const scene = generateStoryScene({
      digits,
      cast: personal,
      themeId: 'personal',
      intensity: 'wild',
    })!;
    expect(scene).toBeTruthy();
    expect(scene.length).toBeLessThanOrEqual(STORY_LIMITS.maxSceneLength);
    const actionLines = scene.split('\n\n')[1]!.split('\n');
    expect(actionLines).toHaveLength(32);
    for (const [index, frame] of storyFrames(digits, personal, 1).entries())
      expect(actionLines[index]).toMatch(new RegExp(`^${frame.option.name}`));
  });
  it.each(['en', 'es', 'fr', 'ar'] as const)(
    'creates a grammatical single-picture finale in %s with no unresolved token',
    (language) => {
      const scene = generateStoryScene({
        digits: '0',
        cast,
        themeId: 'moon-diner',
        intensity: 'gentle',
        language,
      })!;
      expect(scene).not.toContain('{next}');
      expect(scene.split('\n\n')[1]!.split('\n')).toHaveLength(1);
      expect(scene).toContain(storyFrames('0', cast, 1)[0]!.option.name);
    },
  );
});
