// @vitest-environment happy-dom
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { queryClient } from '@/platform/api/query/queryClient';

const api = vi.hoisted(() => ({
  fetchNotificationPreferences: vi.fn(),
  upsertNotificationPreference: vi.fn(),
}));
vi.mock('@/platform/api/notificationsApi', () => api);

import { useNotificationPreferences } from './NotificationPreferences';

beforeEach(() => queryClient.clear());

it('shows a saved switch as saved when the panel is opened again', async () => {
  api.fetchNotificationPreferences.mockResolvedValue({ ok: true, data: [] });
  api.upsertNotificationPreference.mockResolvedValue({ ok: true, data: null });
  const first = renderHook(() => useNotificationPreferences(true));
  await waitFor(() => expect(first.result.current.loaded).toBe(true));
  await act(() => first.result.current.toggle('reply'));
  expect(first.result.current.isEnabled('reply')).toBe(false);
  first.unmount();
  const second = renderHook(() => useNotificationPreferences(true));
  await waitFor(() => expect(second.result.current.loaded).toBe(true));
  expect(second.result.current.isEnabled('reply')).toBe(false);
});
