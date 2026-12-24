/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ToastProvider } from '@admin/shell/ToastProvider';
import {
  archiveAdminPlanTemplate,
  createAdminPlanTemplate,
  deleteAdminPlanTemplate,
  fetchAdminPlanTemplate,
  fetchAdminPlanTemplates,
  publishAdminPlanTemplate,
  reorderAdminPlanTemplates,
  restoreAdminPlanTemplate,
  updateAdminPlanTemplate,
  type AdminPlanTemplate,
} from './planTemplatesApi';
import { pullAdminContentCatalog } from '@linearbits/shared/api/contentApi';
import { PlanTemplatesPanel } from './PlanTemplatesPanel';

const permission = vi.hoisted(() => ({ canEdit: true }));

vi.mock('@admin/shell/useAdminPermission', () => ({
  useAdminPermission: () => permission.canEdit,
}));
const downloadCsvMock = vi.hoisted(() => vi.fn());
vi.mock('@admin/lib/csv', async () => ({
  ...(await vi.importActual<typeof import('@admin/lib/csv')>('@admin/lib/csv')),
  downloadCsv: downloadCsvMock,
}));
const recordExportMock = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock('@admin/lib/exportAudit', () => ({ recordConsoleExport: recordExportMock }));

vi.mock('./planTemplatesApi', () => ({
  archiveAdminPlanTemplate: vi.fn(),
  createAdminPlanTemplate: vi.fn(),
  deleteAdminPlanTemplate: vi.fn(),
  fetchAdminPlanTemplate: vi.fn(),
  fetchAdminPlanTemplates: vi.fn(),
  publishAdminPlanTemplate: vi.fn(),
  reorderAdminPlanTemplates: vi.fn(),
  restoreAdminPlanTemplate: vi.fn(),
  updateAdminPlanTemplate: vi.fn(),
}));

vi.mock('@linearbits/shared/api/contentApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/contentApi')>(
    '@linearbits/shared/api/contentApi',
  )),
  pullAdminContentCatalog: vi.fn(),
}));

const template: AdminPlanTemplate = {
  id: 'graph-interview',
  title: 'Graph Interview',
  tagline: 'Graph patterns for interviews.',
  icon: 'Network',
  accent: '#22d3ee',
  targetMinutes: 60,
  sortOrder: 0,
  isFreeSet: false,
  status: 'draft',
  publishedAt: null,
  archivedAt: null,
  createdAt: '2026-08-16T00:00:00Z',
  updatedAt: '2026-08-16T00:00:00Z',
  version: 4,
  referencedPlanCount: 0,
  stats: {
    itemCount: 2,
    resolvedCount: 2,
    unresolvedCount: 0,
    estimatedMinutes: 30,
    easy: 1,
    medium: 1,
    hard: 0,
  },
  items: [
    { itemId: 'bfs', position: 0, resolved: true, title: 'Breadth First Search' },
    { itemId: 'dfs', position: 1, resolved: true, title: 'Depth First Search' },
  ],
  unresolvedItemIds: [],
};

const catalog = [
  {
    id: 'algorithms',
    title: 'Algorithms',
    group: 'curated',
    family: 'Algorithms',
    problemCount: 2,
    topics: [
      {
        id: 'graphs',
        title: 'Graphs',
        items: [
          {
            id: 'bfs',
            kind: 'problem',
            title: 'Breadth First Search',
            difficulty: 'Easy',
            estimatedMinutes: 15,
          },
          {
            id: 'dfs',
            kind: 'problem',
            title: 'Depth First Search',
            difficulty: 'Medium',
            estimatedMinutes: 15,
          },
        ],
      },
    ],
  },
];

function renderPanel() {
  return render(
    <ToastProvider>
      <PlanTemplatesPanel />
    </ToastProvider>,
  );
}

beforeEach(() => {
  permission.canEdit = true;
  vi.mocked(fetchAdminPlanTemplates).mockResolvedValue([template]);
  vi.mocked(fetchAdminPlanTemplate).mockResolvedValue(template);
  vi.mocked(pullAdminContentCatalog).mockResolvedValue(catalog as never);
  vi.mocked(updateAdminPlanTemplate).mockResolvedValue({ ok: true, status: 200, data: template });
  vi.mocked(createAdminPlanTemplate).mockResolvedValue({ ok: true, status: 201, data: template });
  vi.mocked(publishAdminPlanTemplate).mockResolvedValue({
    ok: true,
    status: 200,
    data: { ...template, status: 'published', version: 5 },
  });
  vi.mocked(archiveAdminPlanTemplate).mockResolvedValue({ ok: true, status: 200, data: template });
  vi.mocked(restoreAdminPlanTemplate).mockResolvedValue({ ok: true, status: 200, data: template });
  vi.mocked(deleteAdminPlanTemplate).mockResolvedValue({ ok: true, status: 204, data: null });
  vi.mocked(reorderAdminPlanTemplates).mockResolvedValue({
    ok: true,
    status: 200,
    data: { rows: [template], total: 1 },
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  recordExportMock.mockResolvedValue(undefined);
});

describe('PlanTemplatesPanel export', () => {
  it('exports the filtered list after the audit row', async () => {
    vi.mocked(fetchAdminPlanTemplates).mockResolvedValue([
      template,
      { ...template, id: 'archived-one', title: 'Old', status: 'archived' },
    ]);
    renderPanel();
    await screen.findByRole('list', { name: 'Plan templates' });
    fireEvent.change(screen.getByLabelText('Filter plan template status'), {
      target: { value: 'archived' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Export plan templates CSV' }));
    await waitFor(() => expect(downloadCsvMock).toHaveBeenCalledTimes(1));
    expect(recordExportMock).toHaveBeenCalledWith('plan_templates', 1, {
      q: '',
      status: 'archived',
    });
    expect(recordExportMock.mock.invocationCallOrder[0]!).toBeLessThan(
      downloadCsvMock.mock.invocationCallOrder[0]!,
    );
    expect(downloadCsvMock.mock.calls[0]![0]).toBe('plan-templates');
    expect((downloadCsvMock.mock.calls[0]![2] as AdminPlanTemplate[]).map((row) => row.id)).toEqual(
      ['archived-one'],
    );
  });

  it('builds no templates file when the export cannot be audited', async () => {
    recordExportMock.mockRejectedValueOnce(new Error('audit down'));
    renderPanel();
    await screen.findByRole('list', { name: 'Plan templates' });
    fireEvent.click(screen.getByRole('button', { name: 'Export plan templates CSV' }));
    await waitFor(() => expect(recordExportMock).toHaveBeenCalledTimes(1));
    expect(downloadCsvMock).not.toHaveBeenCalled();
    expect(await screen.findByText(/audit down/)).toBeTruthy();
  });
});

describe('PlanTemplatesPanel', () => {
  it('lets content viewers inspect templates without offering writes', async () => {
    permission.canEdit = false;
    renderPanel();

    expect(await screen.findByText(/Difficulty preview: 1 easy/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'New template' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Move Graph Interview up' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Publish' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
    expect((screen.getByRole('textbox', { name: /^Title/i }) as HTMLInputElement).disabled).toBe(
      true,
    );
    expect(
      (screen.getByRole('combobox', { name: 'Add catalog item' }) as HTMLSelectElement).disabled,
    ).toBe(true);
    expect((screen.getByRole('button', { name: 'Remove bfs' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(updateAdminPlanTemplate).not.toHaveBeenCalled();
  });

  it('shows actionable empty states when no templates exist', async () => {
    vi.mocked(fetchAdminPlanTemplates).mockResolvedValueOnce([]);
    const { container } = renderPanel();

    expect(
      await screen.findByText('No plan templates yet. Create the first draft to get started.'),
    ).toBeTruthy();
    expect(screen.getAllByText('New template').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'New template' }).length).toBeGreaterThan(0);
    const layout = container.querySelector('[style*="repeat(auto-fit"]') as HTMLElement;
    expect(layout.style.gridTemplateColumns).toContain('minmax(min(100%, 21rem), 1fr)');
  });

  it('loads aggregate preview stats and the ordered item editor', async () => {
    renderPanel();

    expect(await screen.findByText(/Difficulty preview: 1 easy · 1 medium · 0 hard/)).toBeTruthy();
    const rows = await screen.findAllByRole('listitem');
    expect(rows.some((row) => row.textContent?.includes('Breadth First Search'))).toBe(true);
    expect(screen.getByText('30m')).toBeTruthy();
  });

  it('shows the summary as metric cards with a resolved ring', async () => {
    renderPanel();

    const value = await screen.findByText('30m');
    expect(value.closest('.admin-stat-card')).toBeTruthy();
    expect(screen.getByText('Preview time').closest('.admin-stat-card')).toBe(
      value.closest('.admin-stat-card'),
    );
    expect(screen.getByRole('img', { name: /Items resolved: \d+%/ })).toBeTruthy();
  });

  it('says why Publish is unavailable while the draft has unsaved changes', async () => {
    renderPanel();

    await screen.findByText(/Difficulty preview/);
    fireEvent.change(screen.getByLabelText(/^Title/), { target: { value: 'Renamed plan' } });
    const publish = screen.getByRole('button', { name: 'Publish' }) as HTMLButtonElement;
    expect(publish.disabled).toBe(true);
    expect(publish.getAttribute('title')).toBe('Save your changes before publishing.');
  });

  it('reorders items and saves the complete aggregate with its revision', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: 'Move dfs up' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(updateAdminPlanTemplate).toHaveBeenCalledWith(
        'graph-interview',
        expect.objectContaining({ expectedVersion: 4, itemIds: ['dfs', 'bfs'] }),
      ),
    );
  });

  it.each([
    ['Target minutes', '12.5', 'Target minutes must be a whole number'],
    ['Sort order', '1.5', 'Sort order must be a whole number'],
  ])('rejects fractional %s before sending a write', async (field, value, message) => {
    renderPanel();
    fireEvent.change(await screen.findByRole('spinbutton', { name: field }), {
      target: { value },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(screen.getByRole('alert').textContent).toContain(message);
    expect(updateAdminPlanTemplate).not.toHaveBeenCalled();
  });

  it('blocks publishing unresolved ids and names the diagnostic', async () => {
    const unresolved = {
      ...template,
      stats: { ...template.stats, resolvedCount: 1, unresolvedCount: 1 },
      items: [template.items[0]!, { itemId: 'missing-id', position: 1, resolved: false }],
      unresolvedItemIds: ['missing-id'],
    };
    vi.mocked(fetchAdminPlanTemplate).mockResolvedValue(unresolved);
    renderPanel();

    expect((await screen.findAllByText('Unresolved')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('missing-id').length).toBeGreaterThan(0);
    expect((screen.getByRole('button', { name: 'Publish' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it('publishes only after an explicit confirmation', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: 'Publish' }));
    expect(publishAdminPlanTemplate).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Publish template' }));
    await waitFor(() =>
      expect(publishAdminPlanTemplate).toHaveBeenCalledWith('graph-interview', 4),
    );
  });

  it('keeps delete disabled when learner plans reference the template', async () => {
    vi.mocked(fetchAdminPlanTemplate).mockResolvedValue({ ...template, referencedPlanCount: 3 });
    renderPanel();

    const remove = (await screen.findByRole('button', { name: 'Delete' })) as HTMLButtonElement;
    expect(remove.disabled).toBe(true);
  });

  it('creates a draft through validated fields instead of raw database rows', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: 'New template' }));
    fireEvent.change(screen.getByRole('textbox', { name: /Template id/i }), {
      target: { value: 'tree mastery' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: /^Title/i }), {
      target: { value: 'Tree Mastery' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create draft' }));

    await waitFor(() =>
      expect(createAdminPlanTemplate).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'tree-mastery', title: 'Tree Mastery' }),
      ),
    );
  });
  it.each(['', '   '])('still asks for typing when the title is blank (%j)', async (title) => {
    const nameless = { ...template, title, status: 'archived' as const };
    vi.mocked(fetchAdminPlanTemplates).mockResolvedValue([nameless]);
    vi.mocked(fetchAdminPlanTemplate).mockResolvedValue(nameless);
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = within(screen.getByRole('dialog'));
    const box = dialog.getByRole<HTMLInputElement>('textbox', { name: 'Type confirm to confirm' });
    const remove = dialog
      .getAllByRole<HTMLButtonElement>('button')
      .find((item) => item.textContent?.startsWith('Delete'))!;
    for (const blank of ['', '  ']) {
      fireEvent.change(box, { target: { value: blank } });
      expect(remove.disabled).toBe(true);
      fireEvent.submit(box.form!);
    }
    expect(deleteAdminPlanTemplate).not.toHaveBeenCalled();
    fireEvent.change(box, { target: { value: 'confirm' } });
    fireEvent.click(remove);
    await waitFor(() => expect(deleteAdminPlanTemplate).toHaveBeenCalledTimes(1));
  });

  it('lets a hyphenated template id be typed one key at a time', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: 'New template' }));
    const id = screen.getByRole('textbox', { name: /Template id/i }) as HTMLInputElement;
    for (const value of ['tree', 'tree-', 'tree-m']) {
      fireEvent.change(id, { target: { value } });
    }
    expect(id.value).toBe('tree-m');
  });

  it('keeps the editor locked when the first load fails', async () => {
    vi.mocked(fetchAdminPlanTemplates).mockRejectedValueOnce(new Error('Plan templates offline'));
    renderPanel();

    expect((await screen.findByRole('alert')).textContent).toContain('Plan templates offline');
    // With no template and no new draft, the update branch of Save dereferenced
    // a null selection the moment a typed title made the form dirty.
    const title = screen.getByRole('textbox', { name: /^Title/i }) as HTMLInputElement;
    expect(title.disabled).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(updateAdminPlanTemplate).not.toHaveBeenCalled();
  });

  it('re-reads template versions after a failed reorder so the next move can land', async () => {
    const second = { ...template, id: 'tree-interview', title: 'Tree Interview', version: 2 };
    const fresh = { ...second, version: 3 };
    vi.mocked(fetchAdminPlanTemplates)
      .mockResolvedValueOnce([template, second])
      .mockResolvedValue([template, fresh]);
    vi.mocked(reorderAdminPlanTemplates).mockResolvedValueOnce({
      ok: false,
      status: 409,
      error: 'Template order changed elsewhere',
    });
    renderPanel();

    fireEvent.click(await screen.findByRole('button', { name: 'Move Tree Interview up' }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Template order changed elsewhere',
    );
    expect(fetchAdminPlanTemplates).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole('button', { name: 'Move Tree Interview up' }));
    await waitFor(() => expect(reorderAdminPlanTemplates).toHaveBeenCalledTimes(2));
    expect(vi.mocked(reorderAdminPlanTemplates).mock.calls[1]![0]).toEqual([fresh, template]);
  });

  it('opens on a template the default status filter actually lists', async () => {
    const archived = {
      ...template,
      id: 'old-plan',
      title: 'Old Plan',
      status: 'archived' as const,
    };
    vi.mocked(fetchAdminPlanTemplates).mockResolvedValue([archived, template]);
    vi.mocked(fetchAdminPlanTemplate).mockImplementation(async (id) =>
      id === archived.id ? archived : template,
    );
    renderPanel();

    await screen.findByText(/Difficulty preview/);
    expect(fetchAdminPlanTemplate).toHaveBeenCalledWith('graph-interview');
    expect(screen.queryByRole('button', { name: /Old Plan/ })).toBeNull();
  });

  it('defaults Add catalog item to the first remaining catalog option for one-click add', async () => {
    vi.mocked(fetchAdminPlanTemplate).mockResolvedValueOnce({
      ...template,
      items: [template.items[0]!],
    });
    renderPanel();
    await screen.findByText(/Difficulty preview/);

    const addSelect = screen.getByRole('combobox', {
      name: 'Add catalog item',
    }) as HTMLSelectElement;
    expect(addSelect.value).toBe('dfs');
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByRole('button', { name: 'Remove dfs' })).toBeTruthy();
  });
});
