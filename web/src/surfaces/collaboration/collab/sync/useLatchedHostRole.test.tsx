/** @vitest-environment happy-dom */
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Role } from '@/surfaces/collaboration/realtime';
import { useLatchedHostRole } from './useSubDocSync';

// A relay blip nulls `role` until the next welcome; on a locked board that
// read as a locked guest and the host's own editor went read-only.
describe('useLatchedHostRole', () => {
  it('keeps the host a host through a relay blip on the same document', () => {
    const doc = {};
    const { result, rerender } = renderHook(
      ({ role, scope }: { role: Role | null; scope: unknown }) => useLatchedHostRole(role, scope),
      { initialProps: { role: 'host' as Role | null, scope: doc as unknown } },
    );
    expect(result.current).toBe('host');
    rerender({ role: null, scope: doc });
    expect(result.current).toBe('host');
  });

  it('never makes a guest a host, and forgets the latch for another document', () => {
    const { result, rerender } = renderHook(
      ({ role, scope }: { role: Role | null; scope: unknown }) => useLatchedHostRole(role, scope),
      { initialProps: { role: 'guest' as Role | null, scope: {} as unknown } },
    );
    rerender({ role: null, scope: {} });
    expect(result.current).toBeNull();
    rerender({ role: 'host', scope: 'a' });
    rerender({ role: null, scope: 'b' });
    expect(result.current).toBeNull();
  });
});
