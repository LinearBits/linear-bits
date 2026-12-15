/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { platformFetchStatus } from '@linearbits/shared/api/client';
import { FeedbackDigestSettings } from './FeedbackDigestSettings';

vi.mock('@admin/shell/adminAuth', () => ({ useAuth: () => ({ profile: { id: 'owner' } }) }));
vi.mock('@linearbits/shared/permissions', () => ({ isPlatformOwner: () => true }));
vi.mock('@linearbits/shared/api/client', () => ({ platformFetchStatus: vi.fn() }));

afterEach(cleanup);

const loaded = {
  ok: true as const,
  status: 200,
  data: {
    weeklyEnabled: true,
    monthlyEnabled: false,
    updatedAt: '2026-11-01T00:00:00Z',
    recipients: ['ops@linearbits.com'],
    sendTime: '08:00',
    timezone: 'UTC',
    mailAvailable: true,
    lastStatus: 'never',
  },
};

it('retries a failed first load in place', async () => {
  vi.mocked(platformFetchStatus)
    .mockReset()
    .mockResolvedValueOnce({ ok: false, status: 503, error: 'feedback digest unavailable' })
    .mockResolvedValueOnce(loaded);
  render(<FeedbackDigestSettings />);
  expect((await screen.findByRole('alert')).textContent).toContain('feedback digest unavailable');
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByText('ops@linearbits.com')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(platformFetchStatus).toHaveBeenCalledTimes(2);
});

it('retries a failed read on the workbench Refresh and clears the error', async () => {
  vi.mocked(platformFetchStatus)
    .mockReset()
    .mockResolvedValueOnce({ ok: false, status: 503, error: 'feedback digest unavailable' })
    .mockResolvedValueOnce(loaded);
  const { rerender } = render(<FeedbackDigestSettings reload={0} />);
  expect((await screen.findByRole('alert')).textContent).toContain('feedback digest unavailable');
  rerender(<FeedbackDigestSettings reload={1} />);
  expect(await screen.findByText('ops@linearbits.com')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
});
