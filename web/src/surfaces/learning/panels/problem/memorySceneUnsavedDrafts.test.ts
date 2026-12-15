import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { publishAccountSession, resetAccountSessionForTests } from '@/lib/session/accountSession';
import {
  GUEST_DRAFT_SCOPE,
  dropUnsavedMemorySceneDraft,
  keepUnsavedMemorySceneDraft,
  readUnsavedMemorySceneDraft,
  resetUnsavedMemorySceneDraftsForTests,
} from './memorySceneUnsavedDrafts';

const draft = (title: string) => ({
  scene: {
    title,
    note: '',
    background: 'grid' as const,
    templateId: 'custom' as const,
    shapes: [],
  },
  history: [],
  future: [],
});

describe('unsaved memory scene drafts', () => {
  beforeEach(resetUnsavedMemorySceneDraftsForTests);
  afterEach(resetAccountSessionForTests);

  it('never hands one account the draft of another, or a guest an account draft', () => {
    keepUnsavedMemorySceneDraft('user-a', 'two-sum', draft('A'));
    expect(readUnsavedMemorySceneDraft('user-b', 'two-sum')).toBeUndefined();
    expect(readUnsavedMemorySceneDraft(GUEST_DRAFT_SCOPE, 'two-sum')).toBeUndefined();
    expect(readUnsavedMemorySceneDraft('user-a', 'two-sum')?.scene.title).toBe('A');
    expect(readUnsavedMemorySceneDraft('user-a', 'merge')).toBeUndefined();
  });

  it('lets the account a guest signs in to claim the guest draft, once', () => {
    keepUnsavedMemorySceneDraft(GUEST_DRAFT_SCOPE, 'two-sum', draft('guest'));
    expect(readUnsavedMemorySceneDraft('user-a', 'two-sum')?.scene.title).toBe('guest');
    expect(readUnsavedMemorySceneDraft(GUEST_DRAFT_SCOPE, 'two-sum')).toBeUndefined();
    expect(readUnsavedMemorySceneDraft('user-b', 'two-sum')).toBeUndefined();

    dropUnsavedMemorySceneDraft('user-a', 'two-sum');
    expect(readUnsavedMemorySceneDraft('user-a', 'two-sum')).toBeUndefined();
  });

  it('carries a guest draft through sign-in and drops it when the account leaves', () => {
    publishAccountSession({ id: 'guest-1', anonymous: true });
    keepUnsavedMemorySceneDraft(GUEST_DRAFT_SCOPE, 'two-sum', draft('guest'));

    publishAccountSession({ id: 'user-a', anonymous: false });
    expect(readUnsavedMemorySceneDraft('user-a', 'two-sum')?.scene.title).toBe('guest');

    publishAccountSession({ id: 'user-b', anonymous: false });
    expect(readUnsavedMemorySceneDraft('user-a', 'two-sum')).toBeUndefined();
  });
});
