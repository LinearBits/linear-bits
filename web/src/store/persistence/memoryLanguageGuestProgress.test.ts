/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { MEMORY_LANGUAGE_QUIZ_QUESTION_IDS } from '@/lib/memory/memoryLanguageQuizQuestionIds';
import {
  MEMORY_LANGUAGE_PROGRESS_STORAGE_KEY,
  MEMORY_LANGUAGE_PROGRESS_VERSION,
  memoryLanguageGuestProgressSnapshot,
} from './memoryLanguageGuestProgress';

describe('memoryLanguageGuestProgressSnapshot', () => {
  beforeEach(() => window.localStorage.clear());

  it('reads the versioned guest passport for signup import', () => {
    window.localStorage.setItem(
      MEMORY_LANGUAGE_PROGRESS_STORAGE_KEY,
      JSON.stringify({
        version: MEMORY_LANGUAGE_PROGRESS_VERSION,
        completed: ['gigabyte-ripples', 'gigabyte-ripples', 'INVALID'],
      }),
    );

    expect(memoryLanguageGuestProgressSnapshot()).toEqual({
      version: MEMORY_LANGUAGE_PROGRESS_VERSION,
      completedQuestionIds: ['gigabyte-ripples'],
    });
  });

  it('imports legacy answers and all approved inference answers without changing passports', () => {
    const inferences = MEMORY_LANGUAGE_QUIZ_QUESTION_IDS.filter((id) =>
      id.startsWith('inference-'),
    );
    expect(inferences).toHaveLength(26);
    window.localStorage.setItem(
      MEMORY_LANGUAGE_PROGRESS_STORAGE_KEY,
      JSON.stringify({
        version: 'v2.2',
        completed: ['gigabyte-ripples', ...inferences, 'inference-invented'],
      }),
    );
    expect(memoryLanguageGuestProgressSnapshot()).toEqual({
      version: MEMORY_LANGUAGE_PROGRESS_VERSION,
      completedQuestionIds: ['gigabyte-ripples', ...inferences],
    });
  });

  it('ignores passports from a different content release', () => {
    window.localStorage.setItem(
      MEMORY_LANGUAGE_PROGRESS_STORAGE_KEY,
      JSON.stringify({ version: 'v1', completed: ['gigabyte-ripples'] }),
    );
    expect(memoryLanguageGuestProgressSnapshot()).toBeNull();
  });
});
