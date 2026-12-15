// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { announceAccountStateCleared } from '@/lib/session/accountStateCleared';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { markPendingGuestMigration } from '@/hooks/guestMigrationGate';
import {
  adoptTemporaryReflection,
  completeStudioStage,
  loadStudioJourney,
  normalizeStudioJourney,
  reflectionRecommendation,
  saveStudioReflection,
  saveStudioReflectionDraft,
} from './studioJourney';

describe('studio journey', () => {
  beforeEach(() => localStorage.clear());

  it('deduplicates completion evidence and bounds reflection fields', () => {
    const record = normalizeStudioJourney({
      completed: ['overview', 'run', 'overview', 9],
      reflection: {
        takeaway: ' invariant ',
        friction: 'edge case',
        confidence: 12,
        updatedAt: 10,
      },
    });

    expect(record.completed).toEqual(['overview', 'run']);
    expect(record.reflection).toEqual({
      takeaway: 'invariant',
      friction: 'edge case',
      confidence: 5,
      updatedAt: 10,
    });
  });

  it('keeps Reflect completion separate from Overview', () => {
    const record = normalizeStudioJourney({ completed: ['reflect'] });
    expect(record.completed).toEqual(['reflect']);

    expect(completeStudioStage('problem-reflect', 'reflect').completed).toEqual(['reflect']);
  });

  it('turns confidence into a concrete next action', () => {
    expect(reflectionRecommendation(2)).toContain('Build');
    expect(reflectionRecommendation(3)).toContain('tomorrow');
    expect(reflectionRecommendation(5)).toContain('harder problem');
  });

  it('persists completion and reflection as one journey record', () => {
    completeStudioStage('problem-a', 'overview');
    completeStudioStage('problem-a', 'overview');
    saveStudioReflection('problem-a', {
      takeaway: 'The invariant stays true.',
      friction: 'I missed the empty case.',
      confidence: 4,
    });

    const restored = loadStudioJourney('problem-a');
    expect(restored.completed).toEqual(['overview']);
    expect(restored.reflection).toMatchObject({
      takeaway: 'The invariant stays true.',
      friction: 'I missed the empty case.',
      confidence: 4,
    });
    expect(restored.reflection?.updatedAt).toBeGreaterThan(0);
  });

  it('keeps an unfinished reflection draft across stage changes', () => {
    completeStudioStage('problem-b', 'reflect');
    saveStudioReflectionDraft('problem-b', {
      takeaway: 'A partial but useful thought',
      friction: '',
      confidence: 2,
    });

    const restored = loadStudioJourney('problem-b');
    expect(restored.reflectionDraft).toMatchObject({
      takeaway: 'A partial but useful thought',
      confidence: 2,
    });
    expect(restored.completed).not.toContain('reflect');
  });

  it('keeps Free stage progress and reflections in memory without exposing an earlier Pro record', () => {
    completeStudioStage('problem-free', 'run');
    const saved = localStorage.getItem(STORAGE_KEYS.STUDIO_JOURNEY('problem-free'));

    completeStudioStage('problem-free', 'overview', false);
    saveStudioReflectionDraft(
      'problem-free',
      {
        takeaway: 'Try the invariant again',
        friction: '',
        confidence: 2,
      },
      false,
    );
    expect(loadStudioJourney('problem-free', false).completed).toEqual(['overview']);
    expect(loadStudioJourney('problem-free', false).reflectionDraft?.takeaway).toBe(
      'Try the invariant again',
    );
    expect(localStorage.getItem(STORAGE_KEYS.STUDIO_JOURNEY('problem-free'))).toBe(saved);
    expect(loadStudioJourney('problem-free').completed).toEqual(['run']);
  });

  it('drops visit-only journeys when the signed-in account is cleared', () => {
    saveStudioReflectionDraft(
      'problem-shared',
      { takeaway: 'first account note', friction: '', confidence: 3 },
      false,
    );
    expect(loadStudioJourney('problem-shared', false).reflectionDraft?.takeaway).toBe(
      'first account note',
    );
    announceAccountStateCleared();
    expect(loadStudioJourney('problem-shared', false).reflectionDraft).toBeUndefined();
  });

  it('carries a visit-only reflection into the saved journey when saving turns on', () => {
    saveStudioReflectionDraft(
      'problem-upgrade',
      { takeaway: 'typed before Pro', friction: 'edge', confidence: 4 },
      false,
    );
    adoptTemporaryReflection('problem-upgrade');
    const saved = loadStudioJourney('problem-upgrade');
    expect(saved.reflectionDraft).toMatchObject({
      takeaway: 'typed before Pro',
      friction: 'edge',
      confidence: 4,
    });
    expect(saved.reflection).toBeUndefined();
    expect(loadStudioJourney('problem-upgrade', false).reflectionDraft).toBeUndefined();
  });

  it('keeps visit-only reflections in their own account and adopts one for that account on upgrade', () => {
    saveStudioReflectionDraft(
      'problem-owner',
      { takeaway: 'Typed by learner A', friction: '', confidence: 4 },
      false,
      'learner-a',
    );
    expect(loadStudioJourney('problem-owner', false, 'learner-b').reflectionDraft).toBeUndefined();
    adoptTemporaryReflection('problem-owner', 'learner-b');
    expect(loadStudioJourney('problem-owner').reflectionDraft).toBeUndefined();

    adoptTemporaryReflection('problem-owner', 'learner-a');
    expect(loadStudioJourney('problem-owner').reflectionDraft?.takeaway).toBe('Typed by learner A');
  });

  it('carries a guest draft only after a sign-in from this tab', () => {
    saveStudioReflectionDraft(
      'problem-guest',
      { takeaway: 'Guest note', friction: '', confidence: 3 },
      false,
    );
    adoptTemporaryReflection('problem-guest', 'learner-a');
    expect(loadStudioJourney('problem-guest').reflectionDraft).toBeUndefined();

    markPendingGuestMigration();
    adoptTemporaryReflection('problem-guest', 'learner-b');
    expect(loadStudioJourney('problem-guest').reflectionDraft?.takeaway).toBe('Guest note');
  });

  it('never lets a visit-only reflection replace one already saved', () => {
    saveStudioReflection('problem-kept', { takeaway: 'saved', friction: '', confidence: 3 });
    saveStudioReflectionDraft(
      'problem-kept',
      { takeaway: 'temporary', friction: '', confidence: 2 },
      false,
    );
    adoptTemporaryReflection('problem-kept');
    expect(loadStudioJourney('problem-kept').reflection?.takeaway).toBe('saved');
    expect(loadStudioJourney('problem-kept').reflectionDraft).toBeUndefined();
  });

  it('never lets denied storage block the learner journey', () => {
    const denied = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new DOMException('Denied');
    });

    expect(() => completeStudioStage('problem-c', 'overview')).not.toThrow();
    denied.mockRestore();
  });
});
