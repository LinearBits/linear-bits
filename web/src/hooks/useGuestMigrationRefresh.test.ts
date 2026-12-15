/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { GUEST_DATA_MIGRATED_EVENT } from '@/store/guestPersistence/events';
import { useGuestMigrationRefresh } from '@/hooks/useGuestMigrationRefresh';

describe('useGuestMigrationRefresh', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('calls onRefresh when guest data migration completes', () => {
    const onRefresh = vi.fn();
    renderHook(() => useGuestMigrationRefresh(onRefresh));

    window.dispatchEvent(new CustomEvent(GUEST_DATA_MIGRATED_EVENT));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });
});
