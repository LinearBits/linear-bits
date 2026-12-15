/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import {
  archiveBrowseCategory,
  createBrowseCategory,
  createBrowseTrack,
  deleteBrowseCategory,
  deleteBrowseTrack,
  pullAdminContentBrowse,
  unarchiveBrowseCategory,
  updateBrowseCategory,
  updateBrowseTrack,
  type ApiBrowseCategory,
  type ApiBrowseTrack,
} from '@linearbits/shared/api/contentApi';
import { notifyCatalogChanged } from '@linearbits/shared/catalogSync';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { TaxonomyPanel } from './TaxonomyPanel';

vi.mock('@linearbits/shared/api/contentApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/contentApi')>(
    '@linearbits/shared/api/contentApi',
  )),
  archiveBrowseCategory: vi.fn(),
  unarchiveBrowseCategory: vi.fn(),
  createBrowseCategory: vi.fn(),
  createBrowseTrack: vi.fn(),
  deleteBrowseCategory: vi.fn(),
  deleteBrowseTrack: vi.fn(),
  pullAdminContentBrowse: vi.fn(),
  updateBrowseCategory: vi.fn(),
  updateBrowseTrack: vi.fn(),
}));
vi.mock('@linearbits/shared/catalogSync', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/catalogSync')>(
    '@linearbits/shared/catalogSync',
  )),
  notifyCatalogChanged: vi.fn(),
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

const track = {
  id: 'fundamentals',
  title: 'Fundamentals',
  summary: 'Start here',
  icon: 'Network',
  sortOrder: 3,
  categoryIds: ['arrays'],
} as ApiBrowseTrack;

const category = {
  id: 'arrays',
  title: 'Arrays',
  summary: 'Array work',
  description: 'Original description',
  icon: 'Table',
  sortOrder: 5,
  itemMode: 'problems',
  curriculumContract: 'teach-practice-assess',
  sources: [{ courseId: 'arrays-course' }],
} as ApiBrowseCategory;

function renderPanel() {
  return render(
    <ToastProvider>
      <TaxonomyPanel />
    </ToastProvider>,
  );
}

describe('TaxonomyPanel', () => {
  beforeEach(() => {
    permission.canCreate = true;
    permission.canEdit = true;
    permission.canDelete = true;
    vi.mocked(pullAdminContentBrowse).mockResolvedValue({
      tracks: [track],
      categories: [category],
    });
    vi.mocked(createBrowseTrack).mockResolvedValue({ ok: true, data: track });
    vi.mocked(createBrowseCategory).mockResolvedValue({ ok: true, data: category });
    vi.mocked(updateBrowseTrack).mockResolvedValue({ ok: true, data: track });
    vi.mocked(updateBrowseCategory).mockResolvedValue({ ok: true, data: category });
    vi.mocked(deleteBrowseTrack).mockResolvedValue({ ok: true, data: { ok: true } });
    vi.mocked(deleteBrowseCategory).mockResolvedValue({ ok: true, data: { ok: true } });
    vi.mocked(archiveBrowseCategory).mockResolvedValue({ ok: true, data: { ok: true } });
    vi.mocked(unarchiveBrowseCategory).mockResolvedValue({ ok: true, data: { ok: true } });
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

  it('uses intrinsic track and category columns for narrow panel containers', async () => {
    const { container } = renderPanel();
    await screen.findByRole('button', { name: /Fundamentals/ });

    const layout = container.querySelector('[style*="repeat(auto-fit"]') as HTMLElement;
    expect(layout.style.gridTemplateColumns).toContain('minmax(min(100%, 20rem), 1fr)');
    expect(layout.className).toContain('overflow-auto');
  });

  it('allows taxonomy inspection without offering mutations to a view-only operator', async () => {
    permission.canCreate = false;
    permission.canEdit = false;
    permission.canDelete = false;
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Fundamentals/ }));

    expect(
      (screen.getByLabelText('Title').closest('fieldset') as HTMLFieldSetElement).disabled,
    ).toBe(true);
    expect(screen.queryByRole('button', { name: 'Track' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Arrays/ }));
    expect(screen.getByDisplayValue('Original description')).toBeTruthy();
    expect(
      (screen.getByLabelText('Description').closest('fieldset') as HTMLFieldSetElement).disabled,
    ).toBe(true);
    expect(screen.queryByRole('button', { name: 'Category' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Archive|Unarchive/ })).toBeNull();
    expect(updateBrowseTrack).not.toHaveBeenCalled();
    expect(updateBrowseCategory).not.toHaveBeenCalled();
    expect(archiveBrowseCategory).not.toHaveBeenCalled();
  });

  it('opens a reset track draft before creating it', async () => {
    renderPanel();
    await screen.findByRole('button', { name: /Fundamentals/ });
    fireEvent.click(screen.getByRole('button', { name: /Fundamentals/ }));
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Unsaved edit' } });

    fireEvent.click(screen.getByRole('button', { name: 'Track' }));
    expect(createBrowseTrack).not.toHaveBeenCalled();
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Discard changes' }),
    );
    await waitFor(() =>
      expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe(''),
    );

    fireEvent.change(screen.getByLabelText('Id'), { target: { value: 'advanced-track' } });
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Advanced Track' } });
    fireEvent.change(screen.getByLabelText('Category ids (comma-separated)'), {
      target: { value: 'arrays, graphs' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create track' }));

    await waitFor(() =>
      expect(createBrowseTrack).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'advanced-track',
          title: 'Advanced Track',
          categoryIds: ['arrays', 'graphs'],
        }),
      ),
    );
  });

  it('exposes and saves the category description', async () => {
    // The admin course tree carries no taxonomy, so a category save tells learner
    // tabs and does not make this console refetch its whole catalog.
    const onAdminRefresh = vi.fn();
    window.addEventListener('linear-pad-admin-catalog-refresh', onAdminRefresh);
    onTestFinished(() =>
      window.removeEventListener('linear-pad-admin-catalog-refresh', onAdminRefresh),
    );
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Arrays/ }));
    const description = screen.getByLabelText('Description') as HTMLTextAreaElement;
    expect(description.value).toBe('Original description');

    fireEvent.change(description, { target: { value: 'Detailed learner-facing description' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(updateBrowseCategory).toHaveBeenCalledWith(
        'arrays',
        expect.objectContaining({ description: 'Detailed learner-facing description' }),
      ),
    );
    expect(notifyCatalogChanged).toHaveBeenCalled();
    expect(onAdminRefresh).not.toHaveBeenCalled();
  });

  it('saves the learning mode and completion rule with the category', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Arrays/ }));
    fireEvent.change(screen.getByLabelText('Content mode'), { target: { value: 'curriculum' } });
    fireEvent.change(screen.getByLabelText('Completion rule'), {
      target: { value: 'lesson-only' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(updateBrowseCategory).toHaveBeenCalledWith(
        'arrays',
        expect.objectContaining({ itemMode: 'curriculum', curriculumContract: 'lesson-only' }),
      ),
    );
  });

  it('opens a reset category draft without creating immediately', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Arrays/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Category' }));

    expect(createBrowseCategory).not.toHaveBeenCalled();
    expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('Description') as HTMLTextAreaElement).value).toBe('');
  });

  it('does not discard a taxonomy edit when the discard dialog is cancelled', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Fundamentals/ }));
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Keep track edit' } });

    fireEvent.click(screen.getByRole('button', { name: /Arrays/ }));

    // The console's own dialog: a suppressed `window.confirm` answers "no" with
    // nothing on screen, so the click would just look ignored.
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Discard unsaved taxonomy changes?')).toBeTruthy();
    expect(confirm).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('Keep track edit');
    expect(screen.getByLabelText('Category ids (comma-separated)')).toBeTruthy();
  });

  it('archives a category through the live route', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Arrays/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Archive' }));
    // Archiving hides it from learners, so it asks first.
    expect(archiveBrowseCategory).not.toHaveBeenCalled();
    const confirms = await screen.findAllByRole('button', { name: 'Archive' });
    fireEvent.click(confirms[confirms.length - 1]!);

    await waitFor(() => expect(archiveBrowseCategory).toHaveBeenCalledWith('arrays'));
  });

  it('confirms a category delete in a dialog instead of a browser prompt', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Arrays/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(deleteBrowseCategory).not.toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();

    fireEvent.click(await screen.findByRole('button', { name: 'Delete category' }));
    await waitFor(() => expect(deleteBrowseCategory).toHaveBeenCalledWith('arrays'));
  });

  it('keeps Save shut on a pristine track and category', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Fundamentals/ }));

    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByText('Unsaved changes')).toBeNull();

    // Both halves of the panel gate on their own draft, not on one shared flag.
    fireEvent.click(await screen.findByRole('button', { name: /Arrays/ }));
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(screen.getByLabelText('Order'), { target: { value: '2' } });
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(
      false,
    );
    expect(screen.getByText('Unsaved changes')).toBeTruthy();
  });

  it('round-trips the browse sort order for tracks and categories', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Fundamentals/ }));
    const trackOrder = screen.getByLabelText('Order') as HTMLInputElement;
    expect(trackOrder.value).toBe('3');

    fireEvent.change(trackOrder, { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(updateBrowseTrack).toHaveBeenCalledWith(
        'fundamentals',
        expect.objectContaining({ sortOrder: 7 }),
      ),
    );

    fireEvent.click(await screen.findByRole('button', { name: /Arrays/ }));
    const categoryOrder = screen.getByLabelText('Order') as HTMLInputElement;
    expect(categoryOrder.value).toBe('5');

    fireEvent.change(categoryOrder, { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(updateBrowseCategory).toHaveBeenCalledWith(
        'arrays',
        expect.objectContaining({ sortOrder: 2 }),
      ),
    );
  });

  it('hides both delete affordances from a role without content delete', async () => {
    // The studio editors all gate their Delete on the same permission; this
    // channel offered one for a role that gets none anywhere else.
    permission.canDelete = false;
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Fundamentals/ }));
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Arrays/ }));
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Archive' })).toBeTruthy();
  });

  it('names track category ids that match no loaded category', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Fundamentals/ }));
    const categoryIds = screen.getByLabelText('Category ids (comma-separated)');
    expect(screen.queryByText(/No such categor/)).toBeNull();

    fireEvent.change(categoryIds, { target: { value: 'arrays, array, grahps' } });

    // A typo silently drops the category from Browse and nothing else says so.
    expect(screen.getByText(/No such categories: array, grahps/)).toBeTruthy();
  });

  it('names a source entry it will drop instead of deleting the line silently', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Arrays/ }));
    expect(screen.queryByText(/Ignored — no course id/)).toBeNull();

    fireEvent.change(screen.getByLabelText(/^Sources/), {
      target: { value: 'arrays-course, :orphan-topic' },
    });

    // The line used to just vanish under a "Category saved" toast, while the
    // sibling field on the same form named every bad id it found.
    expect(screen.getByText(/Ignored — no course id: :orphan-topic/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(updateBrowseCategory).toHaveBeenCalledWith(
        'arrays',
        expect.objectContaining({ sources: [{ courseId: 'arrays-course' }] }),
      ),
    );
  });

  it('validates required titles before updating taxonomy records', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Arrays/ }));
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(updateBrowseCategory).not.toHaveBeenCalled();
    expect(screen.getByText('Category title is required.')).toBeTruthy();
  });
  it('refuses a category whose sources list one course twice before calling the API', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Arrays/ }));
    fireEvent.change(screen.getByLabelText(/^Sources/), {
      target: { value: 'arrays-course, arrays-course:searching' },
    });
    expect(screen.getByText(/List each course once in Sources: arrays-course/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(updateBrowseCategory).not.toHaveBeenCalled();
  });

  it('shows a load failure without the empty-taxonomy create prompts', async () => {
    vi.mocked(pullAdminContentBrowse).mockResolvedValue(null);
    renderPanel();

    expect(await screen.findByText(/Could not load browse taxonomy/)).toBeTruthy();
    expect(screen.queryByText(/No browse tracks yet/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Track' })).toBeNull();
  });
});
