/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  chooseSceneChoice,
  readSceneChoice,
  resetSceneChoicesForTests,
  useSceneChoice,
  useSceneChoices,
} from './sceneChoicePrefs';

describe('sceneChoicePrefs', () => {
  afterEach(() => {
    localStorage.clear();
    resetSceneChoicesForTests();
  });

  it('starts empty so each problem falls back to its first scene', () => {
    const { result } = renderHook(() => useSceneChoices());
    expect(result.current[0]).toEqual({});
  });

  it('discards selected sample choices while keeping unselected choices', () => {
    localStorage.setItem(
      STORAGE_KEYS.SCENE_CHOICES,
      JSON.stringify({
        'two-sum-sorted': 'lighthouse-pair',
        subsets: 'subsets-three-doors',
      }),
    );
    resetSceneChoicesForTests();
    expect(readSceneChoice('two-sum-sorted')).toBeUndefined();
    expect(readSceneChoice('subsets')).toBe('subsets-three-doors');
    act(() => chooseSceneChoice('two-sum-sorted', 'pointer-penguins'));
    expect(readSceneChoice('two-sum-sorted')).toBeUndefined();
  });

  it('remembers one scene per problem across mounts', () => {
    const { result } = renderHook(() => useSceneChoices());
    act(() => result.current[1]('subsets', 'subsets-three-doors'));
    act(() => result.current[1]('bubble-sort', 'bubble-silent-pass'));
    act(() => result.current[1]('subsets', 'subsets-eight-landings'));

    expect(result.current[0]).toEqual({
      subsets: 'subsets-eight-landings',
      'bubble-sort': 'bubble-silent-pass',
    });
    expect(readSceneChoice('subsets')).toBe('subsets-eight-landings');

    const { result: again } = renderHook(() => useSceneChoices());
    expect(again.current[0]['subsets']).toBe('subsets-eight-landings');
  });

  it('keeps a Free viewer choice in memory without writing a saved default', () => {
    const { result } = renderHook(() => useSceneChoice('subsets', false));
    const stored = localStorage.getItem(STORAGE_KEYS.SCENE_CHOICES);
    act(() => chooseSceneChoice('subsets', 'subsets-three-doors', false));
    expect(result.current).toBe('subsets-three-doors');
    expect(readSceneChoice('subsets', false)).toBe('subsets-three-doors');
    expect(readSceneChoice('subsets')).toBeUndefined();
    expect(localStorage.getItem(STORAGE_KEYS.SCENE_CHOICES)).toBe(stored);
  });

  it('re-reads when another tab writes a choice', () => {
    const { result } = renderHook(() => useSceneChoices());
    act(() => result.current[1]('heap-sort', 'heap-sort-dome-intact'));

    localStorage.setItem(
      STORAGE_KEYS.SCENE_CHOICES,
      JSON.stringify({ 'heap-sort': 'heap-sort-stand-in-sinks' }),
    );
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEYS.SCENE_CHOICES }));
    });

    expect(result.current[0]['heap-sort']).toBe('heap-sort-stand-in-sinks');
  });

  it("keeps a concurrent tab's other choices when writing", () => {
    const { result } = renderHook(() => useSceneChoices());
    localStorage.setItem(
      STORAGE_KEYS.SCENE_CHOICES,
      JSON.stringify({ 'merge-sort': 'merge-sort-smaller-front-wins' }),
    );

    act(() => result.current[1]('quick-sort', 'quick-sort-scout-line'));

    expect(result.current[0]).toEqual({
      'merge-sort': 'merge-sort-smaller-front-wins',
      'quick-sort': 'quick-sort-scout-line',
    });
  });

  it('survives corrupt storage and refuses prototype keys', () => {
    localStorage.setItem(STORAGE_KEYS.SCENE_CHOICES, 'not json');
    resetSceneChoicesForTests();
    expect(renderHook(() => useSceneChoices()).result.current[0]).toEqual({});

    localStorage.setItem(
      STORAGE_KEYS.SCENE_CHOICES,
      JSON.stringify({ __proto__: 'polluted', 'heap-sort': 'heap-sort-dome-intact' }),
    );
    resetSceneChoicesForTests();
    const { result } = renderHook(() => useSceneChoices());
    expect(result.current[0]['heap-sort']).toBe('heap-sort-dome-intact');
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
    expect(readSceneChoice('toString')).toBeUndefined();
  });

  it('re-renders a one-problem reader only for that problem, and follows a changed id', () => {
    let renders = 0;
    const { result, rerender } = renderHook(
      ({ problemId }: { problemId: string }) => {
        renders += 1;
        return useSceneChoice(problemId);
      },
      { initialProps: { problemId: 'subsets' } },
    );
    expect(result.current).toBeUndefined();

    act(() => chooseSceneChoice('bubble-sort', 'bubble-silent-pass'));
    expect(renders).toBe(1);

    act(() => chooseSceneChoice('subsets', 'subsets-three-doors'));
    expect(result.current).toBe('subsets-three-doors');
    expect(renders).toBe(2);

    rerender({ problemId: 'bubble-sort' });
    expect(result.current).toBe('bubble-silent-pass');
  });

  it('drops junk keys and non-slug values from storage', () => {
    localStorage.setItem(
      STORAGE_KEYS.SCENE_CHOICES,
      JSON.stringify({
        subsets: 'subsets-three-doors',
        'Bad Key': 'subsets-three-doors',
        'heap-sort': 42,
        'merge-sort': '../../etc/passwd',
      }),
    );
    resetSceneChoicesForTests();

    const { result } = renderHook(() => useSceneChoices());
    act(() => result.current[1]('quick-sort', 'quick-sort-scout-line'));

    expect(result.current[0]).toEqual({
      subsets: 'subsets-three-doors',
      'quick-sort': 'quick-sort-scout-line',
    });
  });
});
