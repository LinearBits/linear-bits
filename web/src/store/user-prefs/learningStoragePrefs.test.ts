import { beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  learningStorageModeFor,
  resetLearningStoragePrefsForTests,
  setLearningStorageMode,
} from './learningStoragePrefs';

describe('learningStoragePrefs', () => {
  beforeEach(() => {
    localStorage.clear();
    resetLearningStoragePrefsForTests();
  });

  it('saves to the account unless the account chose this device', () => {
    expect(learningStorageModeFor('user-1')).toBe('account');
    setLearningStorageMode('user-1', 'device');
    expect(learningStorageModeFor('user-1')).toBe('device');
    expect(learningStorageModeFor('user-2')).toBe('account');
    setLearningStorageMode('user-1', 'account');
    expect(learningStorageModeFor('user-1')).toBe('account');
  });

  it('treats nobody signed in as this device', () => {
    expect(learningStorageModeFor(null)).toBe('device');
    expect(learningStorageModeFor('  ')).toBe('device');
    setLearningStorageMode(null, 'account');
    expect(localStorage.getItem(STORAGE_KEYS.LEARNING_STORAGE_MODE)).toBe('{}');
  });

  it('persists only device choices, under a stable key', () => {
    setLearningStorageMode('user-1', 'device');
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.LEARNING_STORAGE_MODE) ?? '{}')).toEqual({
      'user-1': true,
    });
    expect(STORAGE_KEYS.LEARNING_STORAGE_MODE).toBe('linear-pad:learning-storage-mode');
  });

  it('keeps the account map bounded and never drops the account just written', () => {
    for (let i = 0; i < 40; i += 1) setLearningStorageMode(`user-${i}`, 'device');
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.LEARNING_STORAGE_MODE) ?? '{}');
    expect(Object.keys(stored).length).toBeLessThanOrEqual(32);
    expect(learningStorageModeFor('user-39')).toBe('device');
  });
});
