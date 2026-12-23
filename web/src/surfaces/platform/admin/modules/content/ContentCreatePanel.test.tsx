/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import {
  createCourse,
  createItem,
  createProblem,
  createTopic,
  deleteProblem,
  pullAdminContentCatalog,
} from '@linearbits/shared/api/contentApi';
import { notifyCatalogChanged } from '@linearbits/shared/catalogSync';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { ContentCreatePanel } from './ContentCreatePanel';
import { invalidateAdminCatalogPull, refreshAdminCatalog } from './contentSelection';

vi.mock('@linearbits/shared/api/contentApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/contentApi')>(
    '@linearbits/shared/api/contentApi',
  )),
  createCourse: vi.fn(),
  createItem: vi.fn(),
  createProblem: vi.fn(),
  createTopic: vi.fn(),
  deleteProblem: vi.fn(),
  pullAdminContentCatalog: vi.fn(),
}));
vi.mock('@linearbits/shared/catalogSync', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/catalogSync')>(
    '@linearbits/shared/catalogSync',
  )),
  notifyCatalogChanged: vi.fn(),
}));

const permissions = vi.hoisted(() => ({ canCreate: true }));
vi.mock('@admin/shell/useAdminPermission', () => ({
  useAdminPermission: () => permissions.canCreate,
}));

let runtime: AppRuntime;

function renderPanel() {
  return render(
    <RuntimeProvider runtime={runtime}>
      <ToastProvider>
        <ContentCreatePanel />
      </ToastProvider>
    </RuntimeProvider>,
  );
}

describe('ContentCreatePanel', () => {
  beforeEach(() => {
    runtime = createTestRuntime();
    permissions.canCreate = true;
    vi.mocked(createCourse).mockResolvedValue({ ok: true, data: {} } as Awaited<
      ReturnType<typeof createCourse>
    >);
    vi.mocked(createTopic).mockResolvedValue({ ok: true, data: {} } as Awaited<
      ReturnType<typeof createTopic>
    >);
    vi.mocked(createProblem).mockResolvedValue({ ok: true, data: {} } as Awaited<
      ReturnType<typeof createProblem>
    >);
    vi.mocked(createItem).mockResolvedValue({ ok: true, data: {} } as Awaited<
      ReturnType<typeof createItem>
    >);
    vi.mocked(deleteProblem).mockResolvedValue({ ok: true, data: { ok: true } });
    vi.mocked(pullAdminContentCatalog).mockResolvedValue([
      {
        id: 'course-a',
        title: 'Course A',
        group: 'curated',
        family: 'Algorithms',
        problemCount: 0,
        topics: [{ id: 'topic-a', title: 'Topic A', items: [] }],
      },
    ]);
  });

  afterEach(() => {
    cleanup();
    invalidateAdminCatalogPull(runtime);
    runtime.dispose();
    vi.clearAllMocks();
  });

  it('does not expose guided creation without create access', async () => {
    permissions.canCreate = false;
    renderPanel();

    expect(screen.queryByRole('button', { name: 'Create course' })).toBeNull();
    expect(screen.queryByLabelText('Title')).toBeNull();
    expect(createCourse).not.toHaveBeenCalled();
  });

  it('tracks the title slug until the id is manually edited', () => {
    renderPanel();
    const title = screen.getByLabelText('Title');
    const id = screen.getByLabelText('Id (slug)') as HTMLInputElement;

    fireEvent.change(title, { target: { value: 'World Class Forms' } });
    expect(id.value).toBe('world-class-forms');

    fireEvent.change(id, { target: { value: 'custom-form-id' } });
    fireEvent.change(title, { target: { value: 'Renamed Form' } });
    expect(id.value).toBe('custom-form-id');
    expect(screen.getByRole('button', { name: 'course' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('keeps catalog-backed creation disabled while its parent choices load', async () => {
    let resolveCatalog!: (value: Awaited<ReturnType<typeof pullAdminContentCatalog>>) => void;
    vi.mocked(pullAdminContentCatalog).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveCatalog = resolve;
        }),
    );
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'item' }));

    expect(screen.getByText('Loading courses…').closest('[role="status"]')).toBeTruthy();
    expect((screen.getByLabelText('Course') as HTMLSelectElement).disabled).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Create item' }) as HTMLButtonElement).disabled,
    ).toBe(true);

    await act(async () => {
      resolveCatalog([
        {
          id: 'course-a',
          title: 'Course A',
          group: 'curated',
          family: 'Algorithms',
          problemCount: 0,
          topics: [],
        },
      ]);
    });
    expect(await screen.findByRole('option', { name: 'Course A' })).toBeTruthy();
  });

  it('announces an unexpected create failure inline', async () => {
    vi.mocked(createCourse).mockRejectedValueOnce(new Error('Connection interrupted'));
    renderPanel();
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Unavailable course' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create course' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Connection interrupted');
  });

  it('appends a new course after the existing catalog rows', async () => {
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'item' }));
    await screen.findByRole('option', { name: 'Course A' });
    fireEvent.click(screen.getByRole('button', { name: 'course' }));
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Second Course' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create course' }));

    await waitFor(() =>
      expect(createCourse).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'second-course',
          sortOrder: 1,
        }),
      ),
    );
  });

  it('creates items inside the completion contract, like the studio tree does', async () => {
    const onRefresh = vi.fn();
    window.addEventListener('linear-pad-admin-catalog-refresh', onRefresh);
    try {
      renderPanel();
      fireEvent.click(screen.getByRole('button', { name: 'item' }));
      fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Guided Reading' } });
      await screen.findByRole('option', { name: 'Course A' });
      fireEvent.change(screen.getByLabelText('Course'), { target: { value: 'course-a' } });
      fireEvent.change(screen.getByLabelText('Topic'), { target: { value: 'topic-a' } });
      fireEvent.change(screen.getByLabelText('Kind'), { target: { value: 'reading' } });
      fireEvent.click(screen.getByRole('button', { name: 'Create item' }));

      // required_for_completion is nullable with no default and a NULL is
      // published as false, so an item created without it is silently outside
      // the completion contract and Course health never counts or flags it.
      await waitFor(() =>
        expect(createItem).toHaveBeenCalledWith(
          expect.objectContaining({
            id: 'guided-reading',
            kind: 'reading',
            curriculumRole: 'core',
            requiredForCompletion: true,
            skillIds: [],
            learningObjectives: [],
            contentVersion: '1',
            sortOrder: 0,
          }),
        ),
      );
      expect(onRefresh).toHaveBeenCalled();
    } finally {
      window.removeEventListener('linear-pad-admin-catalog-refresh', onRefresh);
    }
  });

  it('shows a retryable error instead of silently rendering an empty course list', async () => {
    vi.mocked(pullAdminContentCatalog).mockResolvedValueOnce(null);
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'item' }));

    await screen.findByText("Couldn't load courses.");
    expect(screen.queryByRole('option', { name: 'Course A' })).toBeNull();

    vi.mocked(pullAdminContentCatalog).mockResolvedValueOnce([
      {
        id: 'course-a',
        title: 'Course A',
        group: 'curated',
        family: 'Algorithms',
        problemCount: 0,
        topics: [{ id: 'topic-a', title: 'Topic A', items: [] }],
      },
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await screen.findByRole('option', { name: 'Course A' });
    expect(screen.queryByText("Couldn't load courses.")).toBeNull();
    // A retry is a read: learner tabs must not be told the catalog changed.
    expect(notifyCatalogChanged).not.toHaveBeenCalled();
  });

  it('keeps the newest catalog when an older pull lands after it', async () => {
    type Catalog = Awaited<ReturnType<typeof pullAdminContentCatalog>>;
    const course = (title: string) => ({
      id: 'course-a',
      title,
      group: 'curated',
      family: 'Algorithms',
      problemCount: 0,
      topics: [],
    });
    let resolveFirst!: (value: Catalog) => void;
    vi.mocked(pullAdminContentCatalog)
      .mockReturnValueOnce(new Promise<Catalog>((resolve) => (resolveFirst = resolve)))
      .mockResolvedValueOnce([course('Fresh course')]);
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'topic' }));

    // A write elsewhere invalidates the first pull and starts a second one.
    act(() => refreshAdminCatalog(runtime));
    await screen.findByRole('option', { name: 'Fresh course' });
    await act(async () => resolveFirst([course('Stale course')]));

    expect(screen.getByRole('option', { name: 'Fresh course' })).toBeTruthy();
    expect(screen.queryByRole('option', { name: 'Stale course' })).toBeNull();
  });

  it('defaults new problems to Free and lets editors explicitly restrict them to Pro', async () => {
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'item' }));
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Custom Pro Problem' } });
    await screen.findByRole('option', { name: 'Course A' });
    fireEvent.change(screen.getByLabelText('Course'), { target: { value: 'course-a' } });
    fireEvent.change(screen.getByLabelText('Topic'), { target: { value: 'topic-a' } });
    const free = screen.getByRole('checkbox', { name: /free problem/i }) as HTMLInputElement;
    expect(free.checked).toBe(true);
    fireEvent.click(free);
    fireEvent.click(screen.getByRole('button', { name: 'Create item' }));

    await waitFor(() =>
      expect(createItem).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'custom-pro-problem', createProblem: true, access: 'pro' }),
      ),
    );
    await waitFor(() => expect(free.checked).toBe(true));
  });

  it('sends no access field for a reading', async () => {
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'item' }));
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Plain Reading' } });
    await screen.findByRole('option', { name: 'Course A' });
    fireEvent.change(screen.getByLabelText('Course'), { target: { value: 'course-a' } });
    fireEvent.change(screen.getByLabelText('Topic'), { target: { value: 'topic-a' } });
    fireEvent.change(screen.getByLabelText('Kind'), { target: { value: 'reading' } });
    expect(screen.queryByRole('checkbox', { name: /free problem/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Create item' }));

    await waitFor(() => expect(createItem).toHaveBeenCalled());
    expect(vi.mocked(createItem).mock.calls[0]?.[0]).not.toHaveProperty('access');
  });

  it('never creates the item from a control inside the lesson block editor', async () => {
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'item' }));
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Drafted Reading' } });
    await screen.findByRole('option', { name: 'Course A' });
    fireEvent.change(screen.getByLabelText('Course'), { target: { value: 'course-a' } });
    fireEvent.change(screen.getByLabelText('Topic'), { target: { value: 'topic-a' } });
    fireEvent.change(screen.getByLabelText('Kind'), { target: { value: 'reading' } });
    fireEvent.click(screen.getByRole('button', { name: 'Write initial lesson in Block Editor' }));

    // Stand-ins for a plugin's controls: a button with no `type` (a table's
    // "+ Row") and a text input (a table cell).
    const editor = screen.getByLabelText('Initial reading block editor');
    const pluginButton = document.createElement('button');
    pluginButton.textContent = '+ Row';
    const pluginInput = document.createElement('input');
    editor.append(pluginButton, pluginInput);

    expect(fireEvent.click(pluginButton)).toBe(false);
    expect(fireEvent.keyDown(pluginInput, { key: 'Enter' })).toBe(false);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(createItem).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Create item' }));
    await waitFor(() => expect(createItem).toHaveBeenCalledTimes(1));
  });

  it('creates a problem item in one request and reports a failed write', async () => {
    vi.mocked(createItem).mockResolvedValueOnce({ ok: false, error: 'Item write failed' });
    renderPanel();

    fireEvent.click(screen.getByRole('button', { name: 'item' }));
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Broken Item' } });
    // The parent ids are picked from the catalog the console already holds.
    await screen.findByRole('option', { name: 'Course A' });
    fireEvent.change(screen.getByLabelText('Course'), { target: { value: 'course-a' } });
    fireEvent.change(screen.getByLabelText('Topic'), { target: { value: 'topic-a' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create item' }));

    await waitFor(() =>
      expect(createItem).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'broken-item',
          problemId: 'broken-item',
          createProblem: true,
          access: 'free',
        }),
      ),
    );
    expect(createProblem).not.toHaveBeenCalled();
    expect(deleteProblem).not.toHaveBeenCalled();
    expect(notifyCatalogChanged).not.toHaveBeenCalled();
    // The mock records the call before React paints the error.
    expect((await screen.findAllByText('Item write failed')).length).toBeGreaterThan(0);
  });

  it('defaults Course and Topic to the first loaded entries and updates Topic when Course changes', async () => {
    vi.mocked(pullAdminContentCatalog).mockResolvedValueOnce([
      {
        id: 'course-a',
        title: 'Course A',
        group: 'curated',
        family: 'Algorithms',
        problemCount: 0,
        topics: [{ id: 'topic-a1', title: 'Topic A1', items: [] }],
      },
      {
        id: 'course-b',
        title: 'Course B',
        group: 'curated',
        family: 'Systems',
        problemCount: 0,
        topics: [{ id: 'topic-b1', title: 'Topic B1', items: [] }],
      },
    ]);
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'item' }));
    await screen.findByRole('option', { name: 'Course B' });

    const courseSelect = screen.getByLabelText('Course') as HTMLSelectElement;
    const topicSelect = screen.getByLabelText('Topic') as HTMLSelectElement;
    expect(courseSelect.value).toBe('course-a');
    expect(topicSelect.value).toBe('topic-a1');

    fireEvent.change(courseSelect, { target: { value: 'course-b' } });
    expect(topicSelect.value).toBe('topic-b1');
  });
});
