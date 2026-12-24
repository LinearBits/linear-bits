/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '@admin/shell/ToastProvider';
import {
  createTechSkill,
  deleteTechSkill,
  fetchTechSkillsCatalog,
  updateTechSkill,
  upsertTechSkillCategory,
  type AdminTechSkill,
} from './techSkillsApi';
import { TechSkillsPanel } from './TechSkillsPanel';

vi.mock('./techSkillsApi', () => ({
  createTechSkill: vi.fn(),
  deleteTechSkill: vi.fn(),
  deleteTechSkillCategory: vi.fn(),
  fetchTechSkillsCatalog: vi.fn(),
  updateTechSkill: vi.fn(),
  upsertTechSkillCategory: vi.fn(),
}));

const permission = vi.hoisted(() => ({ canCreate: true, canEdit: true, canDelete: true }));

vi.mock('@admin/shell/useAdminPermission', () => ({
  useAdminPermission: (_resource: string, action?: string) =>
    action === 'create'
      ? permission.canCreate
      : action === 'edit'
        ? permission.canEdit
        : permission.canDelete,
}));

const skill: AdminTechSkill = {
  id: 'go',
  name: 'Go',
  lexiconName: 'Golang',
  kind: 'language',
  categoryIds: ['backend'],
  aliases: ['golang'],
  summary: 'A compiled language.',
  description: 'Static types, green threads.',
  whenToUse: ['Network services'],
  whenNot: ['Numeric kernels'],
  pitfalls: [{ title: 'Nil maps', detail: 'Writes panic.' }],
  interviewAngles: [{ prompt: 'Goroutines?', notes: 'Scheduler.' }],
  cheatSheet: [{ term: 'defer', meaning: 'Runs on return.' }],
  docsUrl: 'https://go.dev',
  usageExamples: [{ title: 'Server', lang: 'go', code: 'func main() {}', note: 'Entry.' }],
  reviewPoints: [{ point: 'Interfaces', detail: 'Implicit.' }],
  related: [{ toId: 'kubernetes', kind: 'used-with' }],
  icon: 'Boxes',
  sortOrder: 3,
  metadata: { source: 'authored' },
};

const BASENAME = '/console-under-test';

function renderPanel() {
  return render(
    <MemoryRouter basename={BASENAME} initialEntries={[`${BASENAME}/content`]}>
      <ToastProvider>
        <TechSkillsPanel />
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('TechSkillsPanel', () => {
  beforeEach(() => {
    permission.canCreate = true;
    permission.canEdit = true;
    permission.canDelete = true;
    vi.mocked(fetchTechSkillsCatalog).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        categories: [{ id: 'backend', title: 'Backend', summary: '', icon: '', sortOrder: 2 }],
        skills: [skill],
      },
    });
    vi.mocked(createTechSkill).mockResolvedValue({ ok: true, status: 200, data: skill });
    vi.mocked(updateTechSkill).mockResolvedValue({ ok: true, status: 200, data: skill });
    vi.mocked(deleteTechSkill).mockResolvedValue({ ok: true, status: 200, data: { ok: true } });
    vi.mocked(upsertTechSkillCategory).mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 'backend', title: 'Backend' },
    });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('lists the categories and skills the catalog returns', async () => {
    renderPanel();

    expect(await screen.findByRole('button', { name: /Go/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Backend/ })).toBeTruthy();
    expect(screen.getByText('Skills (1)')).toBeTruthy();
  });

  it('keeps skills and categories readable without write controls for view access', async () => {
    permission.canCreate = false;
    permission.canEdit = false;
    permission.canDelete = false;
    renderPanel();

    fireEvent.click(await screen.findByRole('button', { name: /Go/ }));
    expect(screen.getByDisplayValue('A compiled language.')).toBeTruthy();
    expect(
      (screen.getByLabelText('Name').closest('fieldset') as HTMLFieldSetElement).disabled,
    ).toBe(true);
    expect(screen.queryByRole('button', { name: 'Skill' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save skill' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete skill' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add usage example' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Backend/ }));
    expect(screen.getByDisplayValue('Backend')).toBeTruthy();
    expect(
      (screen.getByLabelText('Category title').closest('fieldset') as HTMLFieldSetElement).disabled,
    ).toBe(true);
    expect(screen.queryByRole('button', { name: 'Category' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save category' })).toBeNull();
    expect(updateTechSkill).not.toHaveBeenCalled();
    expect(upsertTechSkillCategory).not.toHaveBeenCalled();
  });

  it('reports an admin catalog failure', async () => {
    vi.mocked(fetchTechSkillsCatalog).mockResolvedValue({
      ok: false,
      status: 503,
      error: 'catalog unavailable',
    });
    renderPanel();

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText('catalog unavailable')).toBeTruthy();
  });

  it('reports a load failure that is not the flag', async () => {
    vi.mocked(fetchTechSkillsCatalog).mockResolvedValue({
      ok: false,
      status: 500,
      error: 'tech skills unavailable',
    });
    renderPanel();

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText('tech skills unavailable')).toBeTruthy();
  });

  it('sends the whole entry on save, not only the edited field', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Go/ }));
    fireEvent.change(screen.getByLabelText('Summary'), { target: { value: 'Compiled.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save skill' }));

    // Every write is a full replacement, so a body missing whenToUse, the
    // nested rows, or metadata blanks them in the database.
    await waitFor(() =>
      expect(updateTechSkill).toHaveBeenCalledWith('go', {
        id: 'go',
        name: 'Go',
        lexiconName: 'Golang',
        kind: 'language',
        categoryIds: ['backend'],
        aliases: ['golang'],
        summary: 'Compiled.',
        description: 'Static types, green threads.',
        whenToUse: ['Network services'],
        whenNot: ['Numeric kernels'],
        pitfalls: [{ title: 'Nil maps', detail: 'Writes panic.' }],
        interviewAngles: [{ prompt: 'Goroutines?', notes: 'Scheduler.' }],
        cheatSheet: [{ term: 'defer', meaning: 'Runs on return.' }],
        docsUrl: 'https://go.dev',
        usageExamples: [{ title: 'Server', lang: 'go', code: 'func main() {}', note: 'Entry.' }],
        reviewPoints: [{ point: 'Interfaces', detail: 'Implicit.' }],
        related: [{ toId: 'kubernetes', kind: 'used-with' }],
        icon: 'Boxes',
        sortOrder: 3,
        metadata: { source: 'authored' },
      }),
    );
  });

  it('keeps the stored order when the operator blanks the order field', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Go/ }));
    fireEvent.change(screen.getByLabelText('Order'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save skill' }));

    // `sort_order = $18` on the update and `excluded.sort_order` on the upsert:
    // the server has no coalesce here, and reads an absent order as 0. Sending
    // null would move Go to the front of its group with nothing on screen
    // saying so.
    await waitFor(() =>
      expect(updateTechSkill).toHaveBeenCalledWith('go', expect.objectContaining({ sortOrder: 3 })),
    );
  });

  it('keeps the stored order when a category order is blanked', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Backend/ }));
    fireEvent.change(screen.getByLabelText('Category order'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save category' }));

    await waitFor(() =>
      expect(upsertTechSkillCategory).toHaveBeenCalledWith(
        expect.objectContaining({ sortOrder: 2 }),
        'backend',
      ),
    );
  });

  it('creates a skill under the slugified id', async () => {
    renderPanel();
    await screen.findByRole('button', { name: /Go/ });
    fireEvent.click(screen.getByRole('button', { name: 'Skill' }));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Rust Lang' } });
    fireEvent.change(screen.getByLabelText('Summary'), { target: { value: 'Borrow checker.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create skill' }));

    await waitFor(() =>
      expect(createTechSkill).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'rust-lang', name: 'Rust Lang', summary: 'Borrow checker.' }),
      ),
    );
  });

  it('refuses a self-relation before any network call', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Go/ }));
    fireEvent.change(screen.getByLabelText('Relation 1 Skill id'), { target: { value: 'go' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save skill' }));

    // The server answers this with a bare 400 that names no field.
    expect(updateTechSkill).not.toHaveBeenCalled();
    expect(
      screen
        .getAllByRole('alert')
        .some((node) => node.textContent?.includes('A skill cannot relate to itself.')),
    ).toBe(true);
  });

  it('clears metadata when the box is emptied instead of omitting the key', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Go/ }));
    fireEvent.change(screen.getByLabelText('Metadata (JSON)'), { target: { value: '  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save skill' }));

    await waitFor(() => expect(updateTechSkill).toHaveBeenCalled());
    expect(vi.mocked(updateTechSkill).mock.calls[0]!.at(-1)).toMatchObject({ metadata: {} });
  });

  it('refuses metadata that is not JSON', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Go/ }));
    fireEvent.change(screen.getByLabelText('Metadata (JSON)'), { target: { value: '{oops' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save skill' }));

    expect(updateTechSkill).not.toHaveBeenCalled();
    expect(
      screen
        .getAllByRole('alert')
        .some((node) => node.textContent?.includes('Metadata must be valid JSON.')),
    ).toBe(true);
  });

  it('puts a category edit through the path id', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Backend/ }));
    fireEvent.change(screen.getByLabelText('Category title'), { target: { value: 'Back end' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save category' }));

    await waitFor(() =>
      expect(upsertTechSkillCategory).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'backend', title: 'Back end' }),
        'backend',
      ),
    );
  });

  it('confirms that a skill delete removes it from the live catalog', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Go/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete skill' }));
    expect(deleteTechSkill).not.toHaveBeenCalled();

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/removed from the live catalog/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete skill' }));
    expect(deleteTechSkill).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'go' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete skill' }));

    await waitFor(() => expect(deleteTechSkill).toHaveBeenCalledWith('go'));
  });

  it('hides both deletes from a role without content delete', async () => {
    permission.canDelete = false;
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Go/ }));
    expect(screen.queryByRole('button', { name: 'Delete skill' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Backend/ }));
    expect(screen.queryByRole('button', { name: 'Delete category' })).toBeNull();
  });

  it('keeps Save shut on a skill nobody has edited', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Go/ }));

    const save = screen.getByRole('button', { name: 'Save skill' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    expect(screen.queryByText('Unsaved changes')).toBeNull();

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Go 1.24' } });

    expect(save.disabled).toBe(false);
    expect(screen.getByText('Unsaved changes')).toBeTruthy();
  });
  it('does not offer an empty-catalog create path when the catalog failed to load', async () => {
    vi.mocked(fetchTechSkillsCatalog).mockResolvedValue({
      ok: false,
      status: 500,
      error: 'tech skills unavailable',
    });
    renderPanel();

    expect(await screen.findByText('tech skills unavailable')).toBeTruthy();
    expect(screen.queryByText(/No tech skills yet/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Skill' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Category' })).toBeNull();
  });

  it('refuses to create a category over an existing id, because the route upserts', async () => {
    renderPanel();
    await screen.findByRole('button', { name: /Backend/ });
    fireEvent.click(screen.getByRole('button', { name: 'Category' }));
    fireEvent.change(screen.getByLabelText('Category title'), { target: { value: 'Backend' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create category' }));

    expect(await screen.findByText(/already exists/)).toBeTruthy();
    expect(upsertTechSkillCategory).not.toHaveBeenCalled();
  });

  it('keeps the editor open and shows a failed save beside its button, not as a reload', async () => {
    vi.mocked(updateTechSkill).mockResolvedValue({ ok: false, status: 400, error: 'bad entry' });
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Go/ }));
    fireEvent.change(screen.getByLabelText('Summary'), { target: { value: 'Edited.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save skill' }));

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getAllByText('bad entry').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
    expect((screen.getByLabelText('Summary') as HTMLInputElement).value).toBe('Edited.');
    expect(fetchTechSkillsCatalog).toHaveBeenCalledTimes(1);
  });

  it('keeps the editor mounted while the catalog reloads after a save', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Go/ }));
    let release: () => void = () => undefined;
    vi.mocked(fetchTechSkillsCatalog).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = () =>
            resolve({ ok: true, status: 200, data: { categories: [], skills: [skill] } });
        }),
    );
    fireEvent.change(screen.getByLabelText('Summary'), { target: { value: 'Edited.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save skill' }));

    await waitFor(() => expect(fetchTechSkillsCatalog).toHaveBeenCalledTimes(2));
    expect(screen.queryByText('Loading tech skills…')).toBeNull();
    expect(screen.getByLabelText('Summary')).toBeTruthy();
    release();
  });

  it('round-trips extended Encyclopedia JSON fields and rejects invalid JSON before save', async () => {
    const richSkill: AdminTechSkill = {
      ...skill,
      interviewQuestions: [{ id: 'go-1', question: 'Explain GMP' }],
      resumeSignals: { canonicalCategory: 'Languages' },
      scaleProfile: { latencyTier: 'sub-ms' },
      incidentPlaybooks: [{ symptom: 'goroutine leak' }],
      courseLinks: [{ courseSlug: 'golang-tiny' }],
      productionChecklist: ['Set GOMAXPROCS'],
    };
    vi.mocked(fetchTechSkillsCatalog).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        categories: [{ id: 'backend', title: 'Backend', summary: '', icon: '', sortOrder: 2 }],
        skills: [richSkill],
      },
    });
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Go/ }));
    fireEvent.change(screen.getByLabelText('Summary'), { target: { value: 'Compiled Go.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save skill' }));

    await waitFor(() =>
      expect(updateTechSkill).toHaveBeenCalledWith(
        'go',
        expect.objectContaining({
          interviewQuestions: [{ id: 'go-1', question: 'Explain GMP' }],
          resumeSignals: { canonicalCategory: 'Languages' },
          scaleProfile: { latencyTier: 'sub-ms' },
          incidentPlaybooks: [{ symptom: 'goroutine leak' }],
          courseLinks: [{ courseSlug: 'golang-tiny' }],
          productionChecklist: ['Set GOMAXPROCS'],
        }),
      ),
    );

    vi.mocked(updateTechSkill).mockClear();
    fireEvent.change(screen.getByLabelText('Interview questions (JSON array)'), {
      target: { value: '{}' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save skill' }));
    expect(updateTechSkill).not.toHaveBeenCalled();
    expect(
      screen
        .getAllByRole('alert')
        .some((node) => node.textContent?.includes('Interview questions must be a JSON array.')),
    ).toBe(true);
  });
});
