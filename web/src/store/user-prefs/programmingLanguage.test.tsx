/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_PROGRAMMING_LANGUAGE } from '@/lib/programmingLanguage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { setProgrammingLanguage, useProgrammingLanguage } from './programmingLanguage';

describe('programmingLanguage', () => {
  beforeEach(() => {
    localStorage.clear();
    setProgrammingLanguage(DEFAULT_PROGRAMMING_LANGUAGE);
  });

  it('defaults to Java and persists one global Java, Python, or Go preference', () => {
    const { result } = renderHook(() => useProgrammingLanguage());

    expect(result.current[0]).toBe('java');

    act(() => result.current[1]('python'));

    expect(result.current[0]).toBe('python');
    expect(localStorage.getItem(STORAGE_KEYS.PROGRAMMING_LANGUAGE)).toBe('"python"');
  });

  it('normalizes Go and Python aliases and ignores unsupported languages', () => {
    setProgrammingLanguage('golang');
    expect(renderHook(() => useProgrammingLanguage()).result.current[0]).toBe('go');

    setProgrammingLanguage('python3');
    expect(renderHook(() => useProgrammingLanguage()).result.current[0]).toBe('python');

    setProgrammingLanguage('rust');
    expect(renderHook(() => useProgrammingLanguage()).result.current[0]).toBe('python');
  });
});
