/**
 * @vitest-environment happy-dom
 *
 * `useContentAdminModel` is the largest single unit in the app (1122 lines) and
 * had no test at all. It is not a fetch layer — the API functions already live
 * in `@linearbits/shared` and the pure selection helpers in `./contentSelection`
 * — so what is worth pinning here is the orchestration nothing else covers:
 * what a failed catalog pull tells the operator, that a same-tab refresh does
 * not double-pull after our own write, and that `visibleCourses` prunes
 * archived rows rather than merely hiding the top level.
 */
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const pullAdminContentCatalog = vi.fn();
const pullAdminContentItem = vi.fn();
const pullAdminContentProblem = vi.fn();
const updateItem = vi.fn();
const reorderItem = vi.fn();
const publishItem = vi.fn();
const createItem = vi.fn();
const updateProblem = vi.fn();
const permissions = vi.hoisted(() => ({ create: true, edit: true, delete: true }));
const toast = vi.hoisted(() => vi.fn());

vi.mock('@linearbits/shared/api/contentApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/contentApi')>(
    '@linearbits/shared/api/contentApi',
  )),
  pullAdminContentCatalog: () => pullAdminContentCatalog(),
  pullAdminContentProblem: (id: string) => pullAdminContentProblem(id),
  pullAdminContentItem: (id: string) => pullAdminContentItem(id),
  pullAdminContentItemRevisions: vi.fn(async () => []),
  updateItem: (id: string, input: unknown) => updateItem(id, input),
  reorderItem: (...args: unknown[]) => reorderItem(...args),
  publishItem: (...args: unknown[]) => publishItem(...args),
  createItem: (body: unknown) => createItem(body),
  updateProblem: (id: string, input: unknown) => updateProblem(id, input),
}));

vi.mock('@admin/shell/useAdminPermission', () => ({
  useAdminPermission: (_moduleId: string, action: string) =>
    permissions[action as 'create' | 'edit' | 'delete'],
}));

vi.mock('@admin/shell/ToastProvider', () => ({
  useToast: () => ({ toast }),
}));

import { useContentAdminModel } from './useContentAdminModel';

function course(id: string, archived = false, topics: unknown[] = []) {
  return { id, title: id, slug: id, archived, topics };
}

function readingItem(id: string) {
  return { id, kind: 'reading', title: id, lessonBody: undefined } as unknown as Parameters<
    ReturnType<typeof useContentAdminModel>['requestSelectItem']
  >[2];
}

describe('useContentAdminModel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    permissions.create = true;
    permissions.edit = true;
    permissions.delete = true;
    pullAdminContentCatalog.mockResolvedValue([course('arrays'), course('legacy', true)]);
    pullAdminContentItem.mockResolvedValue(null);
    pullAdminContentProblem.mockResolvedValue(null);
    updateItem.mockResolvedValue({ ok: true });
  });

  it('guards catalog mutations in the model for view-only access', async () => {
    permissions.create = false;
    permissions.edit = false;
    permissions.delete = false;
    const c = course('arrays');
    const topic = { id: 'topic-1', title: 'Topic', archived: false, items: [] };
    const item = { id: 'item-1', kind: 'problem', title: 'Item' } as Parameters<
      ReturnType<typeof useContentAdminModel>['requestSelectItem']
    >[2];
    const { result } = renderHook(() => useContentAdminModel());
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      await result.current.requestSelectItem(c as never, topic as never, item);
    });

    act(() => {
      result.current.addCourse();
      result.current.addTopic(c as never);
      result.current.addItem(c as never, topic as never);
      result.current.moveItem(c as never, topic as never, item, 1);
      result.current.hardDelete();
    });
    await act(async () => {
      expect(await result.current.saveItem()).toBe(false);
      await result.current.togglePublished();
    });

    expect(result.current.createDraft).toBeNull();
    expect(result.current.pendingDelete).toBeNull();
    expect(updateItem).not.toHaveBeenCalled();
    expect(reorderItem).not.toHaveBeenCalled();
    expect(publishItem).not.toHaveBeenCalled();
  });

  it('exposes the pulled catalog once loading settles', async () => {
    const { result } = renderHook(() => useContentAdminModel());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.courses.map((c) => c.id)).toEqual(['arrays', 'legacy']);
    expect(result.current.error).toBeNull();
  });

  it('names what happened when the catalog pull comes back empty', async () => {
    // `pullAdminContentCatalog` collapses a network failure and a 403 into the
    // same null, so the message must not guess at a cause — and it must land in
    // BOTH error slots or the tree renders blank with no explanation.
    pullAdminContentCatalog.mockResolvedValue(null);
    const { result } = renderHook(() => useContentAdminModel());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.courses).toEqual([]);
    expect(result.current.error).toMatch(/Could not load the catalog/i);
    expect(result.current.catalogError).toMatch(/Could not load the catalog/i);
  });

  it('drops archived courses from visibleCourses when archived are hidden', async () => {
    const { result } = renderHook(() => useContentAdminModel());
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.showArchived).toBe(true);
    expect(result.current.visibleCourses.map((c) => c.id)).toEqual(['arrays', 'legacy']);

    act(() => result.current.setShowArchived(false));
    expect(result.current.visibleCourses.map((c) => c.id)).toEqual(['arrays']);
  });

  it('hides archived unplaced items with the rest of the archived catalog', async () => {
    pullAdminContentCatalog.mockResolvedValue([
      {
        ...course('arrays'),
        unplacedItems: [
          { id: 'active', archived: false },
          { id: 'archived', archived: true },
        ],
      },
    ]);
    const { result } = renderHook(() => useContentAdminModel());
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.setShowArchived(false));
    expect(result.current.visibleCourses[0]!.unplacedItems?.map((item) => item.id)).toEqual([
      'active',
    ]);
  });

  it('repairs a mismatched item only when a topic from its declared course is chosen', async () => {
    const topic = { id: 'topic-1', title: 'Topic', archived: false, items: [] };
    const item = {
      id: 'misplaced',
      courseId: 'arrays',
      topicId: 'other-topic',
      kind: 'problem',
      title: 'Misplaced',
    } as Parameters<ReturnType<typeof useContentAdminModel>['requestSelectItem']>[2];
    const c = { ...course('arrays', false, [topic]), unplacedItems: [item] };
    pullAdminContentCatalog.mockResolvedValue([c]);
    const { result } = renderHook(() => useContentAdminModel());
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.requestSelectItem(c as never, null, item));
    await waitFor(() => expect(result.current.selection?.kind).toBe('item'));

    await act(async () => {
      expect(await result.current.saveItem({ refresh: false })).toBe(false);
    });
    expect(updateItem).not.toHaveBeenCalled();
    expect(result.current.error).toMatch(/Choose a topic in this course/);

    act(() => result.current.setItemDraft({ ...result.current.itemDraft, topicId: topic.id }));
    await act(async () => {
      expect(await result.current.saveItem({ refresh: false })).toBe(true);
    });
    expect(updateItem).toHaveBeenCalledWith(
      'misplaced',
      expect.objectContaining({ courseId: 'arrays', topicId: 'topic-1' }),
    );

    pullAdminContentCatalog.mockResolvedValue([
      { ...c, unplacedItems: [], topics: [{ ...topic, items: [{ ...item, topicId: topic.id }] }] },
    ]);
    await act(async () => {
      await result.current.refreshCatalog();
    });
    expect(result.current.selection).toMatchObject({
      kind: 'item',
      topic: { id: 'topic-1' },
      item: { id: 'misplaced' },
    });
  });

  it('preserves an intentionally topicless item when saving it', async () => {
    const item = {
      id: 'standalone',
      courseId: 'arrays',
      topicId: '',
      kind: 'problem',
      title: 'Standalone',
    } as Parameters<ReturnType<typeof useContentAdminModel>['requestSelectItem']>[2];
    const c = { ...course('arrays'), unplacedItems: [item] };
    pullAdminContentCatalog.mockResolvedValue([c]);
    const { result } = renderHook(() => useContentAdminModel());
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.requestSelectItem(c as never, null, item));
    await waitFor(() => expect(result.current.selection?.kind).toBe('item'));

    await act(async () => {
      expect(await result.current.saveItem({ refresh: false })).toBe(true);
    });
    expect(updateItem).toHaveBeenCalledWith(
      'standalone',
      expect.objectContaining({ courseId: 'arrays' }),
    );
    expect(updateItem.mock.calls[0]?.[1]).not.toHaveProperty('topicId');
  });

  it('reloads once on a foreign catalog-refresh event', async () => {
    const { result } = renderHook(() => useContentAdminModel());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(pullAdminContentCatalog).toHaveBeenCalledTimes(1);

    await act(async () => {
      window.dispatchEvent(new Event('linear-pad-admin-catalog-refresh'));
    });

    // One extra pull, not two: our own writes already reload inside `afterMutate`,
    // and the guard is what stops every save pulling the 380-problem tree twice.
    await waitFor(() => expect(pullAdminContentCatalog).toHaveBeenCalledTimes(2));
  });

  // Learn infra flaw audit item 198: AdminContentItems (the tree) omits
  // lesson_body, so a reading/quiz item must not be saveable until a per-item
  // read fills in the real body — otherwise the tree's own missing field looks
  // like "no lesson yet" and a save overwrites real stored content.
  it('duplicates a saved reading item as a draft under the next free -copy id', async () => {
    const item = readingItem('lesson-1');
    const topic = {
      id: 'topic-1',
      title: 'Topic',
      archived: false,
      items: [item, readingItem('lesson-1-copy')],
    };
    const c = course('arrays', false, [topic]);
    pullAdminContentCatalog.mockResolvedValue([c]);
    pullAdminContentItem.mockResolvedValue({
      id: 'lesson-1',
      kind: 'reading',
      lessonBody: { blocks: [{ kind: 'prose', text: 'hello' }] },
    });
    createItem
      .mockResolvedValueOnce({
        ok: false,
        status: 409,
        error: 'an item with this id already exists',
      })
      .mockResolvedValueOnce({ ok: true, data: { id: 'lesson-1-copy-3' } });

    const { result } = renderHook(() => useContentAdminModel());
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      await result.current.requestSelectItem(c as never, topic as never, item);
    });
    await waitFor(() => expect(result.current.itemBodyBlocked).toBe(false));

    await act(async () => {
      await result.current.duplicateItem();
    });

    expect(createItem).toHaveBeenCalledTimes(2);
    const [first, second] = createItem.mock.calls.map(([body]) => body as Record<string, unknown>);
    expect(first).toMatchObject({
      id: 'lesson-1-copy-2',
      courseId: 'arrays',
      topicId: 'topic-1',
      kind: 'reading',
      title: 'lesson-1 (copy)',
      sortOrder: 2,
      lessonBody: { blocks: [{ kind: 'prose', text: 'hello' }] },
    });
    expect(first).not.toHaveProperty('published');
    expect(second?.id).toBe('lesson-1-copy-3');
  });

  it('refuses to duplicate without the create permission or with unsaved edits', async () => {
    const item = readingItem('lesson-1');
    const topic = { id: 'topic-1', title: 'Topic', archived: false, items: [item] };
    const c = course('arrays', false, [topic]);
    pullAdminContentCatalog.mockResolvedValue([c]);
    pullAdminContentItem.mockResolvedValue({
      id: 'lesson-1',
      kind: 'reading',
      lessonBody: { blocks: [{ kind: 'prose', text: 'hello' }] },
    });
    const { result } = renderHook(() => useContentAdminModel());
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      await result.current.requestSelectItem(c as never, topic as never, item);
    });
    await waitFor(() => expect(result.current.itemBodyBlocked).toBe(false));
    act(() => result.current.setItemDraft((d) => ({ ...d, title: 'edited' })));
    await act(async () => {
      await result.current.duplicateItem();
    });
    expect(createItem).not.toHaveBeenCalled();
  });

  it('blocks a reading item Save until its lesson body read succeeds, then loads the real body', async () => {
    const c = course('arrays');
    const topic = { id: 'topic-1', title: 'Topic', archived: false, items: [] };
    const item = readingItem('lesson-1');
    let resolveRead!: (value: unknown) => void;
    pullAdminContentItem.mockReturnValue(
      new Promise((resolve) => {
        resolveRead = resolve;
      }),
    );

    const { result } = renderHook(() => useContentAdminModel());
    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => {
      void result.current.requestSelectItem(c as never, topic as never, item);
    });
    await waitFor(() => expect(result.current.selection?.kind).toBe('item'));
    expect(result.current.itemBodyBlocked).toBe(true);
    await act(async () => {
      expect(await result.current.saveItem()).toBe(false);
    });

    await act(async () => {
      resolveRead({ id: 'lesson-1', kind: 'reading', lessonBody: { blocks: [{ kind: 'prose' }] } });
    });

    await waitFor(() => expect(result.current.itemBodyBlocked).toBe(false));
    expect(result.current.itemDraft.lessonBody).toContain('"blocks"');
  });

  it('keeps a reading item Save blocked and surfaces an error when the lesson body read fails', async () => {
    const c = course('arrays');
    const topic = { id: 'topic-1', title: 'Topic', archived: false, items: [] };
    const item = readingItem('lesson-2');
    pullAdminContentItem.mockResolvedValue(null);

    const { result } = renderHook(() => useContentAdminModel());
    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => {
      result.current.requestSelectItem(c as never, topic as never, item);
    });

    await waitFor(() => expect(result.current.error).toMatch(/lesson body/i));
    expect(result.current.itemBodyBlocked).toBe(true);
    await act(async () => {
      expect(await result.current.saveItem()).toBe(false);
    });
  });

  it('refuses to save a blank reading body once the stored lesson has loaded', async () => {
    const topic = { id: 'topic-1', title: 'Topic', archived: false, items: [] };
    const c = course('arrays', false, [topic]);
    const item = readingItem('lesson-3');
    pullAdminContentItem.mockResolvedValue({
      id: 'lesson-3',
      kind: 'reading',
      lessonBody: { blocks: [{ kind: 'prose' }] },
    });

    const { result } = renderHook(() => useContentAdminModel());
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => {
      void result.current.requestSelectItem(c as never, topic as never, item);
    });
    await waitFor(() => expect(result.current.itemBodyBlocked).toBe(false));

    act(() => {
      result.current.setItemDraft({ ...result.current.itemDraft, lessonBody: '   ' });
    });
    await act(async () => {
      expect(await result.current.saveItem()).toBe(false);
    });
    expect(result.current.error).toMatch(/cannot be empty/i);
  });

  it('saves a legacy checkpoint at the fixed 100% pass mark', async () => {
    const topic = { id: 'topic-1', title: 'Topic', archived: false, items: [] };
    const c = course('arrays', false, [topic]);
    const item = {
      id: 'checkpoint-1',
      kind: 'quiz',
      title: 'Checkpoint',
      passPct: 85,
    } as Parameters<ReturnType<typeof useContentAdminModel>['requestSelectItem']>[2];
    pullAdminContentItem.mockResolvedValue({
      ...item,
      lessonBody: {
        questions: [
          {
            id: 'q1',
            prompt: 'Which one?',
            choices: [
              { label: 'A', isCorrect: true },
              { label: 'B', isCorrect: false },
            ],
          },
        ],
      },
    });

    const { result } = renderHook(() => useContentAdminModel());
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => {
      result.current.requestSelectItem(c as never, topic as never, item);
    });
    await waitFor(() => expect(result.current.itemBodyBlocked).toBe(false));

    await act(async () => {
      expect(await result.current.saveItem({ refresh: false })).toBe(true);
    });
    expect(updateItem).toHaveBeenCalledWith(
      'checkpoint-1',
      expect.objectContaining({ passPct: 100 }),
    );
  });

  it('rehydrates the open row when Refresh reloads the catalog', async () => {
    const first = course('arrays');
    pullAdminContentCatalog.mockResolvedValue([first]);
    const { result } = renderHook(() => useContentAdminModel());
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => {
      result.current.requestSelectCourse(first as never);
    });
    expect(result.current.selection?.kind).toBe('course');

    pullAdminContentCatalog.mockResolvedValue([{ ...first, title: 'Arrays II' }]);
    await act(async () => {
      await result.current.refreshCatalog();
    });
    expect(result.current.selection).toMatchObject({
      kind: 'course',
      course: { title: 'Arrays II' },
    });
  });

  it('keeps a row picked while the catalog reloads instead of restoring the old one', async () => {
    const arrays = course('arrays');
    const graphs = course('graphs');
    pullAdminContentCatalog.mockResolvedValue([arrays, graphs]);
    const { result } = renderHook(() => useContentAdminModel());
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => {
      result.current.requestSelectCourse(arrays as never);
    });

    let answer: (value: unknown) => void = () => undefined;
    pullAdminContentCatalog.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );
    let refreshed: Promise<void> = Promise.resolve();
    act(() => {
      refreshed = result.current.refreshCatalog();
    });
    act(() => {
      result.current.requestSelectCourse(graphs as never);
    });
    await act(async () => {
      answer([arrays, graphs]);
      await refreshed;
    });

    expect(result.current.selection).toMatchObject({ kind: 'course', course: { id: 'graphs' } });
  });

  it('re-reads a row picked mid-reload from the new tree, keeping what was typed into it', async () => {
    const arrays = course('arrays');
    const graphs = course('graphs');
    const trees = course('trees');
    pullAdminContentCatalog.mockResolvedValue([arrays, graphs, trees]);
    const { result } = renderHook(() => useContentAdminModel());
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => {
      result.current.requestSelectCourse(arrays as never);
    });

    const reloadPickingMidway = async (pick: unknown, next: unknown[], type?: string) => {
      let answer: (value: unknown) => void = () => undefined;
      pullAdminContentCatalog.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            answer = resolve;
          }),
      );
      let refreshed: Promise<void> = Promise.resolve();
      act(() => {
        refreshed = result.current.refreshCatalog();
      });
      act(() => {
        result.current.requestSelectCourse(pick as never);
      });
      if (type) act(() => result.current.setCourseDraft((d) => ({ ...d, title: type })));
      await act(async () => {
        answer(next);
        await refreshed;
      });
    };

    // A clean pick takes the new tree's row and re-seeds from it.
    const graphsII = { ...graphs, title: 'Graphs II' };
    await reloadPickingMidway(graphs, [arrays, graphsII, trees]);
    expect(result.current.selection).toMatchObject({ kind: 'course', course: graphsII });
    expect(result.current.courseDraft.title).toBe('Graphs II');

    // A pick already typed into keeps the typing but still drops the old row.
    const treesII = { ...trees, title: 'Trees II' };
    await reloadPickingMidway(trees, [arrays, graphsII, treesII], 'My trees');
    expect(result.current.selection).toMatchObject({ kind: 'course', course: treesII });
    expect(result.current.courseDraft.title).toBe('My trees');
  });

  it('leaves a row picked during a duplicate selected and says where the copy went', async () => {
    const item = readingItem('lesson-1');
    const topic = { id: 'topic-1', title: 'Topic', archived: false, items: [item] };
    const c = course('arrays', false, [topic]);
    pullAdminContentCatalog.mockResolvedValue([c]);
    pullAdminContentItem.mockResolvedValue({
      id: 'lesson-1',
      kind: 'reading',
      lessonBody: { blocks: [{ kind: 'prose', text: 'hello' }] },
    });
    const { result } = renderHook(() => useContentAdminModel());
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      await result.current.requestSelectItem(c as never, topic as never, item);
    });
    await waitFor(() => expect(result.current.itemBodyBlocked).toBe(false));

    let created: (value: unknown) => void = () => undefined;
    createItem.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          created = resolve;
        }),
    );
    let duplicating: Promise<void> = Promise.resolve();
    act(() => {
      duplicating = result.current.duplicateItem();
    });
    act(() => {
      result.current.requestSelectCourse(c as never);
    });
    act(() => result.current.setCourseDraft((d) => ({ ...d, title: 'Typed meanwhile' })));

    const copy = readingItem('lesson-1-copy');
    const next = course('arrays', false, [{ ...topic, items: [item, copy] }]);
    pullAdminContentCatalog.mockResolvedValue([next]);
    await act(async () => {
      created({ ok: true, data: { id: 'lesson-1-copy' } });
      await duplicating;
    });

    expect(result.current.selection).toMatchObject({ kind: 'course', course: next });
    expect(result.current.courseDraft.title).toBe('Typed meanwhile');
    expect(toast).toHaveBeenCalledWith(
      expect.stringMatching(/^Copy lesson-1-copy was created/),
      'info',
    );
  });

  it('does not mark the problem editor dirty when a same-problem reload fails', async () => {
    const c = course('arrays');
    const topic = { id: 'topic-1', title: 'Topic', archived: false, items: [] };
    const itemA = {
      id: 'item-a',
      kind: 'problem',
      title: 'A',
      problemId: 'p1',
    } as unknown as Parameters<ReturnType<typeof useContentAdminModel>['requestSelectItem']>[2];
    const itemB = {
      id: 'item-b',
      kind: 'problem',
      title: 'B',
      problemId: 'p1',
    } as unknown as Parameters<ReturnType<typeof useContentAdminModel>['requestSelectItem']>[2];
    pullAdminContentProblem.mockResolvedValueOnce({
      id: 'p1',
      title: 'P1',
      difficulty: 'Easy',
      solutions: [],
      animations: [],
    });

    const { result } = renderHook(() => useContentAdminModel());
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => {
      void result.current.requestSelectItem(c as never, topic as never, itemA);
    });
    await waitFor(() => expect(result.current.problemDetail?.id).toBe('p1'));
    expect(result.current.hasDirtyEdits).toBe(false);

    pullAdminContentProblem.mockResolvedValueOnce(null);
    act(() => {
      void result.current.requestSelectItem(c as never, topic as never, itemB);
    });
    await waitFor(() =>
      expect(String(result.current.error ?? '')).toMatch(/Could not reload linked problem/),
    );
    expect(result.current.problemDetail?.id).toBe('p1');
    expect(result.current.hasDirtyEdits).toBe(false);
  });
  it('keeps problem edits typed while a problem save is in flight', async () => {
    const c = course('arrays');
    const topic = { id: 'topic-1', title: 'Topic', archived: false, items: [] };
    const item = {
      id: 'item-a',
      kind: 'problem',
      title: 'A',
      problemId: 'p1',
    } as unknown as Parameters<ReturnType<typeof useContentAdminModel>['requestSelectItem']>[2];
    const stored = {
      id: 'p1',
      title: 'P1',
      difficulty: 'Easy',
      narrative: '',
      solutions: [],
      animations: [],
    };
    pullAdminContentProblem.mockResolvedValue(stored);
    let answer: (value: unknown) => void = () => undefined;
    updateProblem.mockImplementation(
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );

    const { result } = renderHook(() => useContentAdminModel());
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => {
      void result.current.requestSelectItem(c as never, topic as never, item);
    });
    await waitFor(() => expect(result.current.problemDetail?.id).toBe('p1'));
    act(() => result.current.setProblemDraft((d) => ({ ...d, title: 'P1 renamed' })));

    let saved: Promise<boolean> = Promise.resolve(false);
    act(() => {
      saved = result.current.saveProblem({ refresh: false });
    });
    act(() => result.current.setProblemDraft((d) => ({ ...d, narrative: 'typed while saving' })));
    await act(async () => {
      answer({ ok: true, data: { ...stored, title: 'P1 renamed' } });
      await saved;
    });

    expect(updateProblem).toHaveBeenCalledWith(
      'p1',
      expect.objectContaining({ title: 'P1 renamed', narrative: '' }),
    );
    expect(result.current.problemDraft.title).toBe('P1 renamed');
    expect(result.current.problemDraft.narrative).toBe('typed while saving');
    expect(result.current.problemDirty).toBe(true);
  });

  it('keeps item edits typed while an item save and its refresh are in flight', async () => {
    const item = {
      id: 'standalone',
      courseId: 'arrays',
      topicId: '',
      kind: 'problem',
      title: 'Standalone',
    } as Parameters<ReturnType<typeof useContentAdminModel>['requestSelectItem']>[2];
    const c = { ...course('arrays'), unplacedItems: [item] };
    pullAdminContentCatalog.mockResolvedValue([c]);
    let answer: (value: unknown) => void = () => undefined;
    updateItem.mockImplementation(
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );
    const { result } = renderHook(() => useContentAdminModel());
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.requestSelectItem(c as never, null, item));
    await waitFor(() => expect(result.current.selection?.kind).toBe('item'));
    act(() => result.current.setItemDraft((d) => ({ ...d, summary: 'Sent' })));

    let saved: Promise<boolean> = Promise.resolve(false);
    act(() => {
      saved = result.current.saveItem();
    });
    act(() => result.current.setItemDraft((d) => ({ ...d, title: 'Typed while saving' })));
    await act(async () => {
      answer({ ok: true });
      await saved;
    });

    expect(updateItem).toHaveBeenCalledWith(
      'standalone',
      expect.objectContaining({ title: 'Standalone', summary: 'Sent' }),
    );
    expect(result.current.itemDraft.title).toBe('Typed while saving');
    expect(result.current.itemDirty).toBe(true);
  });

  it('sends the loaded revision with a save and offers keep-mine on a 409', async () => {
    const item = {
      id: 'standalone',
      courseId: 'arrays',
      topicId: '',
      kind: 'problem',
      title: 'Standalone',
      updatedAt: '2026-11-03T10:00:00.000001Z',
    } as Parameters<ReturnType<typeof useContentAdminModel>['requestSelectItem']>[2];
    const c = { ...course('arrays'), unplacedItems: [item] };
    pullAdminContentCatalog.mockResolvedValue([c]);
    updateItem.mockResolvedValueOnce({ ok: false, status: 409, error: 'changed' });
    pullAdminContentItem.mockResolvedValue({ ...item, updatedAt: '2026-11-03T10:05:00Z' });
    const { result } = renderHook(() => useContentAdminModel());
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.requestSelectItem(c as never, null, item));
    await waitFor(() => expect(result.current.selection?.kind).toBe('item'));
    act(() => result.current.setItemDraft((d) => ({ ...d, summary: 'Mine' })));

    await act(async () => {
      expect(await result.current.saveItem({ refresh: false })).toBe(false);
    });
    expect(updateItem).toHaveBeenLastCalledWith(
      'standalone',
      expect.objectContaining({ expectedUpdatedAt: '2026-11-03T10:00:00.000001Z' }),
    );

    render(<>{result.current.conflictDialog}</>);
    expect(screen.getByText('This item changed since you opened it')).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Keep mine' }));
    });
    await waitFor(() => expect(updateItem).toHaveBeenCalledTimes(2));
    expect(updateItem).toHaveBeenLastCalledWith(
      'standalone',
      expect.objectContaining({ summary: 'Mine', expectedUpdatedAt: '2026-11-03T10:05:00Z' }),
    );
  });

  it('reloads only the conflicting draft when the operator takes theirs', async () => {
    const stored = {
      id: 'p1',
      title: 'P1',
      difficulty: 'Easy',
      solutions: [],
      quiz: [],
      animations: [],
      updatedAt: '2026-11-03T10:00:00Z',
    };
    const item = { id: 'item-a', kind: 'problem', title: 'A', problemId: 'p1' } as never;
    const topic = { id: 'topic-1', title: 'Topic', archived: false, items: [item] };
    const c = course('arrays', false, [topic]);
    pullAdminContentCatalog.mockResolvedValue([c]);
    pullAdminContentProblem.mockResolvedValue(stored);
    updateProblem.mockResolvedValueOnce({ ok: false, status: 409, error: 'changed' });
    const { result } = renderHook(() => useContentAdminModel());
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => {
      void result.current.requestSelectItem(c as never, topic as never, item);
    });
    await waitFor(() => expect(result.current.problemDetail?.id).toBe('p1'));
    act(() => result.current.setProblemDraft((d) => ({ ...d, title: 'Mine' })));
    await act(async () => {
      await result.current.saveProblem({ refresh: false });
    });
    expect(updateProblem).toHaveBeenLastCalledWith(
      'p1',
      expect.objectContaining({ title: 'Mine', expectedUpdatedAt: '2026-11-03T10:00:00Z' }),
    );

    pullAdminContentProblem.mockResolvedValue({
      ...stored,
      title: 'Theirs',
      updatedAt: '2026-11-03T10:05:00Z',
    });
    render(<>{result.current.conflictDialog}</>);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Reload theirs' }));
    });
    await waitFor(() => expect(result.current.problemDraft.title).toBe('Theirs'));
    expect(result.current.problemDirty).toBe(false);

    updateProblem.mockResolvedValueOnce({ ok: true, data: { ...stored, title: 'Theirs' } });
    act(() => result.current.setProblemDraft((d) => ({ ...d, summary: 'on top of theirs' })));
    await act(async () => {
      await result.current.saveProblem({ refresh: false });
    });
    expect(updateProblem).toHaveBeenLastCalledWith(
      'p1',
      expect.objectContaining({ expectedUpdatedAt: '2026-11-03T10:05:00Z' }),
    );
  });

  it('reloads the order after a failed move and ignores a second move while one runs', async () => {
    const a = { id: 'a', kind: 'problem', title: 'A', sortOrder: 0 };
    const b = { id: 'b', kind: 'problem', title: 'B', sortOrder: 1 };
    const topic = { id: 'topic-1', title: 'Topic', archived: false, items: [a, b] };
    const c = course('arrays', false, [topic]);
    pullAdminContentCatalog.mockResolvedValue([c]);
    let answer: (value: unknown) => void = () => undefined;
    reorderItem.mockImplementation(
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );
    const { result } = renderHook(() => useContentAdminModel());
    await waitFor(() => expect(result.current.loading).toBe(false));
    const pullsBefore = pullAdminContentCatalog.mock.calls.length;

    act(() => {
      result.current.moveItem(c as never, topic as never, a as never, 1);
      result.current.moveItem(c as never, topic as never, a as never, 1);
    });
    expect(reorderItem).toHaveBeenCalledTimes(1);

    // Timed out client-side: the server may still have applied the swap.
    await act(async () => {
      answer({ ok: false, status: 0, error: 'Network error' });
    });
    await waitFor(() => expect(pullAdminContentCatalog.mock.calls.length).toBe(pullsBefore + 1));
    await waitFor(() => expect(result.current.saving).toBe(false));
    expect(result.current.error).toBe('Network error');
  });
});
