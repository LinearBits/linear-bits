// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useProblemSampleInput } from './useProblemSampleInput';
import type { ProblemPlugin } from '@/core/types';

function makePlugin(inputs: Array<{ id: string }>): ProblemPlugin<any, any> {
  return {
    meta: {
      id: 'test-p',
      name: 'Test',
      number: 1,
      difficulty: 'easy',
      category: 'algorithms',
      tags: [],
    },
    inputs: inputs.map((i) => ({ id: i.id, label: i.id, value: i.id })),
    component: () => null,
  } as unknown as ProblemPlugin<any, any>;
}

describe('useProblemSampleInput', () => {
  afterEach(() => {
    history.replaceState(null, '', '/');
  });

  it('initializes with the first input id when no URL parameter is set', () => {
    const plugin = makePlugin([{ id: 'sample-1' }, { id: 'sample-2' }]);
    const { result } = renderHook(() => useProblemSampleInput(plugin, 'two-sum'));

    expect(result.current.inputId).toBe('sample-1');
    expect(result.current.customInput).toBeNull();
  });

  it('updates inputId and clears customInput on selectInput', () => {
    const plugin = makePlugin([{ id: 'sample-1' }, { id: 'sample-2' }]);
    const { result } = renderHook(() => useProblemSampleInput(plugin, 'two-sum'));

    act(() => {
      result.current.setCustomInput({ custom: 'data' });
    });
    expect(result.current.customInput).toEqual({ custom: 'data' });

    act(() => {
      result.current.selectInput('sample-2');
    });
    expect(result.current.inputId).toBe('sample-2');
    expect(result.current.customInput).toBeNull();
  });

  it('resets customInput and adapts to new problem when activeItemId changes', () => {
    const plugin1 = makePlugin([{ id: 'p1-s1' }, { id: 'p1-s2' }]);
    const plugin2 = makePlugin([{ id: 'p2-s1' }, { id: 'p2-s2' }]);

    let currentPlugin = plugin1;
    let currentId = 'prob-1';

    const { result, rerender } = renderHook(() => useProblemSampleInput(currentPlugin, currentId));

    expect(result.current.inputId).toBe('p1-s1');

    act(() => {
      result.current.setCustomInput('edited');
    });
    expect(result.current.customInput).toBe('edited');

    currentPlugin = plugin2;
    currentId = 'prob-2';
    rerender();

    expect(result.current.inputId).toBe('p2-s1');
    expect(result.current.customInput).toBeNull();
  });
});
