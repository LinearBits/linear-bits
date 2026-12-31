// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineEntitySurface } from '../module';
import { createTestPlatformHost } from '../testing';
import { PlatformHostProvider } from '../host';
import { EntityTablePage } from './EntityTablePage';

afterEach(cleanup);

const notesSurface = defineEntitySurface({
  id: 'notes',
  entity: 'Note',
  title: 'Study Notes',
  description: 'Personal structured notes with status and priority.',
  noun: 'Note',
  resource: 'study_notes',
  titleField: 'title',
  statusField: 'status',
  statusTabs: ['open', 'done'],
  initialStatus: 'open',
  fields: [
    { key: 'title', label: 'Title', type: 'text', required: true },
    {
      key: 'status',
      label: 'Status',
      type: 'enum',
      required: true,
      options: [
        { value: 'open', label: 'Open', tone: 'accent' },
        { value: 'done', label: 'Done', tone: 'good' },
      ],
    },
    { key: 'priority', label: 'Priority', type: 'integer', defaultValue: 1 },
  ],
});

describe('EntityTablePage', () => {
  it('reviews the current page beside a non-modal detail panel and restores the filtered list', async () => {
    const harness = createTestPlatformHost({
      moduleId: 'study-notes',
      entities: {
        Note: [
          { id: 'n1', title: 'Search', status: 'open', priority: 2 },
          { id: 'n2', title: 'Trees', status: 'done', priority: 9 },
        ],
      },
    });
    render(
      <PlatformHostProvider value={harness.host}>
        <EntityTablePage surface={notesSurface} />
      </PlatformHostProvider>,
    );
    await screen.findByText('Trees');
    const review = screen.getByRole('button', { name: 'Review' });
    fireEvent.click(review);
    const queue = screen.getByRole('list', { name: 'Review Study Notes' });
    expect(screen.queryByRole('complementary')).toBeNull();
    const top = within(queue).getByRole('button', { name: /Search/ });
    const second = within(queue).getByRole('button', { name: /Trees/ });
    fireEvent.keyDown(top, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(second);
    fireEvent.click(second);
    const panel = screen.getByRole('complementary', { name: 'Note details' });
    expect(within(panel).getByText('9')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    const back = within(panel).getByRole('button', { name: 'Back to records' });
    expect(document.activeElement).toBe(back);
    fireEvent.click(back);
    await waitFor(() => expect(document.activeElement).toBe(second));
    fireEvent.click(second);
    fireEvent.click(screen.getByRole('tab', { name: 'Open' }));
    await waitFor(() => expect(screen.queryByText('Trees')).toBeNull());
    expect(await screen.findByRole('list', { name: 'Review Study Notes' })).toBeTruthy();
    expect(screen.queryByRole('complementary')).toBeNull();
    fireEvent.click(review);
    expect(screen.getByRole('table')).toBeTruthy();
    expect(screen.queryByText('Trees')).toBeNull();
  });

  it('renders rows, filters by status and search, and supports create/edit/delete via EntityApi', async () => {
    const harness = createTestPlatformHost({
      moduleId: 'study-notes',
      entities: {
        Note: [
          { id: 'n1', title: 'Binary Search Invariant', status: 'open', priority: 2 },
          { id: 'n2', title: 'Union Find Rank', status: 'done', priority: 1 },
        ],
      },
    });

    render(
      <PlatformHostProvider value={harness.host}>
        <EntityTablePage surface={notesSurface} />
      </PlatformHostProvider>,
    );

    expect(await screen.findByText('Binary Search Invariant')).toBeTruthy();
    expect(screen.getByText('Union Find Rank')).toBeTruthy();

    // Filter by status tab
    fireEvent.click(screen.getByRole('tab', { name: 'Done' }));
    await waitFor(() => {
      expect(screen.queryByText('Binary Search Invariant')).toBeNull();
      expect(screen.getByText('Union Find Rank')).toBeTruthy();
    });

    // A list narrowed to nothing offers a way back, not a first record.
    fireEvent.change(screen.getByLabelText(/^Search /), { target: { value: 'zzz' } });
    expect(await screen.findByText(/match "zzz"/)).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /New Note/i })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByText('Binary Search Invariant')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText(/^Search /));
    expect(screen.getByRole('tab', { name: 'All' }).getAttribute('aria-selected')).toBe('true');

    // New sits at the end of the filter row, not in the page header.
    const add = screen.getByRole('button', { name: /New Note/i });
    expect(add.closest('header')).toBeNull();
    expect(add.parentElement?.contains(screen.getByLabelText(/^Search /))).toBe(true);

    // Create a new record
    fireEvent.click(screen.getByRole('button', { name: /New Note/i }));
    fireEvent.change(screen.getByLabelText(/Title/i), {
      target: { value: 'Sliding Window Windowed Sum' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create Note' }));

    await waitFor(() => {
      expect(harness.records('Note')).toHaveLength(3);
    });
    expect(
      await screen.findByRole('heading', { name: 'Sliding Window Windowed Sum' }),
    ).toBeTruthy();

    // Delete the newly opened detail record
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    const confirmButtons = screen.getAllByRole('button', { name: 'Delete' });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]!);

    await waitFor(() => {
      expect(harness.records('Note')).toHaveLength(2);
    });
  });

  it('runs confirmed custom actions and validates required form fields', async () => {
    const actionRun = vi.fn().mockResolvedValue({});
    const surfaceWithAction = defineEntitySurface({
      ...notesSurface,
      actions: [
        {
          id: 'archive',
          label: 'Archive Note',
          from: ['open'],
          confirm: 'Archive this note now?',
          done: 'Archived.',
          run: actionRun,
        },
      ],
    });
    const harness = createTestPlatformHost({
      moduleId: 'study-notes',
      entities: {
        Note: [{ id: 'n1', title: 'Graph BFS', status: 'open', priority: 3 }],
      },
    });

    render(
      <PlatformHostProvider value={harness.host}>
        <EntityTablePage surface={surfaceWithAction} />
      </PlatformHostProvider>,
    );

    const rowTitle = await screen.findByText('Graph BFS');
    fireEvent.click(rowTitle);
    fireEvent.click(await screen.findByRole('button', { name: 'Archive Note' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Archive Note' }).pop()!);

    await waitFor(() => {
      expect(actionRun).toHaveBeenCalledTimes(1);
    });
    expect(harness.notices.some((n) => n.message === 'Archived.')).toBe(true);
  });

  it('offers an action only on the records its `when` holds for', async () => {
    const surfaceWithAction = defineEntitySurface({
      ...notesSurface,
      fields: [...notesSurface.fields, { key: 'owner_id', label: 'Owner', type: 'text' }],
      actions: [
        {
          id: 'approve',
          label: 'Approve Note',
          done: 'Approved.',
          from: ['open'],
          run: vi.fn(),
          when: (record, ctx) => record['owner_id'] !== ctx.userId,
        },
      ],
    });
    const harness = createTestPlatformHost({
      moduleId: 'study-notes',
      entities: {
        Note: [
          { id: 'n1', title: 'Mine', status: 'open', owner_id: 'u-me' },
          { id: 'n2', title: 'Theirs', status: 'open', owner_id: 'u-2' },
        ],
      },
    });

    render(
      <PlatformHostProvider value={harness.host}>
        <EntityTablePage surface={surfaceWithAction} actionContext={{ userId: 'u-me' }} />
      </PlatformHostProvider>,
    );

    fireEvent.click(await screen.findByText('Mine'));
    expect(await screen.findByRole('heading', { name: 'Mine' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Approve Note' })).toBeNull();
    fireEvent.click(screen.getByText('Theirs'));
    expect(await screen.findByRole('button', { name: 'Approve Note' })).toBeTruthy();
  });

  it('refreshes timed action availability while the detail sheet stays open', async () => {
    const start = Date.parse('2026-01-01T12:00:00Z');
    const availableAt = start + 60_000;
    const surfaceWithAction = defineEntitySurface({
      ...notesSurface,
      actions: [
        {
          id: 'approve',
          label: 'Approve Note',
          done: 'Approved.',
          run: vi.fn(),
          when: (_record, { now }) => now.getTime() >= availableAt,
        },
      ],
    });
    const harness = createTestPlatformHost({
      moduleId: 'study-notes',
      entities: { Note: [{ id: 'n1', title: 'Timed Note', status: 'open' }] },
    });

    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(start);
    try {
      render(
        <PlatformHostProvider value={harness.host}>
          <EntityTablePage surface={surfaceWithAction} />
        </PlatformHostProvider>,
      );

      fireEvent.click(await screen.findByText('Timed Note'));
      expect(screen.getByRole('heading', { name: 'Timed Note' })).toBeTruthy();
      act(() => {
        vi.advanceTimersByTime(59_999);
      });
      expect(screen.queryByRole('button', { name: 'Approve Note' })).toBeNull();

      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(screen.getByRole('button', { name: 'Approve Note' })).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('starts with surface description collapsed and reveals it with aria-controls alongside the status mix SVG', async () => {
    const harness = createTestPlatformHost({
      moduleId: 'study-notes',
      entities: {
        Note: [
          { id: 'n1', title: 'Alpha', status: 'open' },
          { id: 'n2', title: 'Beta', status: 'done' },
        ],
      },
    });

    render(
      <PlatformHostProvider value={harness.host}>
        <EntityTablePage surface={notesSurface} />
      </PlatformHostProvider>,
    );

    await screen.findByText('Alpha');
    expect(screen.queryByText(notesSurface.description!)).toBeNull();
    expect(screen.getByTitle('Study Notes status mix')).toBeTruthy();

    const toggle = screen.getByRole('button', { name: 'Show surface description' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);

    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const infoEl = document.getElementById(toggle.getAttribute('aria-controls')!);
    expect(infoEl?.textContent).toBe(notesSurface.description);
  });

  it('edits and renders json rows fields with validation, conditional sub-fields, and refFilter', async () => {
    const chainSurface = defineEntitySurface({
      id: 'approval-chains',
      entity: 'ApprovalChain',
      title: 'Approval Chains',
      noun: 'Chain',
      resource: 'approval_chains',
      titleField: 'name',
      fields: [
        { key: 'name', label: 'Name', type: 'text', required: true },
        {
          key: 'owner_role_id',
          label: 'Owner role',
          type: 'ref',
          refEntity: 'Role',
          refFilter: { is_system_role: false },
        },
        {
          key: 'stages',
          label: 'Stages',
          type: 'json',
          required: true,
          rows: {
            noun: 'stage',
            min: 1,
            empty: 'No stages yet.',
            toRow: (item) => {
              const s = (item ?? {}) as Record<string, unknown>;
              return {
                label: s['label'] ?? '',
                kind: s['kind'] ?? '',
                role_id: s['role_id'] ?? '',
                limit: s['limit'] ?? '',
              };
            },
            toItem: (row) => ({
              label: row['label'],
              kind: row['kind'],
              ...(row['kind'] === 'custom' ? { role_id: row['role_id'] } : {}),
              limit: row['limit'],
            }),
            check: (row) => (Number(row['limit']) > 100 ? 'Limit must be at most 100.' : null),
            fields: [
              { key: 'label', label: 'Stage name', type: 'text', required: true },
              {
                key: 'kind',
                label: 'Approver',
                type: 'enum',
                required: true,
                options: [
                  { value: 'manager', label: 'Manager' },
                  { value: 'custom', label: 'Custom role' },
                ],
              },
              {
                key: 'role_id',
                label: 'Custom role',
                type: 'ref',
                refEntity: 'Role',
                refFilter: { is_system_role: false },
                required: true,
                when: (row) => row['kind'] === 'custom',
              },
              { key: 'limit', label: 'Limit', type: 'integer', defaultValue: 1 },
            ],
          },
        },
      ],
    });

    const harness = createTestPlatformHost({
      moduleId: 'workflows',
      entities: {
        Role: [
          { id: 'role-sys', name: 'System Admin', is_system_role: true },
          { id: 'role-fin', name: 'Finance Lead', is_system_role: false },
          { id: 'role-ops', name: 'Ops Approver', is_system_role: false },
        ],
        ApprovalChain: [
          {
            id: 'c1',
            name: 'High spend',
            owner_role_id: 'role-fin',
            stages: [{ label: 'First sign-off', kind: 'custom', role_id: 'role-ops', limit: 2 }],
          },
        ],
      },
    });

    render(
      <PlatformHostProvider value={harness.host}>
        <EntityTablePage surface={chainSurface} />
      </PlatformHostProvider>,
    );

    // Table resolves ref labels and formats rows concisely instead of raw JSON.
    expect(await screen.findByText('High spend')).toBeTruthy();
    expect(await screen.findByText('Finance Lead')).toBeTruthy();
    expect(screen.getByText(/First sign-off · Custom role · Ops Approver · 2/)).toBeTruthy();

    // Detail sheet renders a compact table for the rows field.
    fireEvent.click(screen.getByText('High spend'));
    const detailTable = await screen.findByRole('table', { name: '' }).catch(() => null);
    const tables = screen.getAllByRole('table');
    const rowsTable = tables[tables.length - 1]!;
    expect(detailTable ?? rowsTable).toBeTruthy();
    expect(within(rowsTable).getByText('First sign-off')).toBeTruthy();
    expect(within(rowsTable).getByText('Ops Approver')).toBeTruthy();
    expect(rowsTable.textContent).not.toContain('{');

    // Create a new chain using the structured rows editor and refFilter picker.
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(screen.getByRole('button', { name: /New Chain/i }));
    fireEvent.change(screen.getByLabelText(/Name/i), { target: { value: 'Travel policy' } });

    // Top-level ref picker only offers non-system roles.
    const ownerPicker = screen.getByRole('combobox', { name: 'Owner role' });
    fireEvent.focus(ownerPicker);
    expect(await screen.findByRole('option', { name: 'Finance Lead' })).toBeTruthy();
    expect(screen.queryByRole('option', { name: 'System Admin' })).toBeNull();
    fireEvent.click(screen.getByRole('option', { name: 'Finance Lead' }));

    // Submitting with 0 stages fails the rows min check.
    fireEvent.click(screen.getByRole('button', { name: 'Create Chain' }));
    expect(screen.getByRole('alert').textContent).toContain('Add at least one stage.');

    // Add a stage row, pick custom role (honoring refFilter), trigger row check, then fix and save.
    fireEvent.click(screen.getByRole('button', { name: 'Add stage' }));
    const stageGroup = screen.getByRole('group', { name: 'Stage 1' });
    fireEvent.change(within(stageGroup).getByLabelText(/Stage name/i), {
      target: { value: 'Controller' },
    });
    fireEvent.change(within(stageGroup).getByLabelText(/Approver/i), {
      target: { value: 'custom' },
    });
    const rolePicker = within(stageGroup).getByRole('combobox', { name: /Custom role/i });
    fireEvent.focus(rolePicker);
    expect(await screen.findByRole('option', { name: 'Ops Approver' })).toBeTruthy();
    expect(screen.queryByRole('option', { name: 'System Admin' })).toBeNull();
    fireEvent.click(screen.getByRole('option', { name: 'Ops Approver' }));

    fireEvent.change(within(stageGroup).getByLabelText(/Limit/i), { target: { value: '150' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Chain' }));
    expect(screen.getByRole('alert').textContent).toContain('Stage 1: limit must be at most 100.');

    fireEvent.change(within(stageGroup).getByLabelText(/Limit/i), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Chain' }));

    await waitFor(() => {
      expect(harness.records('ApprovalChain')).toHaveLength(2);
    });
    const created = harness.records('ApprovalChain')[1]!;
    expect(created['owner_role_id']).toBe('role-fin');
    expect(created['stages']).toEqual([
      { label: 'Controller', kind: 'custom', role_id: 'role-ops', limit: 2 },
    ]);
  });

  it('filters records with a reference filter picker that honors refFilter', async () => {
    const taskSurface = defineEntitySurface({
      id: 'tasks',
      entity: 'Task',
      title: 'Tasks',
      noun: 'Task',
      resource: 'tasks',
      titleField: 'title',
      fields: [
        { key: 'title', label: 'Title', type: 'text', required: true },
        {
          key: 'role_id',
          label: 'Custom role',
          type: 'ref',
          refEntity: 'Role',
          refFilter: { is_system_role: false },
        },
      ],
    });
    const harness = createTestPlatformHost({
      moduleId: 'tasks',
      entities: {
        Role: [
          { id: 'r-sys', name: 'Built-in Admin', is_system_role: true },
          { id: 'r-1', name: 'Finance Lead', is_system_role: false },
          { id: 'r-2', name: 'Ops Lead', is_system_role: false },
        ],
        Task: [
          { id: 't1', title: 'Close books', role_id: 'r-1' },
          { id: 't2', title: 'Count stock', role_id: 'r-2' },
        ],
      },
    });

    render(
      <PlatformHostProvider value={harness.host}>
        <EntityTablePage surface={taskSurface} />
      </PlatformHostProvider>,
    );

    expect(await screen.findByText('Close books')).toBeTruthy();
    expect(screen.getByText('Count stock')).toBeTruthy();

    // Open the toolbar Filter dialog and pick a role narrowed by refFilter.
    fireEvent.click(screen.getByRole('button', { name: 'Filter' }));
    const dialog = screen.getByRole('dialog', { name: 'Filter Tasks' });
    const combobox = within(dialog).getByRole('combobox', { name: 'Custom role' });
    fireEvent.focus(combobox);
    expect(await screen.findByRole('option', { name: 'Finance Lead' })).toBeTruthy();
    expect(screen.queryByRole('option', { name: 'Built-in Admin' })).toBeNull();

    fireEvent.click(screen.getByRole('option', { name: 'Finance Lead' }));

    await waitFor(() => {
      expect(screen.getByText('Close books')).toBeTruthy();
      expect(screen.queryByText('Count stock')).toBeNull();
    });

    // Active filter chip displays the resolved label and clears the filter when removed.
    const chipRemove = screen.getByRole('button', { name: 'Remove custom role filter' });
    expect(screen.getByRole('list', { name: 'Active filters' }).textContent).toContain(
      'Finance Lead',
    );
    fireEvent.click(chipRemove);

    await waitFor(() => {
      expect(screen.getByText('Close books')).toBeTruthy();
      expect(screen.getByText('Count stock')).toBeTruthy();
    });
  });

  it('picks the match for what was typed when Enter beats the search, and keeps focus on the filters', async () => {
    const taskSurface = defineEntitySurface({
      id: 'tasks',
      entity: 'Task',
      title: 'Tasks',
      noun: 'Task',
      resource: 'tasks',
      titleField: 'title',
      fields: [
        { key: 'title', label: 'Title', type: 'text', required: true },
        { key: 'role_id', label: 'Custom role', type: 'ref', refEntity: 'Role' },
      ],
    });
    const harness = createTestPlatformHost({
      moduleId: 'tasks',
      entities: {
        Role: [
          { id: 'r-1', name: 'Finance Lead' },
          { id: 'r-2', name: 'Ops Lead' },
        ],
        Task: [
          { id: 't1', title: 'Close books', role_id: 'r-1' },
          { id: 't2', title: 'Count stock', role_id: 'r-2' },
        ],
      },
    });
    render(
      <PlatformHostProvider value={harness.host}>
        <EntityTablePage surface={taskSurface} />
      </PlatformHostProvider>,
    );
    expect(await screen.findByText('Close books')).toBeTruthy();

    const filterButton = screen.getByRole('button', { name: 'Filter' });
    fireEvent.click(filterButton);
    const combobox = within(screen.getByRole('dialog', { name: 'Filter Tasks' })).getByRole(
      'combobox',
      { name: 'Custom role' },
    );
    fireEvent.focus(combobox);
    expect(await screen.findByRole('option', { name: 'Finance Lead' })).toBeTruthy();

    // Enter right after typing, while "Finance Lead" still shows from the first search.
    fireEvent.change(combobox, { target: { value: 'Ops' } });
    fireEvent.keyDown(combobox, { key: 'Enter' });
    await waitFor(() => expect(screen.queryByText('Close books')).toBeNull());
    expect(screen.getByText('Count stock')).toBeTruthy();
    expect(document.activeElement).toBe(filterButton);

    fireEvent.click(screen.getByRole('button', { name: 'Remove custom role filter' }));
    await waitFor(() => expect(screen.getByText('Close books')).toBeTruthy());
    expect(document.activeElement).toBe(filterButton);
  });

  it('announces required inputs as required', async () => {
    const harness = createTestPlatformHost({ moduleId: 'notes', entities: { Note: [] } });
    render(
      <PlatformHostProvider value={harness.host}>
        <EntityTablePage surface={notesSurface} />
      </PlatformHostProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: /New note/i }));
    const form = await screen.findByRole('dialog');
    expect(within(form).getByRole('textbox', { name: /Title/ }).getAttribute('aria-required')).toBe(
      'true',
    );
    expect(
      within(form)
        .getByRole('radiogroup', { name: /Status/ })
        .getAttribute('aria-required'),
    ).toBe('true');
    expect(
      within(form)
        .getByRole('spinbutton', { name: /Priority/ })
        .getAttribute('aria-required'),
    ).toBeNull();
  });

  it('goes back a page when the last record on the last page is gone', async () => {
    const list = vi.fn(async ({ page = 1 }: { page?: number }) => {
      const all = [{ id: 'n1', title: 'First note', status: 'open' }];
      const items = page === 1 ? all : [];
      return {
        items,
        total: page === 1 && list.mock.calls.length === 1 ? 2 : 1,
        page,
        size: 1,
        hasMore: false,
      };
    });
    const api = { entity: 'Note', list } as never;
    render(<EntityTablePage surface={notesSurface} api={api} pageSize={1} />);
    await screen.findByText('First note');
    fireEvent.click(screen.getByRole('button', { name: /next/i }));
    await waitFor(() => expect(list).toHaveBeenCalledTimes(3));
    expect(await screen.findByText('First note')).toBeTruthy();
  });
});
