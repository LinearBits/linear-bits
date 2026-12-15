import { describe, expect, it } from 'vitest';
import { BIGO_CITY_CAST_IDS } from '@/surfaces/marketing/home/city/bigOCityCast';
import { normalizeLearningProfile } from '../learningInsights';
import {
  DEFAULT_COMPANION_ID,
  companionLine,
  companionSalute,
  companionSignature,
  companionState,
  normalizeCompanionId,
  normalizeCompanionVoice,
  normalizeLearnerName,
  type CompanionSignals,
} from './learnCompanion';

const SIGNALS: CompanionSignals = {
  firstRun: false,
  dueCount: 0,
  stepsDone: 1,
  stepsTotal: 3,
  todayMinutes: 25,
  streak: 4,
};

describe('learnCompanion', () => {
  it('defaults every learner to Buffer, the turtle', () => {
    expect(DEFAULT_COMPANION_ID).toBe('buffer');
    expect(normalizeCompanionId(undefined)).toBe('buffer');
    expect(normalizeCompanionId('not-a-guide')).toBe('buffer');
    expect(normalizeCompanionId('constructor')).toBe('buffer');
    expect(normalizeCompanionId('dex')).toBe('dex');
  });

  it('falls back to the coach voice on junk and bounds the learner name', () => {
    expect(normalizeCompanionVoice('shouting')).toBe('coach');
    expect(normalizeCompanionVoice('story')).toBe('story');
    expect(normalizeLearnerName('  Ada  ')).toBe('Ada');
    expect(normalizeLearnerName('x'.repeat(60))).toHaveLength(24);
    expect(normalizeLearnerName(42)).toBe('');
  });

  it('ranks the four states: first run, then reviews, then a cleared queue', () => {
    expect(companionState({ ...SIGNALS, firstRun: true, dueCount: 9 })).toBe('cold');
    expect(companionState({ ...SIGNALS, dueCount: 2, stepsDone: 3 })).toBe('review');
    expect(companionState({ ...SIGNALS, stepsDone: 3 })).toBe('clear');
    expect(companionState(SIGNALS)).toBe('open');
    // An empty queue is not a finished one.
    expect(companionState({ ...SIGNALS, stepsDone: 0, stepsTotal: 0 })).toBe('open');
  });

  it('speaks the coach voice in the page’s own numbers', () => {
    expect(companionLine('buffer', 'coach', SIGNALS)).toBe(
      '2 steps left today. Your plan adds about 25 minutes.',
    );
    expect(companionLine('buffer', 'coach', { ...SIGNALS, dueCount: 1 })).toBe(
      '1 review is due first. Your plan adds about 25 minutes.',
    );
    expect(companionLine('buffer', 'coach', { ...SIGNALS, dueCount: 2 })).toBe(
      '2 reviews are due first. Your plan adds about 25 minutes.',
    );
    expect(companionLine('buffer', 'coach', { ...SIGNALS, todayMinutes: 0 })).toBe(
      '2 steps left today.',
    );
    expect(companionLine('buffer', 'coach', { ...SIGNALS, dueCount: 1, todayMinutes: 0 })).toBe(
      '1 review is due first.',
    );
    expect(companionLine('buffer', 'coach', { ...SIGNALS, todayMinutes: 1 })).toBe(
      '2 steps left today. Your plan adds about 1 minute.',
    );
    expect(companionLine('buffer', 'coach', { ...SIGNALS, stepsDone: 3 })).toBe(
      'Today’s queue is clear · 4 days in a row.',
    );
    expect(companionLine('buffer', 'coach', { ...SIGNALS, stepsTotal: 0, stepsDone: 0 })).toBe(
      'Nothing queued right now.',
    );
  });

  it('swaps wording — never claims — between voices, and says nothing when quiet', () => {
    const story = companionLine('tya', 'story', { ...SIGNALS, dueCount: 2 });
    expect(story).toBe('Pop the old clues first — they’re falling out of order.');
    expect(companionLine('tya', 'story', SIGNALS)).not.toBe(story);
    expect(companionLine('tya', 'quiet', SIGNALS)).toBeNull();
  });

  it('gives every cast member a script', () => {
    for (const id of BIGO_CITY_CAST_IDS) {
      expect(companionSignature(id)).toBeTruthy();
      for (const signals of [
        { ...SIGNALS, firstRun: true },
        { ...SIGNALS, dueCount: 3 },
        { ...SIGNALS, stepsDone: 3 },
        SIGNALS,
      ]) {
        expect(companionLine(id, 'story', signals)).toBeTruthy();
      }
    }
  });

  it('greets by hour, and by name only when there is one', () => {
    expect(companionSalute('Ada', 9)).toBe('Good morning, Ada.');
    expect(companionSalute('', 13)).toBe('Good afternoon.');
    expect(companionSalute('', 20)).toBe('Good evening.');
    expect(companionSalute('', 2)).toBe('Working late.');
  });

  it('is carried by the learning profile, defaulting badges on', () => {
    const fresh = normalizeLearningProfile(null);
    expect(fresh.guideId).toBe('buffer');
    expect(fresh.guideVoice).toBe('coach');
    expect(fresh.guideChips).toBe(true);

    const chosen = normalizeLearningProfile({
      guideId: 'quest',
      guideVoice: 'story',
      learnerName: 'Ada',
      guideChips: false,
    });
    expect(chosen.guideId).toBe('quest');
    expect(chosen.guideVoice).toBe('story');
    expect(chosen.learnerName).toBe('Ada');
    expect(chosen.guideChips).toBe(false);
  });
});
