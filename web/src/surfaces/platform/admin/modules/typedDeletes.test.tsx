/**
 * @vitest-environment happy-dom
 */
import type { ComponentProps } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { bulkDeleteResource, deleteResource, type ResourceMeta } from './data/resourceApi';
import { ResourceExplorerDialogs } from './data/ResourceExplorerDialogs';
import { PageConfirmDialogs } from './pages/PageConfirmDialogs';
import { UserAccountOpsPanel } from './users/UserAccountOpsPanel';
import { anonymizeUser } from './users/usersApi';

vi.mock('@admin/shell/useAdminPermission', () => ({
  useAdminRole: () => 'owner',
  useIsPlatformOwner: () => true,
  useAdminPermission: () => true,
}));
vi.mock('@admin/shell/adminAuth', () => ({
  useAuth: () => ({ profile: { id: 'admin-1' }, refreshProfile: vi.fn() }),
}));
vi.mock('./users/usersApi', async (original) => ({
  ...(await original<typeof import('./users/usersApi')>()),
  anonymizeUser: vi.fn(async () => ({ ok: true, status: 200, data: {} })),
  fetchUserActivity: vi.fn(async () => ({ ok: true, data: [] })),
  fetchUserSessions: vi.fn(async () => ({ ok: true, data: [] })),
}));
vi.mock('./users/erpWorkspacesApi', () => ({
  fetchUserErpWorkspaces: vi.fn(async () => ({ ok: false, status: 404, error: 'Not found' })),
}));
vi.mock('./data/resourceApi', async (original) => ({
  ...(await original<typeof import('./data/resourceApi')>()),
  bulkDeleteResource: vi.fn(async () => ({ ok: true, status: 200, data: { deleted: 2 } })),
  deleteResource: vi.fn(async () => ({ ok: true, status: 200, data: null })),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const box = () => screen.getByRole<HTMLInputElement>('textbox', { name: /^Type .* to confirm$/ });
const type = (value: string) => fireEvent.change(box(), { target: { value } });
const press = (name: string) => {
  const button = within(screen.getByRole('dialog')).getByRole<HTMLButtonElement>('button', {
    name,
  });
  fireEvent.click(button);
  return button;
};

type User = ComponentProps<typeof UserAccountOpsPanel>['user'];
const person = (id: string, email: string | undefined, name: string | undefined) =>
  ({
    id,
    email,
    display_name: name,
    is_admin: false,
    admin_role: '',
    xp: 0,
    level: 1,
    plan_id: 'free',
    account_status: 'active',
    created_at: '2026-01-01T00:00:00Z',
  }) as unknown as User;
const account = (user: User) => (
  <MemoryRouter>
    <ToastProvider>
      <UserAccountOpsPanel key={user.id} user={user} onUpdated={() => undefined} />
    </ToastProvider>
  </MemoryRouter>
);

describe('anonymizing an account', () => {
  it.each([
    ['missing', undefined, undefined],
    ['empty', '', ''],
    ['whitespace', '  ', ' \t '],
  ])('asks for the account id when its names are %s', async (_case, email, name) => {
    render(account(person('user-2', email, name)));
    fireEvent.click(screen.getByRole('button', { name: /^Anonymize/ }));
    expect(screen.getByRole('dialog', { name: 'Anonymize user-2?' })).toBeTruthy();
    for (const wrong of ['', '   ', 'confirm']) {
      type(wrong);
      expect(press('Anonymize').disabled).toBe(true);
      fireEvent.submit(box().form!);
    }
    expect(anonymizeUser).not.toHaveBeenCalled();
    type('user-2');
    press('Anonymize');
    await waitFor(() => expect(anonymizeUser).toHaveBeenCalledExactlyOnceWith('user-2'));
  });

  it('closes when another account is opened, even one with the same name', () => {
    const view = render(account(person('user-2', undefined, 'Sam')));
    fireEvent.click(screen.getByRole('button', { name: /^Anonymize/ }));
    type('Sam');
    view.rerender(account(person('user-3', undefined, 'Sam')));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Anonymize/ }));
    expect(box().value).toBe('');
    expect(press('Anonymize').disabled).toBe(true);
    expect(anonymizeUser).not.toHaveBeenCalled();
  });
});

describe('deleting a page', () => {
  const pages = (id: string, slug: string | undefined, onConfirmDelete: () => Promise<void>) => (
    <PageConfirmDialogs
      {...({
        draft: { id, slug, title: 'Untitled', published: false },
        canDeletePage: true,
        confirmDelete: true,
        pendingDiscard: null,
        pendingBlockRemoval: null,
        onCloseDelete: () => undefined,
        onConfirmDelete,
      } as unknown as ComponentProps<typeof PageConfirmDialogs>)}
    />
  );

  it.each([
    ['missing', undefined],
    ['empty', ''],
    ['whitespace', '   '],
  ])('still asks for typing when the slug is %s', async (_case, slug) => {
    const onConfirm = vi.fn(async () => undefined);
    render(pages('p1', slug, onConfirm));
    for (const blank of ['', '  ']) {
      type(blank);
      expect(press('Delete').disabled).toBe(true);
      fireEvent.submit(box().form!);
    }
    expect(onConfirm).not.toHaveBeenCalled();
    type('confirm');
    press('Delete');
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
  });

  it('starts over for another page that reads the same', () => {
    const onConfirm = vi.fn(async () => undefined);
    const view = render(pages('p1', '', onConfirm));
    type('confirm');
    view.rerender(pages('p2', '', onConfirm));
    expect(box().value).toBe('');
    expect(press('Delete').disabled).toBe(true);
    expect(onConfirm).not.toHaveBeenCalled();
  });
});

describe('deleting a raw row', () => {
  const meta = { name: 'widgets', label: 'Widgets', pk: 'id' } as unknown as ResourceMeta;
  const row = (id: string) => (
    <ResourceExplorerDialogs
      {...({
        meta,
        confirmRow: { id },
        selectedIds: new Set<string>(),
        onCloseConfirmRow: () => undefined,
        onRowDeleted: () => undefined,
      } as unknown as ComponentProps<typeof ResourceExplorerDialogs>)}
    />
  );

  it('starts over when the row changes under the open dialog', async () => {
    const view = render(row('1'));
    type('delete');
    view.rerender(row('2'));
    expect(press('Delete').disabled).toBe(true);
    expect(deleteResource).not.toHaveBeenCalled();
    type('delete');
    press('Delete');
    await waitFor(() => expect(deleteResource).toHaveBeenCalledExactlyOnceWith('widgets', '2'));
  });

  it('starts over when a bulk delete is about other rows, even as many', async () => {
    const bulk = (ids: string[]) => (
      <ResourceExplorerDialogs
        {...({
          meta,
          confirmBulk: true,
          selectedIds: new Set(ids),
          onCloseConfirmBulk: () => undefined,
          onBulkDeleted: () => undefined,
        } as unknown as ComponentProps<typeof ResourceExplorerDialogs>)}
      />
    );
    const view = render(bulk(['1', '2']));
    type('delete 2');
    view.rerender(bulk(['3', '4']));
    expect(press('Delete 2').disabled).toBe(true);
    expect(bulkDeleteResource).not.toHaveBeenCalled();
    type('delete 2');
    press('Delete 2');
    await waitFor(() =>
      expect(bulkDeleteResource).toHaveBeenCalledExactlyOnceWith('widgets', ['3', '4']),
    );
  });
});
