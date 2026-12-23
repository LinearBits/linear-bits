/** @vitest-environment happy-dom */
import { createElement, type ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { writeSignedInHint } from '@/store/auth/signedInHint';
import { resetBoardLocalOwnerForTests, syncBoardLocalOwner } from './boardLocalOwner';
import {
  QUESTION_STARS_KEY,
  addCustomQuestion,
  toggleQuestionStar,
  useCustomQuestions,
  useQuestionStars,
} from './questionBankPrefs';

let runtime: AppRuntime;
const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(RuntimeProvider, { runtime, children });

beforeEach(() => {
  runtime = createTestRuntime();
});

/** A verified sign-in (or out, with null) as AuthProvider records it. */
function signIn(account: string | null) {
  writeSignedInHint(!!account, account ?? undefined);
  syncBoardLocalOwner(runtime);
}

afterEach(() => {
  signIn(null);
  localStorage.clear();
  resetBoardLocalOwnerForTests(runtime);
});

describe('question bank on a shared browser', () => {
  it("keeps each account's stars and own questions to itself", () => {
    signIn('alice');
    const stars = renderHook(() => useQuestionStars(), { wrapper });
    const custom = renderHook(() => useCustomQuestions(), { wrapper });
    act(() => {
      toggleQuestionStar('two-sum-hashmap');
      addCustomQuestion({
        id: 'mine-1',
        text: 'Why this company?',
        category: 'behavioral',
        difficulty: 'easy',
        focus: 'behavioral',
        tags: [],
      });
    });
    expect(stars.result.current).toEqual(['two-sum-hashmap']);
    expect(JSON.parse(localStorage.getItem(`${QUESTION_STARS_KEY}@alice`) ?? '[]')).toEqual([
      'two-sum-hashmap',
    ]);
    expect(localStorage.getItem(QUESTION_STARS_KEY)).toBeNull();

    act(() => signIn('bob'));
    expect(stars.result.current).toEqual([]);
    expect(custom.result.current).toEqual([]);

    // Hidden, not deleted: Alice's bank is back when she signs in again.
    act(() => signIn('alice'));
    expect(stars.result.current).toEqual(['two-sum-hashmap']);
    expect(custom.result.current.map((question) => question.id)).toEqual(['mine-1']);
  });

  it('gives stars saved before keys were tagged to the first account that loads them', () => {
    localStorage.setItem(QUESTION_STARS_KEY, JSON.stringify(['legacy-star']));
    signIn('alice');
    const stars = renderHook(() => useQuestionStars(), { wrapper });
    expect(stars.result.current).toEqual(['legacy-star']);
    act(() => signIn(null));
    expect(stars.result.current).toEqual([]);
  });
});
