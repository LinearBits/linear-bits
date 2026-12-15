/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import {
  archivePatternCard,
  createPatternCard,
  deletePatternCard,
  pullAdminContentPatterns,
  unarchivePatternCard,
  updatePatternCard,
  type ApiPatternCard,
} from '@linearbits/shared/api/contentApi';
import { notifyCatalogChanged } from '@linearbits/shared/catalogSync';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { PatternsPanel } from './PatternsPanel';

vi.mock('@linearbits/shared/api/contentApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/contentApi')>(
    '@linearbits/shared/api/contentApi',
  )),
  archivePatternCard: vi.fn(),
  createPatternCard: vi.fn(),
  deletePatternCard: vi.fn(),
  pullAdminContentPatterns: vi.fn(),
  unarchivePatternCard: vi.fn(),
  updatePatternCard: vi.fn(),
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

const pattern = {
  id: 'bfs',
  title: 'Breadth First Search',
  idea: 'Explore one level at a time.',
} as ApiPatternCard;

function renderPanel() {
  return render(
    <ToastProvider>
      <PatternsPanel />
    </ToastProvider>,
  );
}

describe('PatternsPanel', () => {
  beforeEach(() => {
    permission.canCreate = true;
    permission.canEdit = true;
    permission.canDelete = true;
    vi.mocked(pullAdminContentPatterns).mockResolvedValue([pattern]);
    vi.mocked(createPatternCard).mockResolvedValue({ ok: true, data: pattern });
    vi.mocked(updatePatternCard).mockResolvedValue({ ok: true, data: pattern });
    vi.mocked(deletePatternCard).mockResolvedValue({ ok: true, data: { ok: true } });
    vi.mocked(archivePatternCard).mockResolvedValue({ ok: true, data: { ok: true } });
    vi.mocked(unarchivePatternCard).mockResolvedValue({ ok: true, data: { ok: true } });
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

  it('uses intrinsic list and editor columns for narrow panel containers', async () => {
    const { container } = renderPanel();
    await screen.findByRole('button', { name: /Breadth First Search/ });

    const layout = container.querySelector('[style*="repeat(auto-fit"]') as HTMLElement;
    expect(layout.style.gridTemplateColumns).toContain('minmax(min(100%, 20rem), 1fr)');
    expect(layout.className).toContain('overflow-auto');
  });

  it('lets a view-only operator inspect cards without authoring controls', async () => {
    permission.canCreate = false;
    permission.canEdit = false;
    permission.canDelete = false;
    renderPanel();

    expect(await screen.findByText('Select a card to view.')).toBeTruthy();
    expect(screen.queryByLabelText('Title')).toBeNull();
    expect(screen.queryByRole('button', { name: 'New' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Breadth First Search/ }));

    expect(screen.getByDisplayValue('Explore one level at a time.')).toBeTruthy();
    expect(
      (screen.getByLabelText('Idea').closest('fieldset') as HTMLFieldSetElement).disabled,
    ).toBe(true);
    expect(screen.queryByRole('button', { name: /Save|Archive|Delete|Create/ })).toBeNull();
    expect(updatePatternCard).not.toHaveBeenCalled();
    expect(archivePatternCard).not.toHaveBeenCalled();
  });

  it('preserves an explicitly entered tag id when creating', async () => {
    // The admin course tree carries no pattern cards, so a create tells learner
    // tabs and does not make this console refetch its whole catalog.
    const onAdminRefresh = vi.fn();
    window.addEventListener('linear-pad-admin-catalog-refresh', onAdminRefresh);
    onTestFinished(() =>
      window.removeEventListener('linear-pad-admin-catalog-refresh', onAdminRefresh),
    );
    renderPanel();
    await screen.findByRole('button', { name: /Breadth First Search/ });
    fireEvent.click(screen.getByRole('button', { name: 'New' }));
    fireEvent.change(screen.getByLabelText('Id (tag)'), { target: { value: 'bfs-short' } });
    fireEvent.change(screen.getByLabelText('Title'), {
      target: { value: 'Breadth First Search Shortest Path' },
    });
    fireEvent.change(screen.getByLabelText('Idea'), { target: { value: 'Use a queue.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() =>
      expect(createPatternCard).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'bfs-short', title: 'Breadth First Search Shortest Path' }),
      ),
    );
    await waitFor(() => expect(notifyCatalogChanged).toHaveBeenCalled());
    expect(onAdminRefresh).not.toHaveBeenCalled();
  });

  it('does not save an existing pattern with blank required content', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Breadth First Search/ }));
    fireEvent.change(screen.getByLabelText('Idea'), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(updatePatternCard).not.toHaveBeenCalled();
    expect(screen.getByText('Title and idea are required to save a pattern.')).toBeTruthy();
    expect(notifyCatalogChanged).not.toHaveBeenCalled();
  });

  it('keeps Save shut on a pattern nobody has edited', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Breadth First Search/ }));

    const save = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    expect(screen.queryByText('Unsaved changes')).toBeNull();

    fireEvent.change(screen.getByLabelText('Idea'), { target: { value: 'Layer by layer' } });

    expect(save.disabled).toBe(false);
    expect(screen.getByText('Unsaved changes')).toBeTruthy();
  });

  it('archives the selected card through the live route', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Breadth First Search/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Archive' }));
    // Archiving hides it from learners, so it asks first.
    expect(archivePatternCard).not.toHaveBeenCalled();
    const confirms = await screen.findAllByRole('button', { name: 'Archive' });
    fireEvent.click(confirms[confirms.length - 1]!);

    await waitFor(() => expect(archivePatternCard).toHaveBeenCalledWith('bfs'));
  });

  it('restores an archived card', async () => {
    vi.mocked(pullAdminContentPatterns).mockResolvedValue([{ ...pattern, archived: true }]);
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Breadth First Search/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Unarchive' }));

    await waitFor(() => expect(unarchivePatternCard).toHaveBeenCalledWith('bfs'));
  });

  it('confirms a delete in a dialog instead of a browser prompt', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Breadth First Search/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(deletePatternCard).not.toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();

    fireEvent.click(await screen.findByRole('button', { name: 'Delete pattern' }));
    await waitFor(() => expect(deletePatternCard).toHaveBeenCalledWith('bfs'));
  });

  it('will not create a card whose title is blank', async () => {
    renderPanel();
    await screen.findByRole('button', { name: /Breadth First Search/ });
    fireEvent.click(screen.getByRole('button', { name: 'New' }));
    fireEvent.change(screen.getByLabelText('Id (tag)'), { target: { value: 'sliding-window' } });
    fireEvent.change(screen.getByLabelText('Idea'), { target: { value: 'Shrink and grow.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    // Otherwise the card ships named after its raw tag id, which is what
    // learners then see as the pattern name.
    expect(createPatternCard).not.toHaveBeenCalled();
    expect(screen.getByText('Title and idea are required to create a pattern.')).toBeTruthy();
  });

  it('hides Delete from a role without content delete', async () => {
    permission.canDelete = false;
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Breadth First Search/ }));

    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Archive' })).toBeTruthy();
  });

  it('keeps unsaved edits when the discard dialog is cancelled', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Breadth First Search/ }));
    fireEvent.change(screen.getByLabelText('Idea'), { target: { value: 'Keep this draft.' } });

    fireEvent.click(screen.getByRole('button', { name: 'New' }));

    // The console's own dialog, not `window.confirm`: a browser that has been
    // told to suppress page dialogs answers "no" with nothing on screen, and
    // every click here then does nothing at all.
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Discard unsaved pattern changes?')).toBeTruthy();
    expect(confirm).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    expect((screen.getByLabelText('Idea') as HTMLTextAreaElement).value).toBe('Keep this draft.');
    expect((screen.getByLabelText('Id (tag)') as HTMLInputElement).disabled).toBe(true);
  });

  it('opens the fresh draft once the discard is confirmed', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Breadth First Search/ }));
    fireEvent.change(screen.getByLabelText('Idea'), { target: { value: 'Throw this away.' } });

    fireEvent.click(screen.getByRole('button', { name: 'New' }));
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Discard changes' }),
    );

    await waitFor(() =>
      expect((screen.getByLabelText('Idea') as HTMLTextAreaElement).value).toBe(''),
    );
    expect((screen.getByLabelText('Id (tag)') as HTMLInputElement).disabled).toBe(false);
  });
  it('lets the sort order be cleared and keeps the stored order when it is left blank', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: /Breadth First Search/ }));
    const order = screen.getByLabelText('Sort order') as HTMLInputElement;
    fireEvent.change(order, { target: { value: '' } });
    expect(order.value).toBe('');
    fireEvent.change(screen.getByLabelText('Idea'), { target: { value: 'Layer by layer.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updatePatternCard).toHaveBeenCalled());
    expect(vi.mocked(updatePatternCard).mock.calls[0]?.[1]).toMatchObject({
      sortOrder: pattern.sortOrder ?? 0,
    });
  });
});
