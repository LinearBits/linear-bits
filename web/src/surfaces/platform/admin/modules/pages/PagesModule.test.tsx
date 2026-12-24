/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createAdminPage,
  deleteAdminPage,
  getAdminPage,
  getAdminSiteConfig,
  listAdminPages,
  publishAdminPage,
  unpublishAdminPage,
  updateAdminPage,
} from '@linearbits/shared/api/adminUsersApi';
import { type PageRecord } from '@linearbits/shared/api/usersApi';
import { type BlockNode } from '@linearbits/shared/blocks/types';
import { AdminDetailHost } from '@admin/shell/detail/AdminDetailHost';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { PagesModule } from './PagesModule';
import { BlockDataForm } from './blockEditorForms';

const pageMocks = vi.hoisted(() => ({
  permissions: { create: true, edit: true, delete: true } as Record<string, boolean>,
  // Mutated in place by the tests that need "+ Block" buttons; `blockRegistry`
  // is read as a live binding, while the real `getBlockPlugin` still resolves
  // every plugin because it closes over the unmocked registry.
  blockRegistry: [] as { id: string; title: string }[],
}));

vi.mock('@linearbits/shared/api/adminUsersApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/adminUsersApi')>(
    '@linearbits/shared/api/adminUsersApi',
  )),
  createAdminPage: vi.fn(),
  deleteAdminPage: vi.fn(),
  getAdminPage: vi.fn(),
  getAdminSiteConfig: vi.fn(),
  listAdminPages: vi.fn(),
  publishAdminPage: vi.fn(),
  unpublishAdminPage: vi.fn(),
  updateAdminPage: vi.fn(),
}));
vi.mock('@linearbits/shared/blocks/registry', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/blocks/registry')>(
    '@linearbits/shared/blocks/registry',
  )),
  blockRegistry: pageMocks.blockRegistry,
}));

vi.mock('@admin/shell/useAdminPermission', () => ({
  useAdminPermission: (_resource: string, action: string) => pageMocks.permissions[action] ?? false,
}));
const downloadCsvMock = vi.hoisted(() => vi.fn());
vi.mock('@admin/lib/csv', async () => ({
  ...(await vi.importActual<typeof import('@admin/lib/csv')>('@admin/lib/csv')),
  downloadCsv: downloadCsvMock,
}));
const recordExportMock = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock('@admin/lib/exportAudit', () => ({ recordConsoleExport: recordExportMock }));

const firstPage: PageRecord = {
  id: 'page-1',
  slug: 'first-page',
  title: 'First page',
  summary: '',
  content: { version: 1, root: [] },
  published: false,
  updated_at: '2026-08-07T05:00:00Z',
};

const secondPage: PageRecord = {
  id: 'page-2',
  slug: 'second-page',
  title: 'Second page',
  summary: '',
  content: { version: 1, root: [] },
  published: false,
  updated_at: '2026-08-07T05:01:00Z',
};

function renderModule() {
  return render(
    <ToastProvider>
      <PagesModule />
    </ToastProvider>,
  );
}

function outlineRows(): HTMLLIElement[] {
  return Array.from(
    screen
      .getByRole('complementary', { name: 'Block outline' })
      .querySelectorAll<HTMLLIElement>('ul > li'),
  );
}

function outlineLabels(): (string | null)[] {
  return outlineRows().map((li) => li.querySelector('[data-block-label]')?.textContent ?? null);
}

/** The create form opens on demand from the library's New button. */
async function openNewPageForm(): Promise<HTMLInputElement> {
  const existing = screen.queryByLabelText<HTMLInputElement>('New page title');
  if (existing) return existing;
  fireEvent.click(await screen.findByRole('button', { name: 'Start a new page' }));
  return screen.getByLabelText<HTMLInputElement>('New page title');
}

function outlineDepths(): number[] {
  return outlineRows().map((li) => parseInt(li.style.paddingLeft || '0', 10) / 12);
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

describe('PagesModule export', () => {
  beforeEach(() => {
    pageMocks.permissions = { create: true, edit: true, delete: true };
    vi.mocked(listAdminPages).mockResolvedValue([firstPage, { ...secondPage, published: true }]);
    vi.mocked(getAdminPage).mockImplementation(async (id) =>
      id === firstPage.id ? firstPage : id === secondPage.id ? secondPage : null,
    );
    vi.mocked(getAdminSiteConfig).mockResolvedValue({ homeHeroPageSlug: '' });
    downloadCsvMock.mockReset();
    recordExportMock.mockReset();
    recordExportMock.mockResolvedValue(undefined);
  });
  afterEach(() => cleanup());

  it('opens the open page as a record in the details sidebar', async () => {
    render(
      <ToastProvider>
        <AdminDetailHost resetKey="t">
          <PagesModule />
        </AdminDetailHost>
      </ToastProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: /First page.*draft/i }));
    fireEvent.click(await screen.findByRole('button', { name: 'Details' }));

    const sidebar = await screen.findByRole('complementary', { name: 'First page' });
    expect(within(sidebar).getByText('page-1')).toBeTruthy();
    expect(within(sidebar).getByText('/pages/first-page')).toBeTruthy();
    expect(within(sidebar).getByText('Not public until published')).toBeTruthy();
  });

  it('counts live and draft pages on the filter buttons without renaming them', async () => {
    renderModule();
    await screen.findByText('Second page');
    const live = screen.getByRole('button', { name: 'live' });
    expect(live.textContent).toBe('live1');
    expect(screen.getByRole('button', { name: 'draft' }).textContent).toBe('draft1');
  });

  it('exports the filtered library after the audit row', async () => {
    renderModule();
    await screen.findByText('Second page');
    fireEvent.click(screen.getByRole('button', { name: 'live' }));
    fireEvent.click(screen.getByRole('button', { name: 'Export pages CSV' }));
    await waitFor(() => expect(downloadCsvMock).toHaveBeenCalledTimes(1));
    expect(recordExportMock).toHaveBeenCalledWith('pages', 1, { filter: 'live', q: '' });
    expect(recordExportMock.mock.invocationCallOrder[0]!).toBeLessThan(
      downloadCsvMock.mock.invocationCallOrder[0]!,
    );
    expect(downloadCsvMock.mock.calls[0]![0]).toBe('pages');
    expect(downloadCsvMock.mock.calls[0]![2]).toEqual([{ ...secondPage, published: true }]);
  });

  it('builds no pages file when the export cannot be audited', async () => {
    recordExportMock.mockRejectedValueOnce(new Error('audit down'));
    renderModule();
    await screen.findByText('Second page');
    fireEvent.click(screen.getByRole('button', { name: 'Export pages CSV' }));
    await waitFor(() => expect(recordExportMock).toHaveBeenCalledTimes(1));
    expect(downloadCsvMock).not.toHaveBeenCalled();
    expect(await screen.findByText(/audit down/)).toBeTruthy();
  });
});

describe('PagesModule', () => {
  beforeEach(() => {
    pageMocks.permissions = { create: true, edit: true, delete: true };
    pageMocks.blockRegistry.splice(0, pageMocks.blockRegistry.length);
    vi.mocked(listAdminPages).mockResolvedValue([firstPage, secondPage]);
    vi.mocked(getAdminPage).mockImplementation(async (id) =>
      id === firstPage.id ? firstPage : id === secondPage.id ? secondPage : null,
    );
    vi.mocked(createAdminPage).mockResolvedValue({ ok: true, status: 200, data: firstPage });
    vi.mocked(updateAdminPage).mockResolvedValue({ ok: true, status: 200, data: firstPage });
    vi.mocked(publishAdminPage).mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...firstPage, published: true },
    });
    vi.mocked(unpublishAdminPage).mockResolvedValue({
      ok: true,
      status: 200,
      data: firstPage,
    });
    vi.mocked(deleteAdminPage).mockResolvedValue({ ok: true, status: 200, data: null });
    vi.mocked(getAdminSiteConfig).mockResolvedValue({ homeHeroPageSlug: '' });
    vi.stubGlobal(
      'confirm',
      vi.fn(() => true),
    );
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it('blocks publishing until the current draft is saved', async () => {
    renderModule();
    fireEvent.click(await screen.findByRole('button', { name: /First page/ }));
    fireEvent.change(await screen.findByLabelText('Title'), {
      target: { value: 'Unsaved first page' },
    });

    const publish = screen.getByRole('button', { name: 'Publish' }) as HTMLButtonElement;
    expect(publish.disabled).toBe(true);
    expect(publish.title).toBe('Save page changes before publishing');
    fireEvent.click(publish);
    expect(publishAdminPage).not.toHaveBeenCalled();
  });

  it('keeps DOM focus order intact and offers narrow-screen pane shortcuts', async () => {
    renderModule();
    const pageButton = await screen.findByRole('button', { name: /First page/ });
    expect(pageButton.className).toContain('min-h-11');
    fireEvent.click(pageButton);

    const outline = await screen.findByRole('complementary', { name: 'Block outline' });
    const editor = (await screen.findByLabelText('Title')).closest('section');
    expect(editor).not.toBeNull();
    expect(
      Boolean(editor!.compareDocumentPosition(outline) & Node.DOCUMENT_POSITION_FOLLOWING),
    ).toBe(true);
    expect(screen.getByRole('button', { name: 'Edit blocks' }).className).toContain('xl:hidden');
    expect(screen.getByRole('button', { name: 'Back to page' }).className).toContain('xl:hidden');
  });

  it('keeps the current draft when record switching is declined', async () => {
    renderModule();
    fireEvent.click(await screen.findByRole('button', { name: /First page/ }));
    const title = await screen.findByLabelText('Title');
    fireEvent.change(title, { target: { value: 'Keep this edit' } });

    fireEvent.click(screen.getByRole('button', { name: /Second page/ }));
    // The console's own dialog, never window.confirm: a browser can suppress
    // that one per-origin and the discard would silently do nothing.
    const dialog = await screen.findByRole('dialog', { name: 'Discard unsaved page changes?' });
    expect(confirm).not.toHaveBeenCalled();
    expect(getAdminPage).not.toHaveBeenCalledWith('page-2');

    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('Keep this edit');

    fireEvent.click(screen.getByRole('button', { name: /Second page/ }));
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Discard and continue',
      }),
    );
    await waitFor(() => expect(getAdminPage).toHaveBeenCalledWith('page-2'));
    expect(((await screen.findByLabelText('Title')) as HTMLInputElement).value).toBe('Second page');
  });

  it('keeps an invalid raw block editor reachable until its JSON is fixed', async () => {
    vi.mocked(getAdminPage).mockResolvedValueOnce({
      ...firstPage,
      content: {
        version: 1,
        root: [{ id: 'custom-1', pluginId: 'custom', data: { value: 1 } }],
      },
    });
    renderModule();
    fireEvent.click(await screen.findByRole('button', { name: /First page/ }));
    const editor = await screen.findByLabelText('JSON data');
    fireEvent.change(editor, { target: { value: '{' } });
    expect(editor.getAttribute('aria-invalid')).toBe('true');
    expect(document.querySelector('textarea[aria-invalid="true"]')).toBe(editor);
    const error = screen.getByRole('alert');
    expect(editor.getAttribute('aria-describedby')).toBe(error.id);

    fireEvent.keyDown(editor, { key: 'Escape' });
    expect(editor.isConnected).toBe(true);

    fireEvent.change(editor, { target: { value: '{"value":2}' } });
    fireEvent.keyDown(editor, { key: 'Escape' });
    expect(editor.isConnected).toBe(false);
  });

  it('restores raw block validity when external data replaces an invalid draft', () => {
    const onValidityChange = vi.fn();
    const onChange = vi.fn();
    const node: BlockNode = { id: 'custom-1', pluginId: 'custom', data: { value: 1 } };
    const { rerender } = render(
      <BlockDataForm node={node} onChange={onChange} onValidityChange={onValidityChange} />,
    );
    const editor = screen.getByLabelText('JSON data') as HTMLTextAreaElement;
    fireEvent.change(editor, { target: { value: '{' } });
    expect(onValidityChange).toHaveBeenLastCalledWith(false);

    rerender(
      <BlockDataForm
        node={{ ...node, data: { value: 2 } }}
        onChange={onChange}
        onValidityChange={onValidityChange}
      />,
    );

    expect(editor.value).toContain('"value": 2');
    expect(editor.getAttribute('aria-invalid')).toBe('false');
    expect(onValidityChange).toHaveBeenLastCalledWith(true);
  });

  it('clears a failed page selection so loading can be retried', async () => {
    vi.mocked(getAdminPage).mockResolvedValueOnce(null).mockResolvedValueOnce(firstPage);
    renderModule();
    const first = await screen.findByRole('button', { name: /First page/ });

    fireEvent.click(first);
    await waitFor(() => expect(getAdminPage).toHaveBeenCalledTimes(1));
    fireEvent.click(first);

    await waitFor(() => expect(getAdminPage).toHaveBeenCalledTimes(2));
    expect(await screen.findByLabelText('Title')).toBeTruthy();
  });

  it('creates a page, selects it, and adds it to the page library', async () => {
    const createdPage: PageRecord = {
      ...firstPage,
      id: 'page-3',
      slug: 'third-page',
      title: 'Third page',
    };
    vi.mocked(createAdminPage).mockResolvedValueOnce({
      ok: true,
      status: 201,
      data: createdPage,
    });
    renderModule();

    const title = await openNewPageForm();
    fireEvent.change(title, { target: { value: 'Third page' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create page' }));

    await waitFor(() =>
      expect(createAdminPage).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Third page', slug: 'third-page' }),
      ),
    );
    expect(await screen.findByRole('button', { name: /Third page.*draft/i })).toBeTruthy();
    expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('Third page');
    // A created page closes the form; New opens it again, empty.
    expect(screen.queryByLabelText('New page title')).toBeNull();
    expect((await openNewPageForm()).value).toBe('');
  });

  it('opens the create form on demand and keeps a half-typed title on a second New', async () => {
    renderModule();
    const newButton = await screen.findByRole('button', { name: 'Start a new page' });
    expect(newButton.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByLabelText('New page title')).toBeNull();

    fireEvent.click(newButton);
    const title = screen.getByLabelText<HTMLInputElement>('New page title');
    expect(newButton.getAttribute('aria-expanded')).toBe('true');
    await waitFor(() => expect(document.activeElement).toBe(title));
    fireEvent.change(title, { target: { value: 'Pricing' } });

    fireEvent.click(newButton);
    expect(screen.getByLabelText<HTMLInputElement>('New page title').value).toBe('Pricing');

    fireEvent.keyDown(title, { key: 'Escape' });
    expect(screen.queryByLabelText('New page title')).toBeNull();
    fireEvent.click(newButton);
    expect(screen.getByLabelText<HTMLInputElement>('New page title').value).toBe('');

    fireEvent.click(screen.getByRole('button', { name: 'Cancel new page' }));
    expect(screen.queryByLabelText('New page title')).toBeNull();
  });

  it('opens the create form by itself when the library is empty', async () => {
    vi.mocked(listAdminPages).mockResolvedValueOnce([]);
    renderModule();

    expect(await screen.findByLabelText('New page title')).toBeTruthy();
    // Nothing to go back to, so no way to close it.
    expect(screen.queryByRole('button', { name: 'Cancel new page' })).toBeNull();
    expect(screen.getByText('Give the first page a title above to create it.')).toBeTruthy();
  });

  it('duplicates the open page as a new draft and opens the copy', async () => {
    const source: PageRecord = {
      ...firstPage,
      summary: 'About us',
      content: { version: 1, root: [{ id: 'hero-1', pluginId: 'hero', data: { title: 'Hi' } }] },
    };
    vi.mocked(getAdminPage).mockImplementation(async (id) =>
      id === firstPage.id ? source : id === secondPage.id ? secondPage : null,
    );
    const copy: PageRecord = {
      ...source,
      id: 'page-9',
      slug: 'first-page-copy-2',
      title: 'First page (copy)',
    };
    vi.mocked(createAdminPage)
      .mockResolvedValueOnce({ ok: false, status: 409, error: 'slug already exists' })
      .mockResolvedValueOnce({ ok: true, status: 201, data: copy });
    renderModule();

    fireEvent.click(await screen.findByRole('button', { name: /First page/ }));
    await waitFor(() =>
      expect((screen.getAllByLabelText('Title')[0] as HTMLInputElement).value).toBe('First page'),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate page' }));

    await waitFor(() => expect(createAdminPage).toHaveBeenCalledTimes(2));
    const [first, second] = vi.mocked(createAdminPage).mock.calls.map(([body]) => body);
    expect(first).toMatchObject({
      slug: 'first-page-copy',
      title: 'First page (copy)',
      summary: 'About us',
    });
    expect(second?.slug).toBe('first-page-copy-2');
    // Same blocks, fresh ids.
    expect(first?.content.root[0]).toMatchObject({ pluginId: 'hero', data: { title: 'Hi' } });
    expect(first?.content.root[0]?.id).not.toBe('hero-1');
    await waitFor(() =>
      expect((screen.getAllByLabelText('Title')[0] as HTMLInputElement).value).toBe(
        'First page (copy)',
      ),
    );
    expect(await screen.findByText('Duplicated as /pages/first-page-copy-2')).toBeTruthy();
  });

  it('does not offer Duplicate without the create permission', async () => {
    pageMocks.permissions = { create: false, edit: true, delete: true };
    renderModule();
    fireEvent.click(await screen.findByRole('button', { name: /First page/ }));
    await waitFor(() =>
      expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('First page'),
    );
    expect(screen.queryByRole('button', { name: 'Duplicate page' })).toBeNull();
  });

  it('guards duplicate Enter submissions while page creation is pending', async () => {
    const createdPage: PageRecord = {
      ...firstPage,
      id: 'page-3',
      slug: 'one-request',
      title: 'One request',
    };
    let releaseCreate!: () => void;
    vi.mocked(createAdminPage).mockImplementationOnce(async () => {
      await new Promise<void>((resolve) => {
        releaseCreate = resolve;
      });
      return { ok: true, status: 201, data: createdPage };
    });
    renderModule();

    const title = await openNewPageForm();
    fireEvent.change(title, { target: { value: 'One request' } });
    fireEvent.keyDown(title, { key: 'Enter' });
    fireEvent.keyDown(title, { key: 'Enter' });

    expect(createAdminPage).toHaveBeenCalledTimes(1);
    expect(
      (screen.getByRole('button', { name: 'Create page' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    act(() => releaseCreate());
    expect(await screen.findByRole('button', { name: /One request.*draft/i })).toBeTruthy();
  });

  it('saves edits and synchronizes the page library title', async () => {
    const renamedPage = { ...firstPage, title: 'Renamed page' };
    vi.mocked(updateAdminPage).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: renamedPage,
    });
    renderModule();
    fireEvent.click(await screen.findByRole('button', { name: /First page.*draft/i }));
    fireEvent.change(await screen.findByLabelText('Title'), {
      target: { value: renamedPage.title },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(updateAdminPage).toHaveBeenCalledWith(
        firstPage.id,
        expect.objectContaining({ title: renamedPage.title }),
      ),
    );
    expect(await screen.findByRole('button', { name: /Renamed page.*draft/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /First page.*draft/i })).toBeNull();
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('stamps every new block with an id no other block holds', async () => {
    // The server refuses a duplicate block id, and clock-derived ids repeat
    // inside one millisecond — a container and its starter child included.
    pageMocks.blockRegistry.push({ id: 'container', title: 'Container' });
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_754_000_000_000);
    try {
      renderModule();
      fireEvent.click(await screen.findByRole('button', { name: /First page.*draft/i }));
      await screen.findByLabelText('Slug');
      fireEvent.click(screen.getByRole('button', { name: '+ Container' }));
      fireEvent.click(screen.getByRole('button', { name: '+ Container' }));
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));

      await waitFor(() => expect(updateAdminPage).toHaveBeenCalled());
      const content = vi.mocked(updateAdminPage).mock.calls[0]![1].content;
      const ids: string[] = [];
      const walk = (nodes: { id: string; children?: unknown[] }[]) =>
        nodes.forEach((node) => {
          ids.push(node.id);
          walk((node.children ?? []) as { id: string; children?: unknown[] }[]);
        });
      walk(content.root);
      expect(ids).toHaveLength(4);
      expect(new Set(ids).size).toBe(ids.length);
    } finally {
      now.mockRestore();
    }
  });

  it('publishes a saved draft and updates filters and the live-page link', async () => {
    const publishedPage = { ...firstPage, published: true };
    vi.mocked(publishAdminPage).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: publishedPage,
    });
    renderModule();
    fireEvent.click(await screen.findByRole('button', { name: /First page.*draft/i }));
    await screen.findByLabelText('Title');

    expect(screen.queryByRole('link', { name: 'View live page' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Publish page' }),
    );

    await waitFor(() =>
      expect(publishAdminPage).toHaveBeenCalledWith(firstPage.id, firstPage.updated_at),
    );
    expect(await screen.findByRole('button', { name: /First page.*live/i })).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Unpublish' }) as HTMLButtonElement).disabled).toBe(
      false,
    );
    const liveLink = screen.getByRole('link', { name: 'View live page' });
    expect(liveLink.getAttribute('href')).toMatch(/\/pages\/first-page$/);

    fireEvent.click(screen.getByRole('button', { name: 'live' }));
    expect(screen.getByRole('button', { name: /First page.*live/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Second page.*draft/i })).toBeNull();
  });

  it('can leave the block editor for the preview once the page goes live', async () => {
    renderModule();
    fireEvent.click(await screen.findByRole('button', { name: /First page.*draft/i }));
    fireEvent.click(await screen.findByRole('button', { name: 'Write in Block Editor' }));
    const toggle = await screen.findByRole('button', { name: 'Show Preview' });

    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Publish page' }),
    );
    expect(await screen.findByRole('button', { name: /First page.*live/i })).toBeTruthy();

    expect((toggle as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(toggle);
    const enter = await screen.findByRole('button', { name: 'Write in Block Editor' });
    expect((enter as HTMLButtonElement).disabled).toBe(true);
  });

  it('unpublishes a live page and returns it to the draft filter', async () => {
    const publishedPage = { ...firstPage, published: true };
    vi.mocked(listAdminPages).mockResolvedValueOnce([publishedPage]);
    vi.mocked(getAdminPage).mockResolvedValueOnce(publishedPage);
    vi.mocked(unpublishAdminPage).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: firstPage,
    });
    renderModule();
    fireEvent.click(await screen.findByRole('button', { name: /First page.*live/i }));
    await screen.findByLabelText('Title');
    fireEvent.click(screen.getByRole('button', { name: 'live' }));

    fireEvent.click(screen.getByRole('button', { name: 'Unpublish' }));
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Unpublish page' }),
    );

    await waitFor(() =>
      expect(unpublishAdminPage).toHaveBeenCalledWith(firstPage.id, firstPage.updated_at),
    );
    expect(await screen.findByRole('button', { name: /First page.*draft/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'draft' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByRole('link', { name: 'View live page' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Publish' })).toBeTruthy();
  });

  it('deletes the selected page and removes it from the page library', async () => {
    renderModule();
    fireEvent.click(await screen.findByRole('button', { name: /First page.*draft/i }));
    await screen.findByLabelText('Title');
    fireEvent.click(screen.getByRole('button', { name: 'Delete page' }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('First page');
    expect(deleteAdminPage).not.toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();
    const erase = screen.getByRole('button', { name: 'Delete' }) as HTMLButtonElement;
    expect(erase.disabled).toBe(true);
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: firstPage.slug } });
    fireEvent.click(erase);

    await waitFor(() =>
      expect(deleteAdminPage).toHaveBeenCalledWith(firstPage.id, firstPage.updated_at),
    );
    expect(screen.queryByRole('button', { name: /First page.*draft/i })).toBeNull();
    expect(screen.getByRole('button', { name: /Second page.*draft/i })).toBeTruthy();
    expect(screen.getByText('Select or create a page')).toBeTruthy();
  });

  it('keeps the page when the delete confirmation is cancelled', async () => {
    renderModule();
    fireEvent.click(await screen.findByRole('button', { name: /First page.*draft/i }));
    await screen.findByLabelText('Title');
    fireEvent.click(screen.getByRole('button', { name: 'Delete page' }));

    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(deleteAdminPage).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /First page.*draft/i })).toBeTruthy();
  });

  it('keeps a failed delete confirmation open with the server error', async () => {
    vi.mocked(deleteAdminPage).mockResolvedValueOnce({
      ok: false,
      status: 409,
      error: 'Page changed; reload before deleting',
    });
    renderModule();
    fireEvent.click(await screen.findByRole('button', { name: /First page.*draft/i }));
    await screen.findByLabelText('Title');
    fireEvent.click(screen.getByRole('button', { name: 'Delete page' }));
    fireEvent.change(within(await screen.findByRole('dialog')).getByRole('textbox'), {
      target: { value: firstPage.slug },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() =>
      expect(deleteAdminPage).toHaveBeenCalledWith(firstPage.id, firstPage.updated_at),
    );
    await waitFor(() =>
      expect(screen.getByRole('dialog').textContent).toContain(
        'Page changed; reload before deleting',
      ),
    );
    expect(screen.getByRole('button', { name: /First page.*draft/i })).toBeTruthy();
  });

  it('filters the page library by title or slug and reports the narrowed count', async () => {
    renderModule();
    await screen.findByRole('button', { name: /First page.*draft/i });
    const search = screen.getByLabelText('Search pages');

    fireEvent.change(search, { target: { value: 'second' } });
    expect(screen.queryByRole('button', { name: /First page.*draft/i })).toBeNull();
    expect(screen.getByRole('button', { name: /Second page.*draft/i })).toBeTruthy();
    expect(screen.getByText('1/2')).toBeTruthy();

    fireEvent.change(search, { target: { value: 'first-page' } });
    expect(screen.getByRole('button', { name: /First page.*draft/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Second page.*draft/i })).toBeNull();

    fireEvent.change(search, { target: { value: 'nothing here' } });
    expect(screen.getByText('No pages match “nothing here”.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'live' }));
    expect(screen.getByText('No live pages match “nothing here”.')).toBeTruthy();
  });

  it('recovers from a list failure when Retry succeeds', async () => {
    vi.mocked(listAdminPages).mockRejectedValueOnce(new Error('Pages are offline'));
    renderModule();

    expect((await screen.findByRole('alert')).textContent).toContain('Pages are offline');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => expect(listAdminPages).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole('button', { name: /First page.*draft/i })).toBeTruthy();
    expect(screen.queryByText('Pages are offline')).toBeNull();
  });

  it('surfaces a rejected save and allows the edit to be retried', async () => {
    const renamedPage = { ...firstPage, title: 'Retry this title' };
    vi.mocked(updateAdminPage)
      .mockRejectedValueOnce(new Error('Save is offline'))
      .mockResolvedValueOnce({ ok: true, status: 200, data: renamedPage });
    renderModule();
    fireEvent.click(await screen.findByRole('button', { name: /First page.*draft/i }));
    fireEvent.change(await screen.findByLabelText('Title'), {
      target: { value: renamedPage.title },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Save is offline')).toBeTruthy();
    await waitFor(() =>
      expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(
        false,
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('button', { name: /Retry this title.*draft/i })).toBeTruthy();
    expect(updateAdminPage).toHaveBeenCalledTimes(2);
  });

  it('confirms before a revision-conflict reload throws the local edits away', async () => {
    const serverVersion = {
      ...firstPage,
      title: 'Server version',
      updated_at: '2026-08-07T05:10:00Z',
    };
    vi.mocked(getAdminPage).mockResolvedValueOnce(firstPage).mockResolvedValueOnce(serverVersion);
    vi.mocked(updateAdminPage).mockResolvedValueOnce({
      ok: false,
      status: 409,
      error: 'page changed; reload and try again',
    });
    renderModule();
    fireEvent.click(await screen.findByRole('button', { name: /First page.*draft/i }));
    fireEvent.change(await screen.findByLabelText('Title'), { target: { value: 'Local edit' } });

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    const reload = await screen.findByRole('button', { name: 'Discard my changes and reload' });

    // Declining keeps the rejected draft — the 409 banner is the one moment the
    // local copy is the only copy of the operator's work.
    fireEvent.click(reload);
    const dialog = await screen.findByRole('dialog', { name: 'Discard unsaved page changes?' });
    expect(confirm).not.toHaveBeenCalled();
    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(getAdminPage).toHaveBeenCalledTimes(1);
    expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('Local edit');

    fireEvent.click(reload);
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Discard and continue',
      }),
    );
    await waitFor(() =>
      expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('Server version'),
    );
    expect(getAdminPage).toHaveBeenCalledTimes(2);
  });

  it('treats a taken slug on save as a slug problem, not a revision conflict', async () => {
    vi.mocked(updateAdminPage).mockResolvedValueOnce({
      ok: false,
      status: 409,
      error: 'page slug already exists',
    });
    renderModule();
    fireEvent.click(await screen.findByRole('button', { name: /First page.*draft/i }));
    fireEvent.change(await screen.findByLabelText('Slug'), { target: { value: 'second-page' } });

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('page slug already exists')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Discard my changes and reload' })).toBeNull();
    expect((screen.getByLabelText('Slug') as HTMLInputElement).value).toBe('second-page');
  });

  it('exposes accessible creation, filter, and slug-validation controls', async () => {
    renderModule();
    expect(await screen.findByRole('button', { name: 'Start a new page' })).toBeTruthy();
    expect(screen.queryByLabelText('New page title')).toBeNull();
    expect(await openNewPageForm()).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Refresh pages' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'all' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: /First page.*draft/i }));

    const slug = await screen.findByLabelText('Slug');
    expect(slug.getAttribute('aria-describedby')).toBe('page-slug-help');
    fireEvent.change(slug, { target: { value: 'Bad slug' } });
    expect(slug.getAttribute('aria-invalid')).toBe('true');
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('Use lowercase letters, numbers, and single hyphens.')).toBeTruthy();

    fireEvent.change(slug, { target: { value: 'valid-page-slug' } });
    expect(slug.getAttribute('aria-invalid')).toBe('false');
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(
      false,
    );
  });

  it('announces initial loading and bounds the mobile page library', async () => {
    const request = deferred<PageRecord[]>();
    vi.mocked(listAdminPages).mockReturnValueOnce(request.promise);
    renderModule();

    // Scoped to the module: the toast portal is a `role="status"` region too.
    expect(screen.getByText('Loading pages').closest('[role="status"]')).toBeTruthy();
    act(() => request.resolve([firstPage, secondPage]));

    await screen.findByRole('button', { name: /First page.*draft/i });
    const library = screen.getByRole('complementary', { name: 'Page library' });
    expect(library.className).toContain('max-h-[70dvh]');
    expect(library.className).toContain('min-h-0');
    // The controls stay put; only the list scrolls.
    expect(library.querySelector('ul')?.parentElement?.className).toContain('overflow-y-auto');
    expect(library.parentElement?.className).toContain('md:grid');
    expect(library.parentElement?.className).not.toContain('lg:grid');

    fireEvent.click(screen.getByRole('button', { name: /First page.*draft/i }));
    const outline = await screen.findByRole('complementary', { name: 'Block outline' });
    const editor = (await screen.findByLabelText('Title')).closest('section');
    expect(outline.className).toContain('min-h-0');
    expect(outline.className).toContain('overflow-y-auto');
    expect(editor?.className).toContain('min-h-0');
    expect(editor?.className).toContain('overflow-y-auto');
  });

  it('locks the displayed editor while another page is opening', async () => {
    renderModule();
    await openNewPageForm();
    const first = await screen.findByRole('button', { name: /First page.*draft/i });
    fireEvent.click(first);
    const title = (await screen.findByLabelText('Title')) as HTMLInputElement;
    expect(first.getAttribute('aria-current')).toBe('page');

    const request = deferred<PageRecord | null>();
    vi.mocked(getAdminPage).mockReturnValueOnce(request.promise);
    fireEvent.click(screen.getByRole('button', { name: /Second page.*draft/i }));

    expect(title.disabled).toBe(true);
    expect((screen.getByLabelText('New page title') as HTMLInputElement).disabled).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Refresh pages' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      (screen.getByRole('button', { name: /First page.*draft/i }) as HTMLButtonElement).disabled,
    ).toBe(true);

    act(() => request.resolve(secondPage));
    await waitFor(() =>
      expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('Second page'),
    );
    expect(
      screen.getByRole('button', { name: /Second page.*draft/i }).getAttribute('aria-current'),
    ).toBe('page');
  });

  it('locks the existing page and creation field while create is pending', async () => {
    const createdPage: PageRecord = {
      ...firstPage,
      id: 'page-3',
      slug: 'created-page',
      title: 'Created page',
    };
    renderModule();
    fireEvent.click(await screen.findByRole('button', { name: /First page.*draft/i }));
    const pageTitle = (await screen.findByLabelText('Title')) as HTMLInputElement;
    const createTitle = await openNewPageForm();
    fireEvent.change(createTitle, { target: { value: createdPage.title } });
    const request = deferred<Awaited<ReturnType<typeof createAdminPage>>>();
    vi.mocked(createAdminPage).mockReturnValueOnce(request.promise);

    fireEvent.click(screen.getByRole('button', { name: 'Create page' }));

    expect(pageTitle.disabled).toBe(true);
    expect(createTitle.disabled).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Refresh pages' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    act(() => request.resolve({ ok: true, status: 201, data: createdPage }));
    expect(await screen.findByRole('button', { name: /Created page.*draft/i })).toBeTruthy();
  });

  it('blocks mutations during refresh and preserves the current draft', async () => {
    renderModule();
    fireEvent.click(await screen.findByRole('button', { name: /First page.*draft/i }));
    const title = (await screen.findByLabelText('Title')) as HTMLInputElement;
    fireEvent.change(title, { target: { value: 'Local edit' } });
    const request = deferred<PageRecord[]>();
    vi.mocked(listAdminPages).mockReturnValueOnce(request.promise);

    fireEvent.click(screen.getByRole('button', { name: 'Refresh pages' }));

    expect(title.disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(updateAdminPage).not.toHaveBeenCalled();
    act(() => request.resolve([firstPage, secondPage]));

    await waitFor(() => expect(title.disabled).toBe(false));
    expect(title.value).toBe('Local edit');
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(
      false,
    );
  });

  it('preserves the loaded page library when a manual refresh fails', async () => {
    renderModule();
    expect(await screen.findByRole('button', { name: /First page.*draft/i })).toBeTruthy();
    vi.mocked(listAdminPages).mockRejectedValueOnce(new Error('Refresh failed'));

    fireEvent.click(screen.getByRole('button', { name: 'Refresh pages' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Refresh failed');
    expect(screen.getByRole('button', { name: /First page.*draft/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Second page.*draft/i })).toBeTruthy();
  });

  it('rejects leading and trailing slug whitespace', async () => {
    renderModule();
    fireEvent.click(await screen.findByRole('button', { name: /First page.*draft/i }));
    const slug = (await screen.findByLabelText('Slug')) as HTMLInputElement;

    fireEvent.change(slug, { target: { value: ' first-page ' } });

    expect(slug.getAttribute('aria-invalid')).toBe('true');
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
    expect(updateAdminPage).not.toHaveBeenCalled();
  });

  it('honors create, edit, and delete permissions independently', async () => {
    pageMocks.permissions = { create: false, edit: false, delete: false };
    renderModule();

    expect(await screen.findByRole('button', { name: /First page.*draft/i })).toBeTruthy();
    expect(screen.queryByLabelText('New page title')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Start a new page' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /First page.*draft/i }));
    expect(((await screen.findByLabelText('Title')) as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByText('You have read-only access to this page.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Publish' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete page' })).toBeNull();
  });

  it('keeps published pages read-only until unpublish succeeds', async () => {
    const publishedPage = { ...firstPage, published: true };
    vi.mocked(listAdminPages).mockResolvedValueOnce([publishedPage]);
    vi.mocked(getAdminPage).mockResolvedValueOnce(publishedPage);
    vi.mocked(unpublishAdminPage).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: firstPage,
    });
    renderModule();
    fireEvent.click(await screen.findByRole('button', { name: /First page.*live/i }));

    const title = (await screen.findByLabelText('Title')) as HTMLInputElement;
    expect(title.disabled).toBe(true);
    expect((screen.getByLabelText('Slug') as HTMLInputElement).disabled).toBe(true);
    expect(
      screen.getByText(/This page is live, so its content is locked\. Unpublish it to edit/),
    ).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Unpublish' }));
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Unpublish page' }),
    );

    await waitFor(() =>
      expect(unpublishAdminPage).toHaveBeenCalledWith(firstPage.id, firstPage.updated_at),
    );
    await waitFor(() => expect(title.disabled).toBe(false));
    expect(screen.getByRole('button', { name: 'Publish' })).toBeTruthy();
  });

  it('inserts a new block after the selected block instead of at the end', async () => {
    pageMocks.blockRegistry.push({ id: 'text', title: 'Text' });
    vi.mocked(getAdminPage).mockResolvedValueOnce({
      ...firstPage,
      content: {
        version: 1,
        root: [
          { id: 'hero-1', pluginId: 'hero', data: {} },
          { id: 'cta-1', pluginId: 'cta', data: {} },
        ],
      },
    });
    renderModule();
    fireEvent.click(await screen.findByRole('button', { name: /First page.*draft/i }));
    await screen.findByLabelText('Slug');
    expect(outlineLabels()).toEqual(['Hero', 'Call to action']);
    expect(screen.getByText('New blocks are added after the selected block.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '+ Text' }));

    expect(outlineLabels()).toEqual(['Hero', 'Text', 'Call to action']);
  });

  it('moves a nested block out of its container', async () => {
    vi.mocked(getAdminPage).mockResolvedValueOnce({
      ...firstPage,
      content: {
        version: 1,
        root: [
          {
            id: 'container-1',
            pluginId: 'container',
            data: {},
            children: [{ id: 'text-1', pluginId: 'text', data: { body: 'Nested' } }],
          },
        ],
      },
    });
    renderModule();
    fireEvent.click(await screen.findByRole('button', { name: /First page.*draft/i }));
    await screen.findByLabelText('Slug');
    expect(screen.queryByRole('button', { name: 'Move out of container' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Text' }));
    fireEvent.click(screen.getByRole('button', { name: 'Move out of container' }));

    expect(outlineLabels()).toEqual(['Container', 'Text']);
    expect(outlineDepths()).toEqual([0, 0]);
    expect(screen.queryByRole('button', { name: 'Move out of container' })).toBeNull();
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(
      false,
    );
  });

  it('confirms publishing and names the public URL the page goes live at', async () => {
    renderModule();
    fireEvent.click(await screen.findByRole('button', { name: /First page.*draft/i }));
    await screen.findByLabelText('Title');

    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('/pages/first-page');
    expect(publishAdminPage).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(publishAdminPage).not.toHaveBeenCalled();
  });

  it('confirms unpublishing and warns that the live URL starts returning 404', async () => {
    const publishedPage = { ...firstPage, published: true };
    vi.mocked(listAdminPages).mockResolvedValueOnce([publishedPage]);
    vi.mocked(getAdminPage).mockResolvedValueOnce(publishedPage);
    renderModule();
    fireEvent.click(await screen.findByRole('button', { name: /First page.*live/i }));
    await screen.findByLabelText('Title');

    fireEvent.click(screen.getByRole('button', { name: 'Unpublish' }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('starts returning 404 for visitors');
    expect(unpublishAdminPage).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(unpublishAdminPage).not.toHaveBeenCalled();
  });

  it('says a page is live in the delete confirmation', async () => {
    const publishedPage = { ...firstPage, published: true };
    vi.mocked(listAdminPages).mockResolvedValueOnce([publishedPage]);
    vi.mocked(getAdminPage).mockResolvedValueOnce(publishedPage);
    renderModule();
    fireEvent.click(await screen.findByRole('button', { name: /First page.*live/i }));
    await screen.findByLabelText('Title');

    fireEvent.click(screen.getByRole('button', { name: 'Delete page' }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('This page is LIVE at');
    expect(dialog.textContent).toContain('start returning 404 for visitors');
  });

  it('flags the page the landing hero renders before it can be unpublished or renamed', async () => {
    vi.mocked(getAdminSiteConfig).mockResolvedValue({ homeHeroPageSlug: 'first-page' });
    const publishedPage = { ...firstPage, published: true };
    vi.mocked(listAdminPages).mockResolvedValueOnce([publishedPage, secondPage]);
    vi.mocked(getAdminPage).mockResolvedValueOnce(publishedPage);
    renderModule();
    fireEvent.click(await screen.findByRole('button', { name: /First page.*live/i }));

    expect(await screen.findByText('Used by the landing hero')).toBeTruthy();
    expect(screen.getByText(/renaming it blanks the public homepage hero/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Unpublish' }));
    expect((await screen.findByRole('dialog')).textContent).toContain(
      'public homepage hero band goes blank',
    );
  });

  it('leaves an unreferenced page without the landing-hero warning', async () => {
    vi.mocked(getAdminSiteConfig).mockResolvedValue({ homeHeroPageSlug: 'second-page' });
    renderModule();
    fireEvent.click(await screen.findByRole('button', { name: /First page.*draft/i }));
    await screen.findByLabelText('Slug');

    expect(screen.queryByText('Used by the landing hero')).toBeNull();
  });

  it('suggests a free slug when the derived page slug is already taken', async () => {
    vi.mocked(createAdminPage).mockResolvedValueOnce({
      ok: false,
      status: 409,
      error: 'page slug already exists',
    });
    renderModule();
    await screen.findByRole('button', { name: /First page.*draft/i });
    const title = await openNewPageForm();
    fireEvent.change(title, { target: { value: 'First page' } });
    expect(screen.getByText('Creates /pages/first-page')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Create page' }));

    const slug = (await screen.findByLabelText('New page slug')) as HTMLInputElement;
    await waitFor(() => expect(slug.value).toBe('first-page-2'));
    expect(screen.getByRole('alert').textContent).toContain('/pages/first-page is taken');

    vi.mocked(createAdminPage).mockResolvedValueOnce({
      ok: true,
      status: 201,
      data: { ...firstPage, id: 'page-3', slug: 'first-page-2', title: 'First page' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create page' }));

    await waitFor(() =>
      expect(createAdminPage).toHaveBeenLastCalledWith(
        expect.objectContaining({ slug: 'first-page-2' }),
      ),
    );
    expect(screen.queryByLabelText('New page slug')).toBeNull();
  });

  it('reports a slug collision once, without also toasting the raw server error', async () => {
    vi.mocked(createAdminPage).mockResolvedValueOnce({
      ok: false,
      status: 409,
      error: 'page slug already exists',
    });
    renderModule();
    await screen.findByRole('button', { name: /First page.*draft/i });
    fireEvent.change(await openNewPageForm(), { target: { value: 'First page' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create page' }));

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('/pages/first-page is taken'),
    );
    expect(screen.queryByText('page slug already exists')).toBeNull();
  });

  it('confirms removing a container before its nested blocks go with it', async () => {
    vi.mocked(getAdminPage).mockResolvedValueOnce({
      ...firstPage,
      content: {
        version: 1,
        root: [
          {
            id: 'container-1',
            pluginId: 'container',
            data: {},
            children: [{ id: 'text-1', pluginId: 'text', data: { body: 'Nested' } }],
          },
        ],
      },
    });
    renderModule();
    fireEvent.click(await screen.findByRole('button', { name: /First page.*draft/i }));
    await screen.findByLabelText('Slug');

    fireEvent.click(screen.getByRole('button', { name: 'Remove Container' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Remove Container and 1 nested block?',
    });
    expect(confirm).not.toHaveBeenCalled();
    expect(outlineLabels()).toEqual(['Container', 'Text']);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove blocks' }));
    await waitFor(() => expect(outlineLabels()).toEqual([]));
  });

  it('rejects a hand-typed page slug that is not URL safe', async () => {
    renderModule();
    await screen.findByRole('button', { name: /First page.*draft/i });
    fireEvent.change(await openNewPageForm(), { target: { value: 'Pricing' } });
    fireEvent.change(screen.getByLabelText('New page slug'), { target: { value: 'Bad Slug' } });

    expect(
      (screen.getByRole('button', { name: 'Create page' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(screen.getByText('Use lowercase letters, numbers, and single hyphens.')).toBeTruthy();
    expect(createAdminPage).not.toHaveBeenCalled();
  });

  it('does not let Enter bypass invalid new-page slug validation', async () => {
    renderModule();
    await screen.findByRole('button', { name: /First page.*draft/i });
    fireEvent.change(await openNewPageForm(), { target: { value: 'Pricing' } });
    const slug = screen.getByLabelText('New page slug');
    fireEvent.change(slug, { target: { value: 'Bad Slug' } });
    fireEvent.keyDown(slug, { key: 'Enter' });

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Use lowercase letters, numbers, and single hyphens.',
    );
    expect(createAdminPage).not.toHaveBeenCalled();
  });

  it('explains a missing live link in the reading order instead of a dead control', async () => {
    renderModule();
    fireEvent.click(await screen.findByRole('button', { name: /First page.*draft/i }));
    await screen.findByLabelText('Title');

    expect(screen.queryByText('Not published')).toBeNull();
    expect(screen.getByText('Publish this page to open its public URL.')).toBeTruthy();
  });

  it('edits the CTA variant with the dedicated form control', () => {
    const onChange = vi.fn();
    render(
      <BlockDataForm
        node={{
          id: 'cta-1',
          pluginId: 'cta',
          data: { label: 'Open', href: '/learn', variant: 'secondary' },
        }}
        onChange={onChange}
      />,
    );

    const variant = screen.getByLabelText('Variant') as HTMLSelectElement;
    expect(variant.value).toBe('secondary');
    fireEvent.change(variant, { target: { value: 'primary' } });
    expect(onChange).toHaveBeenLastCalledWith({ variant: 'primary' });
  });
});
