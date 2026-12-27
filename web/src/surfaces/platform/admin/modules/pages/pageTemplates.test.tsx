/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createAdminPage,
  getAdminPage,
  listAdminPages,
} from '@linearbits/shared/api/adminUsersApi';
import type { PageRecord } from '@linearbits/shared/api/usersApi';
import { getBlockPlugin, safeHref } from '@linearbits/shared/blocks/registry';
import type { BlockNode } from '@linearbits/shared/blocks/types';
import { templateProblems } from '@linearbits/shared/templates';
import { resetTemplateLibrariesForTests } from '@/lib/templates';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { PagesModule } from './PagesModule';
import { newBlockNode, pageBlanks } from './pagesHelpers';
import { PAGE_TEMPLATE_CATEGORIES, PAGE_TEMPLATES, startPageFrom } from './pageTemplates';

vi.mock('@linearbits/shared/api/adminUsersApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@linearbits/shared/api/adminUsersApi')>()),
  createAdminPage: vi.fn(),
  getAdminPage: vi.fn(),
  getAdminSiteConfig: vi.fn(async () => ({ homeHeroPageSlug: '' })),
  listAdminPages: vi.fn(),
}));
vi.mock('@admin/shell/useAdminPermission', () => ({ useAdminPermission: () => true }));

const page = (over: Partial<PageRecord> = {}): PageRecord => ({
  id: 'page-1',
  slug: 'first-page',
  title: 'First page',
  summary: '',
  content: { version: 1, root: [] },
  published: false,
  updated_at: '2026-12-01T05:00:00Z',
  ...over,
});

const allBlocks = (root: readonly BlockNode[]): BlockNode[] =>
  root.flatMap((node) => [node, ...allBlocks(node.children ?? [])]);

async function startNewPage(title: string, template?: string) {
  fireEvent.click(await screen.findByRole('button', { name: 'Start a new page' }));
  fireEvent.change(screen.getByLabelText('New page title'), { target: { value: title } });
  if (template) {
    fireEvent.click(screen.getByRole('button', { name: /^Start from:/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Page templates' });
    fireEvent.click(within(dialog).getByRole('button', { name: template }));
  }
}

beforeEach(() => {
  localStorage.clear();
  resetTemplateLibrariesForTests();
  vi.mocked(listAdminPages).mockResolvedValue([page()]);
  vi.mocked(getAdminPage).mockResolvedValue(page());
  vi.mocked(createAdminPage)
    .mockReset()
    .mockImplementation(async (body) => ({
      ok: true,
      status: 201,
      data: page({ ...body, id: 'page-9', summary: body.summary ?? '' }),
    }));
});
afterEach(cleanup);

describe('page templates', () => {
  it('ships ten distinct pages built from blocks the server accepts', () => {
    expect(PAGE_TEMPLATES).toHaveLength(10);
    expect(new Set(PAGE_TEMPLATES.map((item) => item.id)).size).toBe(PAGE_TEMPLATES.length);
    const categories = new Set<string>(PAGE_TEMPLATE_CATEGORIES.map((item) => item.id));
    for (const template of PAGE_TEMPLATES) {
      expect(categories.has(template.category ?? ''), template.id).toBe(true);
      expect(templateProblems(template.payload), template.id).toEqual([]);
      for (const node of allBlocks(template.payload.root)) {
        const plugin = getBlockPlugin(node.pluginId);
        expect(plugin, `${template.id}: ${node.pluginId}`).toBeTruthy();
        expect(Object.keys(plugin!.defaultData)).toEqual(
          expect.arrayContaining(Object.keys(node.data)),
        );
        for (const href of [node.data.href, node.data.ctaHref]) {
          if (href !== undefined) expect(safeHref(href), template.id).toBe(href);
        }
      }
    }
  });

  it('puts the title in, keeps the blanks as written, and gives every block its own id', () => {
    const template = PAGE_TEMPLATES.find((item) => item.id === 'getting-started')!;
    const first = startPageFrom(template, 'Your first week');
    const second = startPageFrom(template, 'Your first week');
    expect(first.root[0]?.data.title).toBe('Your first week');
    expect(JSON.stringify(first.root)).toContain('Step 1: [[first thing to do]]');
    const ids = [...allBlocks(first.root), ...allBlocks(second.root)].map((node) => node.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('counts blanks in text but not in code', () => {
    expect(
      pageBlanks([
        { id: 'a', pluginId: 'text', data: { body: 'On [[date]] and [[date]]' } },
        { id: 'b', pluginId: 'codeSnippet', data: { code: 'if [[ -f x ]]; then' } },
        { id: 'c', pluginId: 'faq', data: { items: [{ question: '[[Q]]', answer: 'Yes' }] } },
      ]),
    ).toEqual(['date', 'Q']);
    expect(pageBlanks([newBlockNode('hero')])).toEqual([]);
  });

  it('counts the blanks of the summary, which search results show', () => {
    expect(
      pageBlanks(
        [{ id: 'a', pluginId: 'text', data: { body: 'On [[date]]' } }],
        '[[Event]] on [[date]].',
      ),
    ).toEqual(['Event', 'date']);
  });
});

describe('starting a page from a template', () => {
  const show = () =>
    render(
      <ToastProvider>
        <PagesModule />
      </ToastProvider>,
    );

  it('creates the new page with the template blocks', async () => {
    show();
    await startNewPage('Share a plan', 'Help article');
    expect(createAdminPage).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Create page' }));
    await waitFor(() => expect(createAdminPage).toHaveBeenCalledTimes(1));
    const body = vi.mocked(createAdminPage).mock.calls[0]![0];
    expect(body).toMatchObject({
      title: 'Share a plan',
      slug: 'share-a-plan',
      summary: 'How to [[do the task]] in LinearBits.',
    });
    expect(body.content.root.map((node) => node.pluginId)).toEqual(['hero', 'text', 'text', 'faq']);

    fireEvent.click(await screen.findByRole('button', { name: 'Start a new page' }));
    expect(screen.getByRole('button', { name: 'Start from: headline only' })).toBeTruthy();
  });

  it('still starts with a headline only when no template is chosen', async () => {
    show();
    await startNewPage('Plain page');
    fireEvent.click(screen.getByRole('button', { name: 'Create page' }));
    await waitFor(() => expect(createAdminPage).toHaveBeenCalledTimes(1));
    const body = vi.mocked(createAdminPage).mock.calls[0]![0];
    expect(body.content.root).toHaveLength(1);
    expect(body.content.root[0]).toMatchObject({
      pluginId: 'hero',
      data: getBlockPlugin('hero')!.defaultData,
    });
  });

  it('asks before it leaves an open page with unsaved edits, and leaves the edits alone', async () => {
    show();
    fireEvent.click(await screen.findByRole('button', { name: /First page/ }));
    const title = await screen.findByLabelText<HTMLInputElement>('Title');
    fireEvent.change(title, { target: { value: 'Keep this edit' } });

    await startNewPage('Share a plan', 'Help article');
    expect(screen.getByLabelText<HTMLInputElement>('Title').value).toBe('Keep this edit');
    fireEvent.click(screen.getByRole('button', { name: 'Create page' }));
    const guard = await screen.findByRole('dialog', { name: 'Discard unsaved page changes?' });
    expect(createAdminPage).not.toHaveBeenCalled();
    fireEvent.keyDown(guard, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByLabelText<HTMLInputElement>('Title').value).toBe('Keep this edit');
    expect(createAdminPage).not.toHaveBeenCalled();
  });

  it('names the blanks visitors would see before a page goes live', async () => {
    vi.mocked(getAdminPage).mockResolvedValue(
      page({
        summary: 'How to [[do the task]].',
        content: {
          version: 1,
          root: [{ id: 't', pluginId: 'text', data: { body: 'We answer on [[days and hours]].' } }],
        },
      }),
    );
    show();
    fireEvent.click(await screen.findByRole('button', { name: /First page/ }));
    await screen.findByLabelText('Title');
    fireEvent.click(screen.getByRole('button', { name: /^Publish/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Publish this page?' });
    expect(within(dialog).getByRole('note').textContent).toContain('do the task; days and hours');
  });
});
