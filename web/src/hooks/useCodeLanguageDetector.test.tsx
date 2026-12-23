// @vitest-environment happy-dom

import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';

const { gate, fetchMlTool } = vi.hoisted(() => ({
  gate: { current: 'open' },
  fetchMlTool: vi.fn(),
}));

vi.mock('./useMlInsight', () => ({
  useMlGate: () => ({ gate: gate.current, owner: gate.current === 'open' ? 'u1' : null }),
}));
vi.mock('@/platform/api/mlApi', () => ({ fetchMlTool }));

import { useCodeLanguageDetector } from './useCodeLanguageDetector';

describe('useCodeLanguageDetector', () => {
  beforeEach(() => {
    gate.current = 'open';
    fetchMlTool.mockReset();
  });

  it('gives guests no detector, so a paste asks nothing', () => {
    gate.current = 'closed';
    const { result } = renderHook(() => useCodeLanguageDetector());
    expect(result.current).toBeNull();
  });

  it('asks the codelang tool and passes on its language and confidence', async () => {
    fetchMlTool.mockResolvedValue({
      available: true,
      module: 'codelang',
      result: { lang: 'python', confidence: 0.91, top: [] },
    });
    const { result } = renderHook(() => useCodeLanguageDetector());
    await expect(result.current?.('print(1)')).resolves.toEqual({
      lang: 'python',
      confidence: 0.91,
    });
    expect(fetchMlTool).toHaveBeenCalledWith('codelang', { code: 'print(1)' }, currentAppRuntime());
  });

  it('turns a refusal or a malformed answer into no answer', async () => {
    const { result } = renderHook(() => useCodeLanguageDetector());
    fetchMlTool.mockResolvedValueOnce({ available: false, reason: 'daily model budget reached' });
    await expect(result.current?.('x')).resolves.toBeNull();
    fetchMlTool.mockResolvedValueOnce({
      available: true,
      module: 'codelang',
      result: { lang: 7, confidence: 'high' },
    });
    await expect(result.current?.('x')).resolves.toBeNull();
  });
});
