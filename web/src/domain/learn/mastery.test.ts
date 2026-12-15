import { describe, expect, it } from 'vitest';
import { masteryBand, proficiency } from '@/lib/mastery/proficiency';
import { bandOf, proficiencyInputFor, proficiencyOf } from './mastery';
import type { ItemStat, ReviewCard } from './ports';

const DAY_MS = 86_400_000;
const NOW = 1_700_000_000_000;

const stat: ItemStat = { attempts: 4, correct: 3, mastered: false };
const card: ReviewCard = { due: NOW + DAY_MS, stability: 12, reps: 3, last: NOW - 6 * DAY_MS };

describe('proficiencyInputFor', () => {
  it('maps card and stat fields, deriving elapsed days from the last review', () => {
    expect(proficiencyInputFor(card, stat, NOW)).toEqual({
      stability: 12,
      elapsedDays: 6,
      reps: 3,
      attempts: 4,
      correct: 3,
    });
  });

  it('defaults to zeros when the card or stat is missing', () => {
    expect(proficiencyInputFor(undefined, undefined, NOW)).toEqual({
      stability: 0,
      elapsedDays: 0,
      reps: 0,
      attempts: 0,
      correct: 0,
    });
  });

  it('treats an absent last review as zero elapsed days', () => {
    expect(proficiencyInputFor({ due: NOW, stability: 5, reps: 1 }, stat, NOW).elapsedDays).toBe(0);
  });

  it('clamps a future last review to zero elapsed days', () => {
    const future: ReviewCard = { ...card, last: NOW + DAY_MS };
    expect(proficiencyInputFor(future, stat, NOW).elapsedDays).toBe(0);
  });
});

describe('proficiencyOf / bandOf', () => {
  it('composes lib/mastery on the mapped input', () => {
    const p = proficiencyOf(card, stat, NOW);
    expect(p).toBe(proficiency(proficiencyInputFor(card, stat, NOW)));
    expect(bandOf(card, stat, NOW)).toBe(masteryBand(p));
  });

  it('caps an unreviewed item below Proficient regardless of accuracy', () => {
    const perfect: ItemStat = { attempts: 10, correct: 10, mastered: true };
    expect(bandOf(undefined, perfect, NOW)).not.toBe('Proficient');
    expect(bandOf(undefined, perfect, NOW)).not.toBe('Mastered');
  });

  it('credits canonical runPassed solutions with zero quiz attempts toward proficiency and Mastered band', () => {
    const runOnlyStat: ItemStat = { attempts: 0, correct: 0, mastered: true, runPassed: true };
    const strongCard: ReviewCard = {
      due: NOW + 30 * DAY_MS,
      stability: 45,
      reps: 5,
      last: NOW - DAY_MS,
    };
    expect(proficiencyInputFor(strongCard, runOnlyStat, NOW)).toMatchObject({
      attempts: 1,
      correct: 1,
    });
    expect(bandOf(strongCard, runOnlyStat, NOW)).toBe('Mastered');
  });
});
