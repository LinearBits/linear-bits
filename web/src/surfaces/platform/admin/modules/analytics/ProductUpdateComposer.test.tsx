/** @vitest-environment happy-dom */
import type { ReactElement, ReactNode } from 'react';
import {
  cleanup,
  fireEvent,
  render as rtlRender,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
let testRuntime = createTestRuntime();
function render(ui: ReactElement) {
  return rtlRender(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <RuntimeProvider runtime={testRuntime}>{children}</RuntimeProvider>
    ),
  });
}
import { afterEach, expect, it, vi } from 'vitest';
import { platformFetchStatus } from '@linearbits/shared/api/client';
import { formatDateTime } from '@admin/lib/format';
import { hasAdminUnsavedChanges } from '@admin/shell/forms/adminFormUi';
import { ProductUpdateComposer } from './ProductUpdateComposer';
import { PRODUCT_UPDATE_STARTERS } from './productUpdateTemplates';

vi.mock('@admin/shell/adminAuth', () => ({ useAuth: () => ({ profile: { id: 'owner' } }) }));
vi.mock('@linearbits/shared/permissions', () => ({ isPlatformOwner: () => true }));
vi.mock('@linearbits/shared/api/client', () => ({
  platformFetchStatus: vi.fn(async () => ({
    ok: true,
    status: 200,
    data: { eligibleRecipients: 4, deliveryAvailable: true, campaigns: [] },
  })),
}));

afterEach(() => {
  cleanup();
  testRuntime.dispose();
  testRuntime = createTestRuntime();
  vi.mocked(platformFetchStatus).mockClear();
});

const campaignCalls = () =>
  vi
    .mocked(platformFetchStatus)
    .mock.calls.filter(([url]) => url === '/api/admin/engagement/product-updates');

it('guards navigation while a product update draft is unsent', async () => {
  render(<ProductUpdateComposer />);
  await screen.findByText('Eligible recipients');
  expect(hasAdminUnsavedChanges(testRuntime)).toBe(false);
  fireEvent.click(screen.getByText('Write a product update'));
  fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'New rooms' } });
  expect(hasAdminUnsavedChanges(testRuntime)).toBe(true);
  fireEvent.change(screen.getByLabelText('Subject'), { target: { value: '  ' } });
  expect(hasAdminUnsavedChanges(testRuntime)).toBe(false);
});

it('re-reads the campaigns on the workbench Refresh without dropping the draft', async () => {
  const { rerender } = render(<ProductUpdateComposer reload={0} />);
  await screen.findByText('Eligible recipients');
  fireEvent.click(screen.getByText('Write a product update'));
  fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'New rooms' } });
  expect(campaignCalls()).toHaveLength(1);
  rerender(<ProductUpdateComposer reload={1} />);
  await waitFor(() => expect(campaignCalls()).toHaveLength(2));
  expect(screen.getByLabelText<HTMLInputElement>('Subject').value).toBe('New rooms');
});

it('retries a failed first read of the campaigns in place', async () => {
  vi.mocked(platformFetchStatus).mockResolvedValueOnce({
    ok: false,
    status: 503,
    error: 'campaigns unavailable',
  });
  render(<ProductUpdateComposer />);
  expect((await screen.findByRole('alert')).textContent).toContain('campaigns unavailable');
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByText('Eligible recipients')).toBeTruthy();
  expect(screen.queryByText('campaigns unavailable')).toBeNull();
  expect(campaignCalls()).toHaveLength(2);
});

it('shows the Created column as a local date, like the detail view', async () => {
  const createdAt = '2026-11-01T02:30:00Z';
  vi.mocked(platformFetchStatus).mockResolvedValueOnce({
    ok: true,
    status: 200,
    data: {
      eligibleRecipients: 4,
      deliveryAvailable: true,
      campaigns: [
        {
          id: 'c-1',
          subject: 'New rooms',
          body: 'Rooms are live.',
          status: 'sent',
          recipients: 4,
          delivered: 4,
          createdAt,
        },
      ],
    },
  });
  render(<ProductUpdateComposer />);
  const table = await screen.findByRole('region', { name: 'Recent campaigns' });
  expect(within(table).getByText(formatDateTime(createdAt, { dateStyle: 'medium' }))).toBeTruthy();
  expect(within(table).queryByText('2026-11-01')).toBeNull();
});

it('prefills subject and body when choosing a curated campaign starter template', async () => {
  render(<ProductUpdateComposer />);
  await screen.findByText('Eligible recipients');
  fireEvent.click(screen.getByText('Write a product update'));
  const group = screen.getByRole('group', { name: 'Campaign templates' });
  fireEvent.click(within(group).getByRole('button', { name: /Interview Canvas/i }));
  expect(screen.getByLabelText<HTMLInputElement>('Subject').value).toContain('system design');
  expect(screen.getByLabelText<HTMLTextAreaElement>('Message').value).toContain('/interviews');
  expect(hasAdminUnsavedChanges(testRuntime)).toBe(true);
});

it('prefills world starters and keeps all starter links on learner-accessible routes', async () => {
  for (const starter of PRODUCT_UPDATE_STARTERS) {
    expect(starter.body).not.toContain('/learn/animation-hub');
  }
  render(<ProductUpdateComposer />);
  await screen.findByText('Eligible recipients');
  fireEvent.click(screen.getByText('Write a product update'));
  const group = screen.getByRole('group', { name: 'Campaign templates' });
  fireEvent.click(within(group).getByRole('button', { name: /Pattern Similarity Map/i }));
  expect(screen.getByLabelText<HTMLInputElement>('Subject').value).toContain('Two Sum II');
  expect(screen.getByLabelText<HTMLTextAreaElement>('Message').value).toContain(
    '/learn/memory/code-to-pattern',
  );
});

it('loads starter templates from the database endpoint when available', async () => {
  vi.mocked(platformFetchStatus).mockImplementation(async (url) => {
    if (url === '/api/admin/engagement/product-updates/starters') {
      return {
        ok: true,
        status: 200,
        data: {
          appUrl: 'https://academy.example.com',
          starters: [
            {
              id: 'db-starter',
              label: 'DB Launch Note',
              badge: 'Live',
              subject: 'Fresh from Postgres',
              body: 'Open https://academy.example.com/learn/plans',
              bodyTemplate: 'Open {{APP_URL}}/learn/plans',
              sortOrder: 1,
            },
          ],
        },
      };
    }
    return {
      ok: true,
      status: 200,
      data: { eligibleRecipients: 4, deliveryAvailable: true, campaigns: [] },
    };
  });
  render(<ProductUpdateComposer />);
  await screen.findByText('Eligible recipients');
  fireEvent.click(screen.getByText('Write a product update'));
  const group = screen.getByRole('group', { name: 'Campaign templates' });
  fireEvent.click(await within(group).findByRole('button', { name: /DB Launch Note/i }));
  expect(screen.getByLabelText<HTMLInputElement>('Subject').value).toBe('Fresh from Postgres');
  expect(screen.getByLabelText<HTMLTextAreaElement>('Message').value).toBe(
    'Open https://academy.example.com/learn/plans',
  );
});
