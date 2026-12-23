import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest';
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

const runtime = createTestRuntime();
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

    expect(
      completeStudioStage('problem-reflect', 'reflect', true, null, runtime).completed,
    ).toEqual(['reflect']);
  });

  it('turns confidence into a concrete next action', () => {
    expect(reflectionRecommendation(2)).toContain('Build');
    expect(reflectionRecommendation(3)).toContain('tomorrow');
    expect(reflectionRecommendation(5)).toContain('harder problem');
  });

  it('persists completion and reflection as one journey record', () => {
    completeStudioStage('problem-a', 'overview', true, null, runtime);
    completeStudioStage('problem-a', 'overview', true, null, runtime);
    saveStudioReflection(
      'problem-a',
      {
        takeaway: 'The invariant stays true.',
        friction: 'I missed the empty case.',
        confidence: 4,
      },
      true,
      null,
      runtime,
    );

    const restored = loadStudioJourney('problem-a', true, null, runtime);
    expect(restored.completed).toEqual(['overview']);
    expect(restored.reflection).toMatchObject({
      takeaway: 'The invariant stays true.',
      friction: 'I missed the empty case.',
      confidence: 4,
    });
    expect(restored.reflection?.updatedAt).toBeGreaterThan(0);
  });

  it('keeps an unfinished reflection draft across stage changes', () => {
    completeStudioStage('problem-b', 'reflect', true, null, runtime);
    saveStudioReflectionDraft(
      'problem-b',
      {
        takeaway: 'A partial but useful thought',
        friction: '',
        confidence: 2,
      },
      true,
      null,
      runtime,
    );

    const restored = loadStudioJourney('problem-b', true, null, runtime);
    expect(restored.reflectionDraft).toMatchObject({
      takeaway: 'A partial but useful thought',
      confidence: 2,
    });
    expect(restored.completed).not.toContain('reflect');
  });

  it('keeps Free stage progress and reflections in memory without exposing an earlier Pro record', () => {
    completeStudioStage('problem-free', 'run', true, null, runtime);
    const saved = localStorage.getItem(STORAGE_KEYS.STUDIO_JOURNEY('problem-free'));

    completeStudioStage('problem-free', 'overview', false, null, runtime);
    saveStudioReflectionDraft(
      'problem-free',
      {
        takeaway: 'Try the invariant again',
        friction: '',
        confidence: 2,
      },
      false,
      null,
      runtime,
    );
    expect(loadStudioJourney('problem-free', false, null, runtime).completed).toEqual(['overview']);
    expect(loadStudioJourney('problem-free', false, null, runtime).reflectionDraft?.takeaway).toBe(
      'Try the invariant again',
    );
    expect(localStorage.getItem(STORAGE_KEYS.STUDIO_JOURNEY('problem-free'))).toBe(saved);
    expect(loadStudioJourney('problem-free', true, null, runtime).completed).toEqual(['run']);
  });

  it('drops visit-only journeys when the signed-in account is cleared', () => {
    saveStudioReflectionDraft(
      'problem-shared',
      { takeaway: 'first account note', friction: '', confidence: 3 },
      false,
      null,
      runtime,
    );
    expect(
      loadStudioJourney('problem-shared', false, null, runtime).reflectionDraft?.takeaway,
    ).toBe('first account note');
    runtime.resetAccountState();
    expect(
      loadStudioJourney('problem-shared', false, null, runtime).reflectionDraft,
    ).toBeUndefined();
  });

  it('carries a visit-only reflection into the saved journey when saving turns on', () => {
    saveStudioReflectionDraft(
      'problem-upgrade',
      { takeaway: 'typed before Pro', friction: 'edge', confidence: 4 },
      false,
      null,
      runtime,
    );
    adoptTemporaryReflection('problem-upgrade', null, runtime);
    const saved = loadStudioJourney('problem-upgrade', true, null, runtime);
    expect(saved.reflectionDraft).toMatchObject({
      takeaway: 'typed before Pro',
      friction: 'edge',
      confidence: 4,
    });
    expect(saved.reflection).toBeUndefined();
    expect(
      loadStudioJourney('problem-upgrade', false, null, runtime).reflectionDraft,
    ).toBeUndefined();
  });

  it('keeps visit-only reflections in their own account and adopts one for that account on upgrade', () => {
    saveStudioReflectionDraft(
      'problem-owner',
      { takeaway: 'Typed by learner A', friction: '', confidence: 4 },
      false,
      'learner-a',
      runtime,
    );
    expect(
      loadStudioJourney('problem-owner', false, 'learner-b', runtime).reflectionDraft,
    ).toBeUndefined();
    adoptTemporaryReflection('problem-owner', 'learner-b', runtime);
    expect(loadStudioJourney('problem-owner', true, null, runtime).reflectionDraft).toBeUndefined();

    adoptTemporaryReflection('problem-owner', 'learner-a', runtime);
    expect(loadStudioJourney('problem-owner', true, null, runtime).reflectionDraft?.takeaway).toBe(
      'Typed by learner A',
    );
  });

  it('carries a guest draft only after a sign-in from this tab', () => {
    saveStudioReflectionDraft(
      'problem-guest',
      { takeaway: 'Guest note', friction: '', confidence: 3 },
      false,
      null,
      runtime,
    );
    adoptTemporaryReflection('problem-guest', 'learner-a', runtime);
    expect(loadStudioJourney('problem-guest', true, null, runtime).reflectionDraft).toBeUndefined();

    markPendingGuestMigration(runtime);
    adoptTemporaryReflection('problem-guest', 'learner-b', runtime);
    expect(loadStudioJourney('problem-guest', true, null, runtime).reflectionDraft?.takeaway).toBe(
      'Guest note',
    );
  });

  it('never lets a visit-only reflection replace one already saved', () => {
    saveStudioReflection(
      'problem-kept',
      { takeaway: 'saved', friction: '', confidence: 3 },
      true,
      null,
      runtime,
    );
    saveStudioReflectionDraft(
      'problem-kept',
      { takeaway: 'temporary', friction: '', confidence: 2 },
      false,
      null,
      runtime,
    );
    adoptTemporaryReflection('problem-kept', null, runtime);
    expect(loadStudioJourney('problem-kept', true, null, runtime).reflection?.takeaway).toBe(
      'saved',
    );
    expect(loadStudioJourney('problem-kept', true, null, runtime).reflectionDraft).toBeUndefined();
  });

  it('never lets denied storage block the learner journey', () => {
    const denied = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new DOMException('Denied');
    });

    expect(() => completeStudioStage('problem-c', 'overview', true, null, runtime)).not.toThrow();
    denied.mockRestore();
  });
});
