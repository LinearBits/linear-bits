/**
 * @vitest-environment happy-dom
 */
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useDojoTokenGate } from './useDojoTokenGate';

describe('useDojoTokenGate', () => {
  it.each([undefined, 'vim', 'arcade', 'memory-room'])(
    'keeps %s free without a wallet',
    (gameId) => {
      const { result } = renderHook(() => useDojoTokenGate(gameId));
      expect(result.current).toEqual({ gated: false, pending: false, hold: 'none' });
    },
  );
});
