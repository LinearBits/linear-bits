/**
 * @vitest-environment happy-dom
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  archiveProblem,
  archiveItem,
  createItem,
  createProblem,
  deleteItem,
  deleteProblem,
  publishItem,
  pullAdminContentCatalog,
  pullAdminContentItem,
  pullAdminContentItemRevisions,
  pullAdminContentProblem,
  reorderItem,
  updateCourse,
  updateItem,
  updateProblem,
} from '@linearbits/shared/api/contentApi';
import {
  type ApiContentCourse,
  type ApiContentItem,
  type ApiContentProblem,
} from '@linearbits/shared/api/types';
import { notifyCatalogChanged } from '@linearbits/shared/catalogSync';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { ContentModule } from './ContentModule';
import { ContentCreatePanel } from './ContentCreatePanel';
import { requestCatalogCourseFocus, useCatalogCourseFocus } from './catalogFocus';

vi.mock('@linearbits/shared/api/contentApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/contentApi')>(
    '@linearbits/shared/api/contentApi',
  )),
  archiveProblem: vi.fn(),
  archiveItem: vi.fn(),
  createItem: vi.fn(),
  createProblem: vi.fn(),
  deleteItem: vi.fn(),
  deleteProblem: vi.fn(),
  publishItem: vi.fn(),
  pullAdminContentCatalog: vi.fn(),
  pullAdminContentItem: vi.fn(),
  pullAdminContentItemRevisions: vi.fn(),
  pullAdminContentProblem: vi.fn(),
  reorderItem: vi.fn(),
  updateCourse: vi.fn(),
  updateItem: vi.fn(),
  updateProblem: vi.fn(),
}));
vi.mock('@linearbits/shared/catalogSync', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/catalogSync')>(
    '@linearbits/shared/catalogSync',
  )),
  notifyCatalogChanged: vi.fn(),
}));

const permissions = vi.hoisted(() => ({ create: true, edit: true, delete: true }));
vi.mock('@admin/shell/useAdminPermission', () => ({
  useAdminPermission: (_moduleId: string, action: string) =>
    permissions[action as 'create' | 'edit' | 'delete'],
}));
vi.mock('./MisconceptionPanel', () => ({
  MisconceptionPanel: () => <div data-testid="misconceptions" />,
}));
vi.mock('./SolutionEditor', () => ({ SolutionEditor: () => null }));
vi.mock('./ContentCreatePanel', () => ({
  ContentCreatePanel: () => (
    <div>
      Guided create panel
      <input aria-label="Guided create title" />
    </div>
  ),
}));
// Only the editor UI is stubbed: `animationsError` is a save guard the model
// itself runs, so mocking it away would pin the unguarded outcome.
vi.mock('./AnimationsEditor', async () => ({
  ...(await vi.importActual<typeof import('./AnimationsEditor')>('./AnimationsEditor')),
  AnimationsEditor: () => null,
}));
vi.mock('./ExtraEditor', () => ({
  ExtraEditor: ({ value, onChange }: { value: string; onChange: (raw: string) => void }) => (
    <textarea
      aria-label="Extra JSON"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}));
// Stands in for the real question form: it owns local state the content model
// cannot see, so all it has to do is register the same dirty probe.
const quizForm = vi.hoisted(() => ({ dirty: false, registered: false }));
vi.mock('./QuizEditor', () => ({
  QuizEditor: ({ registerDirty }: { registerDirty?: (p: () => boolean) => () => void }) => {
    useEffect(() => {
      const unregister = registerDirty?.(() => quizForm.dirty);
      quizForm.registered = true;
      return () => {
        quizForm.registered = false;
        unregister?.();
      };
    }, [registerDirty]);
    return null;
  },
}));
vi.mock('./StudentItemPreview', () => ({ StudentItemPreview: () => null }));
vi.mock('./lesson-editor', () => ({
  // Seeds from `value` exactly once per mount, like the real LessonEditor wrapper —
  // so a restore that fails to remount the editor is visible in the test.
  LessonEditor: ({
    value,
    problems,
  }: {
    value: string;
    problems: { id: string; title: string }[];
  }) => {
    const seeded = useRef(value);
    return (
      <>
        <pre data-testid="lesson-seed">{seeded.current}</pre>
        <pre data-testid="lesson-problems">
          {problems.map((p) => `${p.id}=${p.title}`).join(',')}
        </pre>
      </>
    );
  },
  normalizeLessonBodyPayload: (value: unknown) => value,
}));

const item: ApiContentItem = {
  id: 'problem-a',
  kind: 'problem',
  problemId: 'problem-a',
  title: 'Catalog Item A',
  difficulty: 'Medium',
  curriculumRole: 'core',
  requiredForCompletion: true,
  published: false,
};

const course: ApiContentCourse = {
  id: 'course-a',
  title: 'Course A',
  group: 'curated',
  family: 'Algorithms',
  problemCount: 1,
  topics: [
    {
      id: 'topic-a',
      title: 'Topic A',
      items: [item],
    },
  ],
};

const problem: ApiContentProblem = {
  id: 'problem-a',
  title: 'Problem Detail A',
  difficulty: 'Medium',
  tags: [],
  solutions: [],
  quiz: [],
};

/** Answers the shared "Discard unsaved content changes?" dialog. */
async function settleDiscard(label: 'Cancel' | 'Discard changes') {
  const dialog = await screen.findByRole('dialog');
  expect(within(dialog).getByText('Discard unsaved content changes?')).toBeTruthy();
  fireEvent.click(within(dialog).getByRole('button', { name: label }));
}

const cancelDiscard = () => settleDiscard('Cancel');
const confirmDiscard = () => settleDiscard('Discard changes');

async function catalogItemButton(title: string): Promise<HTMLButtonElement> {
  const label = await screen.findByText(title, { selector: 'span' });
  const button = label.closest('button');
  if (!(button instanceof HTMLButtonElement))
    throw new Error(`Missing catalog button for ${title}`);
  return button;
}

async function openProblemItem(sibling?: ReactNode, expectQuizForm = true) {
  render(
    <ToastProvider>
      <ContentModule />
      {sibling}
    </ToastProvider>,
  );
  const courseButton = await screen.findByRole('button', { name: 'Course A' });
  fireEvent.click(within(courseButton.parentElement!).getAllByRole('button')[0]!);
  const topicButton = await screen.findByRole('button', { name: 'Topic A' });
  fireEvent.click(within(topicButton.parentElement!).getAllByRole('button')[0]!);
  fireEvent.click(await catalogItemButton('Catalog Item A'));
  await screen.findByText('Linked problem · problem-a');
  if (expectQuizForm) await waitFor(() => expect(quizForm.registered).toBe(true));
}

describe('ContentModule dirty linked edits', () => {
  beforeEach(() => {
    permissions.create = true;
    permissions.edit = true;
    permissions.delete = true;
    quizForm.dirty = false;
    quizForm.registered = false;
    vi.mocked(pullAdminContentCatalog).mockResolvedValue([course]);
    vi.mocked(pullAdminContentProblem).mockResolvedValue(problem);
    vi.mocked(pullAdminContentItem).mockResolvedValue(null);
    vi.mocked(pullAdminContentItemRevisions).mockResolvedValue([]);
    vi.mocked(updateItem).mockImplementation(
      async (_id, patch) =>
        ({
          ok: true,
          data: { ...item, ...patch },
        }) as Awaited<ReturnType<typeof updateItem>>,
    );
    vi.mocked(updateProblem).mockImplementation(
      async (_id, patch) =>
        ({
          ok: true,
          data: { ...problem, ...patch },
        }) as Awaited<ReturnType<typeof updateProblem>>,
    );
    vi.mocked(archiveItem).mockResolvedValue({ ok: true, data: { ok: true } });
    vi.mocked(archiveProblem).mockResolvedValue({ ok: true, data: { ok: true } });
    vi.mocked(createProblem).mockResolvedValue({ ok: true, data: problem });
    vi.mocked(createItem).mockResolvedValue({ ok: true, data: item });
    vi.mocked(deleteProblem).mockResolvedValue({ ok: true, data: { ok: true } });
    vi.mocked(reorderItem).mockResolvedValue({ ok: true, data: item });
    vi.mocked(publishItem).mockResolvedValue({ ok: true, data: item });
    vi.stubGlobal(
      'confirm',
      vi.fn(() => true),
    );
  });

  it('opens the course the Courses tab asked for once the tree has loaded', async () => {
    const runtime = createTestRuntime();
    let pending: string | null = 'unread';
    function FocusProbe() {
      pending = useCatalogCourseFocus();
      return null;
    }
    requestCatalogCourseFocus(runtime, 'course-a');
    render(
      <RuntimeProvider runtime={runtime}>
        <ToastProvider>
          <ContentModule />
          <FocusProbe />
        </ToastProvider>
      </RuntimeProvider>,
    );
    expect(await screen.findByRole('heading', { name: 'Course · course-a' })).toBeTruthy();
    expect(pending).toBeNull();
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it('offers no learner link for a draft item, in either header', async () => {
    await openProblemItem();

    // Item header and linked-problem header follow the same rule: a draft has
    // no learner page, so "View on site" opened a 404.
    expect(screen.queryByRole('link', { name: /View on site/ })).toBeNull();
  });

  it('re-reads the open record when another panel refreshes the catalog', async () => {
    await openProblemItem();
    expect(screen.getByRole('button', { name: /^Publish$/ })).toBeTruthy();

    // Course health published the item from its own panel in this tab.
    vi.mocked(pullAdminContentCatalog).mockResolvedValue([
      { ...course, topics: [{ ...course.topics![0]!, items: [{ ...item, published: true }] }] },
    ]);
    window.dispatchEvent(new Event('linear-pad-admin-catalog-refresh'));

    expect(await screen.findByRole('button', { name: /^Unpublish$/ })).toBeTruthy();
    expect(screen.getAllByRole('link', { name: /View on site/ }).length).toBe(2);
  });

  it('holds Publish until the post-publish refresh lands', async () => {
    await openProblemItem();
    let resolveRefresh!: (value: ApiContentCourse[]) => void;
    vi.mocked(pullAdminContentCatalog).mockReturnValueOnce(
      new Promise<ApiContentCourse[]>((resolve) => (resolveRefresh = resolve)),
    );

    fireEvent.click(screen.getByRole('button', { name: /^Publish$/ }));
    await waitFor(() => expect(publishItem).toHaveBeenCalledTimes(1));

    // The selection still says "draft" until the tree comes back; a live button
    // here sent a second publish (and a second audit row).
    const publish = screen.getByRole('button', { name: /^Publish$/ }) as HTMLButtonElement;
    expect(publish.disabled).toBe(true);
    fireEvent.click(publish);
    expect(publishItem).toHaveBeenCalledTimes(1);

    resolveRefresh([
      { ...course, topics: [{ ...course.topics![0]!, items: [{ ...item, published: true }] }] },
    ]);
    expect(await screen.findByRole('button', { name: /^Unpublish$/ })).toBeTruthy();
  });

  it('keeps unsaved edits when another panel refreshes the catalog', async () => {
    await openProblemItem();
    fireEvent.change(screen.getByDisplayValue('Catalog Item A'), {
      target: { value: 'Half-typed title' },
    });

    window.dispatchEvent(new Event('linear-pad-admin-catalog-refresh'));
    await waitFor(() => expect(pullAdminContentCatalog).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(pullAdminContentProblem).toHaveBeenCalledTimes(2));

    expect(screen.getByDisplayValue('Half-typed title')).toBeTruthy();
  });

  it('lets a view-only operator browse catalog details without write controls', async () => {
    permissions.create = false;
    permissions.edit = false;
    permissions.delete = false;
    await openProblemItem(undefined, false);

    expect(screen.queryByRole('button', { name: 'Course' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Add topic to/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Add item to/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Move .* (up|down)/ })).toBeNull();
    expect(
      screen.queryByRole('button', { name: /Publish|Unpublish|Save|Archive|Delete/ }),
    ).toBeNull();
    expect(
      (screen.getByDisplayValue('Catalog Item A').closest('fieldset') as HTMLFieldSetElement)
        .disabled,
    ).toBe(true);
    expect(
      (screen.getByDisplayValue('Problem Detail A').closest('fieldset') as HTMLFieldSetElement)
        .disabled,
    ).toBe(true);
    expect(screen.getByText('Quiz questions')).toBeTruthy();
    expect(quizForm.registered).toBe(false);
    // Its endpoint needs edit access, so a viewer never triggers the call.
    expect(screen.queryByTestId('misconceptions')).toBeNull();

    fireEvent.keyDown(window, { key: 's', metaKey: true });
    expect(updateItem).not.toHaveBeenCalled();
    expect(updateProblem).not.toHaveBeenCalled();
    expect(publishItem).not.toHaveBeenCalled();
    expect(archiveItem).not.toHaveBeenCalled();
  });

  it('shows the complete reading body without mounting its visual editor for view access', async () => {
    permissions.create = false;
    permissions.edit = false;
    permissions.delete = false;
    const reading = { ...item, id: 'reading-a', kind: 'reading', title: 'Reading A' };
    const readingCourse = {
      ...course,
      topics: [{ ...course.topics[0]!, items: [reading] }],
    } as ApiContentCourse;
    vi.mocked(pullAdminContentCatalog).mockResolvedValue([readingCourse]);
    vi.mocked(pullAdminContentItem).mockResolvedValue({
      ...reading,
      lessonBody: { blocks: [{ kind: 'prose', text: 'Full lesson text' }] },
    } as ApiContentItem);

    render(
      <ToastProvider>
        <ContentModule />
      </ToastProvider>,
    );
    const courseButton = await screen.findByRole('button', { name: 'Course A' });
    fireEvent.click(within(courseButton.parentElement!).getAllByRole('button')[0]!);
    const topicButton = await screen.findByRole('button', { name: 'Topic A' });
    fireEvent.click(within(topicButton.parentElement!).getAllByRole('button')[0]!);
    fireEvent.click(await catalogItemButton('Reading A'));

    const body = await screen.findByRole('region', {
      name: 'Lesson body JSON',
    });
    await waitFor(() => expect(body.textContent).toContain('Full lesson text'));
    expect(screen.queryByTestId('lesson-seed')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Visual' })).toBeNull();
  });

  it('reseeds the visual lesson editor when the stored reading body arrives', async () => {
    const reading = { ...item, id: 'reading-a', kind: 'reading', title: 'Reading A' };
    const readingCourse = {
      ...course,
      topics: [{ ...course.topics[0]!, items: [reading] }],
    } as ApiContentCourse;
    vi.mocked(pullAdminContentCatalog).mockResolvedValue([readingCourse]);
    let resolveBody!: (value: ApiContentItem) => void;
    vi.mocked(pullAdminContentItem).mockReturnValue(
      new Promise<ApiContentItem>((resolve) => {
        resolveBody = resolve;
      }),
    );

    render(
      <ToastProvider>
        <ContentModule />
      </ToastProvider>,
    );
    const courseButton = await screen.findByRole('button', { name: 'Course A' });
    fireEvent.click(within(courseButton.parentElement!).getAllByRole('button')[0]!);
    const topicButton = await screen.findByRole('button', { name: 'Topic A' });
    fireEvent.click(within(topicButton.parentElement!).getAllByRole('button')[0]!);
    fireEvent.click(await catalogItemButton('Reading A'));

    expect(await screen.findByLabelText('Lesson block editor')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Block Editor' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Visual' }));
    expect((await screen.findByTestId('lesson-seed')).textContent).toBe('');
    resolveBody({
      ...reading,
      lessonBody: { blocks: [{ kind: 'prose', text: 'Stored lesson text' }] },
    } as ApiContentItem);
    await waitFor(() =>
      expect(screen.getByTestId('lesson-seed').textContent).toContain('Stored lesson text'),
    );
  });

  it('gives the editor every column beside a bounded tree rail', async () => {
    const { container } = render(
      <ToastProvider>
        <ContentModule />
      </ToastProvider>,
    );

    await screen.findByRole('button', { name: 'Course A' });
    const editor = screen.getByRole('region', { name: 'Content editor' });
    expect(editor.parentElement?.className).toContain(
      'md:grid-cols-[minmax(15rem,19rem)_minmax(0,1fr)]',
    );
    expect(editor.className).toContain('overflow-y-auto');

    const search = screen.getByPlaceholderText('Search courses, topics, items');
    expect(search.closest('label')?.className).not.toContain('order-last');
    expect(search.closest('label')?.className).toContain('w-full');

    fireEvent.click(screen.getByRole('button', { name: 'Course' }));
    const createLayout = container.querySelector('[style*="12rem"]') as HTMLElement;
    expect(createLayout.style.gridTemplateColumns).toContain('minmax(min(100%, 12rem), 1fr)');
  });

  it('opens on the catalog overview and returns to it from an open record', async () => {
    render(
      <ToastProvider>
        <ContentModule />
      </ToastProvider>,
    );

    await screen.findByRole('button', { name: 'Course A' });
    expect(screen.getByRole('heading', { name: 'Catalog overview' })).toBeTruthy();
    fireEvent.change(await screen.findByRole('textbox', { name: 'Guided create title' }), {
      target: { value: 'Half-typed course' },
    });
    // Nothing to go back to yet.
    expect(screen.queryByRole('button', { name: 'Overview' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Course A' }));
    expect(await screen.findByDisplayValue('Course A')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Catalog overview' })).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Guided create title' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Overview' }));
    expect(await screen.findByRole('heading', { name: 'Catalog overview' })).toBeTruthy();
    expect(screen.queryByDisplayValue('Course A')).toBeNull();
    // Hidden while the record was open, not unmounted: the draft survived.
    expect(
      (screen.getByRole('textbox', { name: 'Guided create title' }) as HTMLInputElement).value,
    ).toBe('Half-typed course');
  });

  it('asks before leaving unsaved edits for the overview', async () => {
    render(
      <ToastProvider>
        <ContentModule />
      </ToastProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Course A' }));
    fireEvent.change(await screen.findByDisplayValue('Course A'), {
      target: { value: 'Course A edited' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Overview' }));

    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(screen.getByDisplayValue('Course A edited')).toBeTruthy();
  });

  it('keeps creation tools off the overview for a view-only operator', async () => {
    permissions.create = false;
    permissions.edit = false;
    try {
      render(
        <ToastProvider>
          <ContentModule />
        </ToastProvider>,
      );
      await screen.findByRole('button', { name: 'Course A' });
      expect(screen.getByRole('heading', { name: 'Catalog overview' })).toBeTruthy();
      expect(screen.queryByRole('heading', { name: 'Create content' })).toBeNull();
      expect(screen.queryByText('Guided create panel')).toBeNull();
    } finally {
      permissions.create = true;
      permissions.edit = true;
    }
  });

  it('anchors archived-record filters and restores focus after Escape', async () => {
    render(
      <ToastProvider>
        <ContentModule />
      </ToastProvider>,
    );
    await screen.findByRole('button', { name: 'Course A' });
    const trigger = screen.getByRole('button', { name: /^Filters/ });
    trigger.focus();
    fireEvent.click(trigger);

    const filters = await screen.findByRole('dialog', { name: 'Catalog filters' });
    expect(within(filters).getByLabelText('Show archived')).toBeTruthy();
    await waitFor(() => expect(filters.contains(document.activeElement)).toBe(true));

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Catalog filters' })).toBeNull(),
    );
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it('saves dirty item and linked problem drafts with one keyboard save', async () => {
    await openProblemItem();
    fireEvent.change(screen.getByDisplayValue('Catalog Item A'), {
      target: { value: 'Catalog Item Edited' },
    });
    fireEvent.change(screen.getByDisplayValue('Problem Detail A'), {
      target: { value: 'Problem Detail Edited' },
    });

    fireEvent.keyDown(window, { key: 's', metaKey: true });

    await waitFor(() =>
      expect(updateItem).toHaveBeenCalledWith(
        'problem-a',
        expect.objectContaining({ title: 'Catalog Item Edited' }),
      ),
    );
    await waitFor(() =>
      expect(updateProblem).toHaveBeenCalledWith(
        'problem-a',
        expect.objectContaining({ title: 'Problem Detail Edited' }),
      ),
    );
    expect(notifyCatalogChanged).toHaveBeenCalled();
  });

  // The server replaces every solution row from the payload, so a save that
  // left the method guide out erased it.
  it('keeps the solution method guide in a problem save', async () => {
    vi.mocked(pullAdminContentProblem).mockResolvedValue({
      ...problem,
      solutions: [
        {
          language: 'go',
          file: 'solution',
          code: 'package main',
          isPrimary: true,
          sortOrder: 0,
          methodSummary: 'Two pointers from both ends',
          methodTimeComplexity: 'O(n)',
          approachId: 'two-pointers',
        },
      ],
    });
    await openProblemItem();
    fireEvent.change(screen.getByDisplayValue('Problem Detail A'), {
      target: { value: 'Problem Detail Edited' },
    });
    fireEvent.keyDown(window, { key: 's', metaKey: true });

    await waitFor(() => expect(updateProblem).toHaveBeenCalled());
    const body = vi.mocked(updateProblem).mock.calls[0]![1] as {
      solutions: Record<string, unknown>[];
    };
    expect(body.solutions[0]).toMatchObject({
      methodSummary: 'Two pointers from both ends',
      methodTimeComplexity: 'O(n)',
      approachId: 'two-pointers',
      sortOrder: 0,
    });
  });

  it('blocks publish and requires confirmation before archive or record switching', async () => {
    await openProblemItem();
    fireEvent.change(screen.getByDisplayValue('Catalog Item A'), {
      target: { value: 'Unsaved Catalog Item' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    expect(publishItem).not.toHaveBeenCalled();
    expect(
      screen.getAllByText('Save item and linked problem changes before changing publish status.')
        .length,
    ).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Archive' }));
    expect(archiveItem).not.toHaveBeenCalled();
    await cancelDiscard();

    fireEvent.click(screen.getByRole('button', { name: 'Archive problem' }));
    expect(archiveProblem).not.toHaveBeenCalled();
    await cancelDiscard();

    fireEvent.click(screen.getByRole('button', { name: 'Course A' }));
    await cancelDiscard();
    expect(screen.getByText('Item · problem · problem-a')).toBeTruthy();
    // Every one of these goes through the console's own dialog: a browser that
    // has been told to suppress page dialogs answers `confirm` "no" silently.
    expect(confirm).not.toHaveBeenCalled();
  });

  it('does not reorder records or submit create forms when dirty-edit discard is declined', async () => {
    const secondItem = {
      ...item,
      id: 'problem-b',
      problemId: 'problem-b',
      title: 'Catalog Item B',
    };
    vi.mocked(pullAdminContentCatalog).mockResolvedValue([
      {
        ...course,
        topics: [{ ...course.topics![0]!, items: [item, secondItem] }],
      },
    ]);
    await openProblemItem();
    fireEvent.change(screen.getByDisplayValue('Catalog Item A'), {
      target: { value: 'Unsaved Catalog Item' },
    });

    fireEvent.click(screen.getAllByTitle('Move down')[0]!);
    expect(reorderItem).not.toHaveBeenCalled();
    await cancelDiscard();

    fireEvent.click(screen.getByTitle('Add item'));
    fireEvent.change(screen.getByPlaceholderText('Title'), { target: { value: 'New item' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    expect(createProblem).not.toHaveBeenCalled();
    expect(createItem).not.toHaveBeenCalled();
    await cancelDiscard();
    expect(confirm).not.toHaveBeenCalled();
  });

  it('says so when the linked problem cannot be loaded', async () => {
    vi.mocked(pullAdminContentProblem).mockResolvedValue(null);
    render(
      <ToastProvider>
        <ContentModule />
      </ToastProvider>,
    );
    const courseButton = await screen.findByRole('button', { name: 'Course A' });
    fireEvent.click(within(courseButton.parentElement!).getAllByRole('button')[0]!);
    const topicButton = await screen.findByRole('button', { name: 'Topic A' });
    fireEvent.click(within(topicButton.parentElement!).getAllByRole('button')[0]!);
    fireEvent.click(await catalogItemButton('Catalog Item A'));

    expect(await screen.findByText(/Could not load linked problem problem-a/)).toBeTruthy();
  });

  it('confirms a hard delete in a dialog and surfaces the server error', async () => {
    vi.mocked(deleteItem).mockResolvedValue({ ok: false, error: 'Item is referenced elsewhere' });
    await openProblemItem();

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(deleteItem).not.toHaveBeenCalled();
    expect(
      within(await screen.findByRole('dialog')).getByText(/“Catalog Item A” \(problem-a\)/),
    ).toBeTruthy();

    const erase = screen.getByRole('button', { name: 'Delete item' }) as HTMLButtonElement;
    expect(erase.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Type problem-a to confirm'), {
      target: { value: 'problem-a' },
    });
    fireEvent.click(erase);
    await waitFor(() => expect(deleteItem).toHaveBeenCalledWith('problem-a'));
    expect(await screen.findByText('Item is referenced elsewhere')).toBeTruthy();
  });

  it('does not report a load failure after a successful problem delete', async () => {
    await openProblemItem();
    // The catalog item outlives the problem row, so the refetch legitimately 404s.
    vi.mocked(pullAdminContentProblem).mockResolvedValue(null);

    fireEvent.click(screen.getByRole('button', { name: 'Delete problem' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Type problem-a to confirm'), {
      target: { value: 'problem-a' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete problem' }));

    await waitFor(() => expect(deleteProblem).toHaveBeenCalledWith('problem-a'));
    expect(await screen.findByRole('heading', { name: 'Catalog overview' })).toBeTruthy();
    expect(screen.queryByText(/Could not load linked problem/)).toBeNull();
  });

  it('loads a revision snapshot into the item draft', async () => {
    vi.mocked(pullAdminContentItemRevisions).mockResolvedValue([
      {
        id: 1,
        itemId: 'problem-a',
        contentVersion: '3',
        action: 'updated',
        snapshot: { title: 'Older Catalog Title', estimated_minutes: 42 },
        createdAt: '2026-01-01T00:00:00Z',
      },
    ]);
    await openProblemItem();

    fireEvent.click(await screen.findByRole('button', { name: /Load this version/ }));

    expect(screen.getByDisplayValue('Older Catalog Title')).toBeTruthy();
    expect(screen.getByDisplayValue('42')).toBeTruthy();
  });

  it('shows the quiz passing score as fixed rather than as an editable field', async () => {
    await openProblemItem();

    fireEvent.change(screen.getByLabelText('Kind'), { target: { value: 'quiz' } });

    expect(screen.getByText('Pass at 100% — fixed for checkpoints')).toBeTruthy();
    expect(screen.queryByLabelText('Passing score (%)')).toBeNull();
  });

  it('never writes the stored lesson body of a problem item', async () => {
    vi.mocked(pullAdminContentCatalog).mockResolvedValue([
      {
        ...course,
        topics: [
          {
            ...course.topics![0]!,
            items: [{ ...item, lessonBody: 'legacy prose' } as unknown as ApiContentItem],
          },
        ],
      },
    ]);
    await openProblemItem();
    fireEvent.change(screen.getByDisplayValue('Catalog Item A'), {
      target: { value: 'Catalog Item Edited' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    // Sending the key at all round-tripped a legacy value through the block
    // normalizer, which then refused every later save of the item.
    await waitFor(() => expect(updateItem).toHaveBeenCalled());
    expect(vi.mocked(updateItem).mock.calls[0]![1]).not.toHaveProperty('lessonBody');
    expect(screen.queryByLabelText('Lesson body JSON')).toBeNull();
  });

  it('flags a lesson body that would block the save, under the editor', async () => {
    await openProblemItem();
    fireEvent.change(screen.getByLabelText('Kind'), { target: { value: 'reading' } });
    fireEvent.click(screen.getByRole('button', { name: 'JSON' }));

    fireEvent.change(screen.getByLabelText('Lesson body JSON'), {
      target: { value: '{ "blocks": [' },
    });

    expect(screen.getByText(/Lesson body must be valid JSON/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'JSON' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Visual' }).getAttribute('aria-pressed')).toBe(
      'false',
    );
    expect(screen.queryByTestId('misconceptions')).toBeNull();
  });

  it('opens quiz items in the visual checkpoint editor even when lesson mode defaults to block', async () => {
    await openProblemItem();
    fireEvent.change(screen.getByLabelText('Kind'), { target: { value: 'quiz' } });

    expect(screen.getByRole('button', { name: 'Visual' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(screen.queryByLabelText('Lesson body JSON')).toBeNull();
  });

  it('flags ids the catalog does not know under the id fields', async () => {
    await openProblemItem();
    expect(screen.getByTestId('misconceptions')).toBeTruthy();
    expect(screen.queryByText(/unknown id/)).toBeNull();

    fireEvent.change(screen.getByLabelText(/Prereqs/), { target: { value: 'problem-a, nope' } });
    expect(screen.getByText('unknown id: nope')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Problem ID'), { target: { value: 'ghost' } });
    expect(screen.getByText('unknown id: ghost')).toBeTruthy();
    expect(screen.getByText(/Quiz questions below save on their own/)).toBeTruthy();
  });

  it('toasts a rejected lesson body instead of only banners it', async () => {
    await openProblemItem();
    fireEvent.change(screen.getByLabelText('Kind'), { target: { value: 'reading' } });
    fireEvent.click(screen.getByRole('button', { name: 'JSON' }));
    fireEvent.change(screen.getByLabelText('Lesson body JSON'), {
      target: { value: '{ "blocks": [' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    // Every HTTP failure is audible; a body the console rejects itself used to
    // be the one save outcome with no toast at all.
    await waitFor(() =>
      expect(
        within(screen.getByRole('status')).getByText(/Lesson body must be valid JSON/),
      ).toBeTruthy(),
    );
    expect(updateItem).not.toHaveBeenCalled();
  });

  it('clears a problem link with an explicit empty id', async () => {
    await openProblemItem();

    fireEvent.change(screen.getByLabelText('Problem ID'), { target: { value: '  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    // The handler treats '' as the clear; a null skips that branch entirely and
    // the old link survives a save that reported success.
    await waitFor(() =>
      expect(updateItem).toHaveBeenCalledWith(
        'problem-a',
        expect.objectContaining({ problemId: '' }),
      ),
    );
  });

  it('refuses a keyboard save while an animation row has a blank id', async () => {
    vi.mocked(pullAdminContentProblem).mockResolvedValue({
      ...problem,
      animations: [{ animationId: '', isDefault: true, sortOrder: 0 }],
    });
    await openProblemItem();
    fireEvent.change(screen.getByDisplayValue('Problem Detail A'), {
      target: { value: 'Problem Detail Edited' },
    });

    fireEvent.keyDown(window, { key: 's', metaKey: true });

    // The Save button greys out, but ⌘S routes past it straight into the model,
    // where a blank id used to be posted as-is.
    await waitFor(() =>
      expect(
        within(screen.getByRole('status')).getByText(/Every animation variant needs an ID/),
      ).toBeTruthy(),
    );
    expect(updateProblem).not.toHaveBeenCalled();
  });

  it('refuses a keyboard save while the product source URL is malformed', async () => {
    await openProblemItem();
    fireEvent.change(screen.getByRole('textbox', { name: /Product source URL/ }), {
      target: { value: 'incomplete source link' },
    });

    fireEvent.keyDown(window, { key: 's', metaKey: true });

    await waitFor(() =>
      expect(
        within(screen.getByRole('status')).getByText(
          'Enter a full HTTP or HTTPS URL without credentials.',
        ),
      ).toBeTruthy(),
    );
    expect(updateProblem).not.toHaveBeenCalled();
  });

  it('marks the item editor dirty as soon as a field changes', async () => {
    await openProblemItem();
    expect(screen.queryByText('Unsaved changes')).toBeNull();

    fireEvent.change(screen.getByDisplayValue('Catalog Item A'), {
      target: { value: 'Catalog Item Edited' },
    });

    expect(screen.getAllByText('Unsaved changes').length).toBeGreaterThan(0);
  });

  it('remounts the visual lesson editor when a revision is restored', async () => {
    vi.mocked(pullAdminContentItemRevisions).mockResolvedValue([
      {
        id: 1,
        itemId: 'problem-a',
        contentVersion: '3',
        action: 'updated',
        snapshot: { lesson_body: { blocks: [{ kind: 'prose', text: 'restored body' }] } },
        createdAt: '2026-01-01T00:00:00Z',
      },
    ]);
    await openProblemItem();
    fireEvent.change(screen.getByLabelText('Kind'), { target: { value: 'reading' } });
    fireEvent.click(screen.getByRole('button', { name: 'Visual' }));
    expect(screen.getByTestId('lesson-seed').textContent).toBe('');

    fireEvent.click(await screen.findByRole('button', { name: /Load this version/ }));
    // Switching Kind already made the draft dirty, so the restore is guarded.
    await confirmDiscard();

    await waitFor(() =>
      expect(screen.getByTestId('lesson-seed').textContent).toContain('restored body'),
    );
  });

  it('asks before a revision replaces unsaved edits', async () => {
    vi.mocked(pullAdminContentItemRevisions).mockResolvedValue([
      {
        id: 1,
        itemId: 'problem-a',
        contentVersion: '3',
        action: 'updated',
        snapshot: { title: 'Older Catalog Title' },
        createdAt: '2026-01-01T00:00:00Z',
      },
    ]);
    await openProblemItem();
    fireEvent.change(screen.getByDisplayValue('Catalog Item A'), {
      target: { value: 'Unsaved Catalog Item' },
    });

    fireEvent.click(await screen.findByRole('button', { name: /Load this version/ }));
    await cancelDiscard();

    expect(screen.getByDisplayValue('Unsaved Catalog Item')).toBeTruthy();
    expect(confirm).not.toHaveBeenCalled();
  });

  it('offers drafts to the lesson problem picker, labelled, but never archived items', async () => {
    vi.mocked(pullAdminContentCatalog).mockResolvedValue([
      {
        ...course,
        topics: [
          {
            ...course.topics![0]!,
            items: [
              { ...item, published: true },
              { ...item, id: 'archived-item', title: 'Archived Item', archived: true },
              { ...item, id: 'draft-item', title: 'Draft Item', published: false },
            ],
          },
        ],
      },
    ]);
    await openProblemItem();

    fireEvent.change(screen.getByLabelText('Kind'), { target: { value: 'reading' } });
    fireEvent.click(screen.getByRole('button', { name: 'Visual' }));

    // Every item in a course being authored is a draft, so hiding them emptied
    // the picker exactly when it is needed. Archived items stay out for good.
    expect(screen.getByTestId('lesson-problems').textContent).toContain('problem-a=Catalog Item A');
    expect(screen.getByTestId('lesson-problems').textContent).toContain(
      'draft-item=Draft Item (draft)',
    );
    expect(screen.getByTestId('lesson-problems').textContent).not.toContain('archived-item');
  });

  it('reports a failed atomic problem item create', async () => {
    vi.mocked(createItem).mockResolvedValueOnce({ ok: false, error: 'Item write failed' });
    render(
      <ToastProvider>
        <ContentModule />
      </ToastProvider>,
    );
    const courseButton = await screen.findByRole('button', { name: 'Course A' });
    fireEvent.click(within(courseButton.parentElement!).getAllByRole('button')[0]!);
    const topicButton = await screen.findByRole('button', { name: 'Topic A' });
    fireEvent.click(screen.getByTitle('Add item'));
    fireEvent.change(screen.getByPlaceholderText('Title'), { target: { value: 'Broken item' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() =>
      expect(createItem).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'broken-item',
          problemId: 'broken-item',
          createProblem: true,
        }),
      ),
    );
    expect(createProblem).not.toHaveBeenCalled();
    expect(deleteProblem).not.toHaveBeenCalled();
    expect(topicButton).toBeTruthy();
    // The mock records the call before React paints the banner and toast.
    expect((await screen.findAllByText('Item write failed')).length).toBeGreaterThan(0);
  });

  it('keeps the linked problem draft when only the item half is saved', async () => {
    await openProblemItem();
    fireEvent.change(screen.getByDisplayValue('Catalog Item A'), {
      target: { value: 'Catalog Item Edited' },
    });
    fireEvent.change(screen.getByDisplayValue('Problem Detail A'), {
      target: { value: 'Problem Detail Edited' },
    });

    // The two editors have independent Save buttons; the item's own refresh
    // used to re-seed both drafts and silently throw this half away.
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updateItem).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByDisplayValue('Problem Detail Edited')).toBeTruthy());
    expect(screen.getAllByText('Unsaved changes').length).toBeGreaterThan(0);
  });

  it('reads a NULL curriculum role as core instead of an unsaveable blank', async () => {
    // Go marshals the column as a plain string, so a NULL arrives as ''.
    vi.mocked(pullAdminContentCatalog).mockResolvedValue([
      {
        ...course,
        topics: [
          {
            ...course.topics![0]!,
            items: [{ ...item, curriculumRole: '' } as unknown as ApiContentItem],
          },
        ],
      },
    ]);
    await openProblemItem();

    expect((screen.getByLabelText('Curriculum role') as HTMLSelectElement).value).toBe('core');

    // Reading '' as 'core' leaves the draft pristine, so Save only opens once
    // some other edit lands — the role still has to ride along with it.
    fireEvent.change(screen.getByDisplayValue('Catalog Item A'), {
      target: { value: 'Catalog Item Edited' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(updateItem).toHaveBeenCalledWith(
        'problem-a',
        expect.objectContaining({ curriculumRole: 'core' }),
      ),
    );
  });

  it('refuses to write a no-op save over a pristine item or its linked problem', async () => {
    await openProblemItem();

    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Save problem' }) as HTMLButtonElement).disabled,
    ).toBe(true);

    fireEvent.change(screen.getByDisplayValue('Catalog Item A'), {
      target: { value: 'Catalog Item Edited' },
    });

    // Only the half that was edited opens: the two editors save independently.
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(
      false,
    );
    expect(
      (screen.getByRole('button', { name: 'Save problem' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('gates the course and topic editors behind a real edit too', async () => {
    render(
      <ToastProvider>
        <ContentModule />
      </ToastProvider>,
    );
    const courseButton = await screen.findByRole('button', { name: 'Course A' });
    fireEvent.click(within(courseButton.parentElement!).getAllByRole('button')[0]!);
    fireEvent.click(courseButton);

    await screen.findByText('Course · course-a');
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByText('Unsaved changes')).toBeNull();

    fireEvent.change(screen.getByDisplayValue('Course A'), { target: { value: 'Course Edited' } });
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(
      false,
    );
    expect(screen.getByText('Unsaved changes')).toBeTruthy();

    fireEvent.change(screen.getByDisplayValue('Course Edited'), { target: { value: '   ' } });
    expect(screen.getByRole('alert').textContent).toContain('Title is required.');
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.keyDown(window, { key: 's', metaKey: true });
    expect(updateCourse).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Course Edited' } });

    fireEvent.click(await screen.findByRole('button', { name: 'Topic A' }));
    await confirmDiscard();

    await screen.findByText('Topic · topic-a');
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('expands the topic a new item was created under', async () => {
    render(
      <ToastProvider>
        <ContentModule />
      </ToastProvider>,
    );
    const courseButton = await screen.findByRole('button', { name: 'Course A' });
    fireEvent.click(within(courseButton.parentElement!).getAllByRole('button')[0]!);
    await screen.findByRole('button', { name: 'Topic A' });
    // Topic still collapsed: its items are not on screen.
    expect(screen.queryByRole('button', { name: /Catalog Item A/ })).toBeNull();

    fireEvent.click(screen.getByTitle('Add item'));
    fireEvent.change(screen.getByPlaceholderText('Title'), { target: { value: 'New Item' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => expect(createItem).toHaveBeenCalled());
    expect(await catalogItemButton('Catalog Item A')).toBeTruthy();
  });

  it('sends the completion contract defaults with an inline item create', async () => {
    render(
      <ToastProvider>
        <ContentModule />
      </ToastProvider>,
    );
    const courseButton = await screen.findByRole('button', { name: 'Course A' });
    fireEvent.click(within(courseButton.parentElement!).getAllByRole('button')[0]!);
    await screen.findByRole('button', { name: 'Topic A' });
    fireEvent.click(screen.getByTitle('Add item'));
    fireEvent.change(screen.getByPlaceholderText('Title'), { target: { value: 'New Item' } });

    // A real <form>, so Enter in a field is a create — not a mouse-only path.
    fireEvent.submit(screen.getByPlaceholderText('Title').closest('form')!);

    await waitFor(() =>
      expect(createItem).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'new-item',
          kind: 'problem',
          createProblem: true,
          curriculumRole: 'core',
          requiredForCompletion: true,
          contentVersion: '1',
        }),
      ),
    );
  });

  it('clears a problem extra blob with an explicit null', async () => {
    vi.mocked(pullAdminContentProblem).mockResolvedValue({ ...problem, extra: { wires: [] } });
    await openProblemItem();
    const extra = await screen.findByLabelText('Extra JSON');
    expect((extra as HTMLTextAreaElement).value).toContain('wires');

    fireEvent.change(extra, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save problem' }));

    // Omitting the key means "leave the column alone", so an emptied editor has
    // to say null or the clear is a no-op that reports success.
    await waitFor(() =>
      expect(updateProblem).toHaveBeenCalledWith(
        'problem-a',
        expect.objectContaining({ extra: null }),
      ),
    );
  });

  it('steps a move over an archived sibling the operator cannot see', async () => {
    const archived = {
      ...item,
      id: 'problem-b',
      title: 'Archived B',
      archived: true,
      sortOrder: 1,
    };
    const visible = { ...item, id: 'problem-c', title: 'Catalog Item C', sortOrder: 2 };
    vi.mocked(pullAdminContentCatalog).mockResolvedValue([
      {
        ...course,
        topics: [{ ...course.topics![0]!, items: [{ ...item, sortOrder: 0 }, archived, visible] }],
      },
    ]);
    await openProblemItem();
    fireEvent.click(screen.getByRole('button', { name: /^Filters/ }));
    fireEvent.click(screen.getByLabelText('Show archived'));

    fireEvent.click(screen.getAllByTitle('Move down')[0]!);

    // One swap only trades places with the hidden row, so the tree never moves
    // and the toast lies. Two land the item past the next visible sibling.
    await waitFor(() => expect(reorderItem).toHaveBeenCalledTimes(2));
    expect(reorderItem).toHaveBeenCalledWith('problem-a', 1);
  });

  it('re-reads the tree when the second swap of a multi-step move fails', async () => {
    const archived = {
      ...item,
      id: 'problem-b',
      title: 'Archived B',
      archived: true,
      sortOrder: 1,
    };
    const visible = { ...item, id: 'problem-c', title: 'Catalog Item C', sortOrder: 2 };
    vi.mocked(pullAdminContentCatalog).mockResolvedValue([
      {
        ...course,
        topics: [{ ...course.topics![0]!, items: [{ ...item, sortOrder: 0 }, archived, visible] }],
      },
    ]);
    await openProblemItem();
    fireEvent.click(screen.getByRole('button', { name: /^Filters/ }));
    fireEvent.click(screen.getByLabelText('Show archived'));
    const pulls = vi.mocked(pullAdminContentCatalog).mock.calls.length;
    vi.mocked(reorderItem)
      .mockResolvedValueOnce({ ok: true, data: item })
      .mockResolvedValueOnce({ ok: false, error: 'conflict' });

    fireEvent.click(screen.getAllByTitle('Move down')[0]!);

    // The first swap landed, so the tree on screen is no longer the stored order.
    await waitFor(() => expect(reorderItem).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(vi.mocked(pullAdminContentCatalog).mock.calls.length).toBeGreaterThan(pulls),
    );
  });

  it('asks before archiving a linked problem', async () => {
    await openProblemItem();

    fireEvent.click(screen.getByRole('button', { name: 'Archive problem' }));
    expect(archiveProblem).not.toHaveBeenCalled();
    const dialog = await screen.findByRole('dialog', { name: 'Archive this problem?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Archive problem' }));

    await waitFor(() => expect(archiveProblem).toHaveBeenCalledWith('problem-a'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('refreshes the sibling console channels in the same tab', async () => {
    const onRefresh = vi.fn();
    window.addEventListener('linear-pad-admin-catalog-refresh', onRefresh);
    try {
      await openProblemItem();
      fireEvent.change(screen.getByDisplayValue('Catalog Item A'), {
        target: { value: 'Catalog Item Edited' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));

      // BroadcastChannel never delivers to the context that posted, so the
      // Create panel and Course health only hear this event.
      await waitFor(() => expect(onRefresh).toHaveBeenCalled());
    } finally {
      window.removeEventListener('linear-pad-admin-catalog-refresh', onRefresh);
    }
  });

  it('asks before another catalog row throws away a half-written quiz question', async () => {
    await openProblemItem();
    quizForm.dirty = true;

    fireEvent.click(screen.getByRole('button', { name: 'Course A' }));

    // The quiz form's own guards cover its buttons; selecting another row is the
    // path that unmounts it outright, and it used to prompt for nothing.
    await cancelDiscard();
    expect(screen.getByText('Item · problem · problem-a')).toBeTruthy();
  });

  it('blocks Save and Publish while a quiz question is still being edited', async () => {
    await openProblemItem();
    quizForm.dirty = true;

    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    expect(publishItem).not.toHaveBeenCalled();
    expect(
      screen.getAllByText('Save item and linked problem changes before changing publish status.')
        .length,
    ).toBeGreaterThan(0);

    fireEvent.change(screen.getByDisplayValue('Catalog Item A'), {
      target: { value: 'Catalog Item Edited' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(updateItem).not.toHaveBeenCalled();
    expect(
      screen.getAllByText('Save or discard the open quiz question before saving.').length,
    ).toBeGreaterThan(0);
  });

  it('pulls the catalog once per save instead of racing itself', async () => {
    await openProblemItem();
    expect(pullAdminContentCatalog).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByDisplayValue('Catalog Item A'), {
      target: { value: 'Catalog Item Edited' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    // `refreshAdminCatalog` dispatches to this tab too, so the model used to
    // hear its own event and fetch the whole tree a second time.
    await waitFor(() => expect(updateItem).toHaveBeenCalled());
    await waitFor(() => expect(pullAdminContentCatalog).toHaveBeenCalledTimes(2));
  });

  it('shares each catalog pull with the sibling Create panel', async () => {
    // The Catalog tab mounts both; each used to fetch the whole tree on mount
    // and again on every save's refresh event.
    await openProblemItem(<ContentCreatePanel />);
    expect(pullAdminContentCatalog).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByDisplayValue('Catalog Item A'), {
      target: { value: 'Catalog Item Edited' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updateItem).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByText('Loading courses…')).toBeNull());
    await waitFor(() => expect(screen.queryByText('Loading catalog…')).toBeNull());
    expect(pullAdminContentCatalog).toHaveBeenCalledTimes(2);
  });

  it('leaves a reading without the difficulty it was created without', async () => {
    // `defaultItemInput` creates non-problem items with a NULL difficulty, which
    // Go marshals as ''. Seeding 'Medium' wrote one back on the first save.
    const reading = {
      ...item,
      id: 'reading-a',
      kind: 'reading',
      title: 'Reading A',
      difficulty: '',
    };
    vi.mocked(pullAdminContentCatalog).mockResolvedValue([
      { ...course, topics: [{ ...course.topics![0]!, items: [reading as ApiContentItem] }] },
    ]);
    // AdminContentItems (the tree above) never carries lesson_body; the editor
    // gates Save on this per-item read succeeding. See audit item 198.
    vi.mocked(pullAdminContentItem).mockResolvedValue(reading as ApiContentItem);
    render(
      <ToastProvider>
        <ContentModule />
      </ToastProvider>,
    );
    const courseButton = await screen.findByRole('button', { name: 'Course A' });
    fireEvent.click(within(courseButton.parentElement!).getAllByRole('button')[0]!);
    const topicButton = await screen.findByRole('button', { name: 'Topic A' });
    fireEvent.click(within(topicButton.parentElement!).getAllByRole('button')[0]!);
    fireEvent.click(await catalogItemButton('Reading A'));

    expect((await screen.findByLabelText('Difficulty')) as HTMLSelectElement).toHaveProperty(
      'value',
      '',
    );

    fireEvent.change(screen.getByDisplayValue('Reading A'), {
      target: { value: 'Reading Edited' },
    });
    // Save stays disabled until the lesson-body read above resolves (audit
    // item 198); wait for it rather than racing a click against a disabled
    // button.
    await waitFor(() =>
      expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(
        false,
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(updateItem).toHaveBeenCalledWith(
        'reading-a',
        expect.objectContaining({ difficulty: null }),
      ),
    );
  });

  it('does not invite a new course over a catalog that failed to load', async () => {
    vi.mocked(pullAdminContentCatalog).mockResolvedValue(null);
    render(
      <ToastProvider>
        <ContentModule />
      </ToastProvider>,
    );

    // The gate already established the session, so naming sign-in as the cause
    // sends the operator after the one thing that cannot be wrong here.
    expect(
      await screen.findByText('Could not load the catalog. Use Refresh to retry.'),
    ).toBeTruthy();
    expect(screen.getByText(/Catalog unavailable/)).toBeTruthy();
    expect(screen.queryByText(/No courses yet/)).toBeNull();
  });

  it('says the catalog is empty instead of rendering a blank tree', async () => {
    vi.mocked(pullAdminContentCatalog).mockResolvedValue([]);
    render(
      <ToastProvider>
        <ContentModule />
      </ToastProvider>,
    );

    expect(await screen.findByText(/No courses yet/)).toBeTruthy();
  });
});
