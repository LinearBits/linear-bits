import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  pullAdminContentItem,
  pullAdminContentItemRevisions,
  pullAdminContentProblem,
} from '@linearbits/shared/api/contentApi';
import {
  type ApiContentCourse,
  type ApiContentItem,
  type ApiContentItemRevision,
  type ApiContentProblem,
  type ApiContentTopic,
} from '@linearbits/shared/api/types';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { useAdminPermission } from '@admin/shell/useAdminPermission';
import { useToast } from '@admin/shell/ToastProvider';
import { useAdminSaveShortcut, useUnsavedChangesWarning } from '@admin/shell/forms/adminFormUi';
import { useConfirmAction, useDiscardGuard, useSaveConflictPrompt } from './adminUi';
import type { ProblemOption } from './lesson-editor/tools/problemRef';
import {
  pullAdminCatalogShared,
  refreshAdminCatalog,
  type ContentSelection,
} from './contentSelection';
import {
  buildCourseDraft,
  buildItemDraft,
  buildProblemDraft,
  buildTopicDraft,
  EMPTY_COURSE_DRAFT,
  EMPTY_ITEM_DRAFT,
  EMPTY_PROBLEM_DRAFT,
  EMPTY_TOPIC_DRAFT,
  jsonText,
  TITLE_REQUIRED,
  type AfterMutateOpts,
  type CourseDraft,
  type CreateDraft,
  type ItemDraft,
  type KeepDirtyDrafts,
  type PendingDelete,
  type ProblemDraft,
  type TopicDraft,
  type VersionedDraft,
} from './contentDraftTypes';
import { useContentSaveActions } from './useContentSaveActions';
import { useContentCreateDuplicate } from './useContentCreateDuplicate';
import { useContentCatalogActions } from './useContentCatalogActions';

export { TITLE_REQUIRED };

export function useContentAdminModel() {
  const { toast } = useToast();
  const canCreateContent = useAdminPermission('content', 'create');
  const canEditContent = useAdminPermission('content', 'edit');
  const canDeleteContent = useAdminPermission('content', 'delete');
  const catalogReq = useLatestRequest();
  const itemReq = useLatestRequest();
  const [courses, setCourses] = useState<ApiContentCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Narrower than `error`, which also carries save failures: only a failed
  // catalog pull may turn the tree's "no courses" copy into "unavailable".
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const selfRefresh = useRef(false);
  const [showArchived, setShowArchived] = useState(true);
  const [query, setQuery] = useState('');
  const [selection, setSelection] = useState<ContentSelection>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [problemDetail, setProblemDetail] = useState<ApiContentProblem | null>(null);
  const problemDetailRef = useRef<ApiContentProblem | null>(null);
  problemDetailRef.current = problemDetail;
  // The server's updatedAt for the copy each draft was seeded from. A save sends
  // it back as expectedUpdatedAt, so a stale draft is refused (409) instead of
  // overwriting another editor's save. It moves only when that draft is
  // re-seeded from the server or this editor's own save lands.
  const baseVersion = useRef<Partial<Record<VersionedDraft, string | undefined>>>({});
  const [itemRevisions, setItemRevisions] = useState<ApiContentItemRevision[]>([]);
  const [lessonMode, setLessonMode] = useState<'visual' | 'block' | 'json'>('visual');
  // True while a selected reading/quiz item's lesson body has not yet loaded
  // (or failed to). AdminContentItems — the catalog tree — omits lesson_body on
  // purpose, so the tree row alone can never seed a trustworthy draft: Save
  // must stay disabled until the per-item read below succeeds. A problem item
  // owns no body here, so it is never blocked. See Learn infra flaw audit item
  // 198.
  const [itemBodyBlocked, setItemBodyBlocked] = useState(false);

  // Offered to the lesson editor's problem-link picker. Admin catalog reads carry
  // archived and unpublished rows. Archived items are gone for good and stay out,
  // but drafts are simply not published *yet* — and every item in a course being
  // authored is one, so hiding them emptied the picker exactly when it is needed.
  // They are labelled instead.
  const problemOptions = useMemo<ProblemOption[]>(
    () =>
      courses.flatMap((course) =>
        (course.topics ?? []).flatMap((topic) =>
          (topic.items ?? [])
            .filter((item) => !item.archived)
            .map((item) => ({
              id: item.id,
              title: item.published === false ? `${item.title} (draft)` : item.title,
            })),
        ),
      ),
    [courses],
  );

  // Draft editors
  const [courseDraft, setCourseDraft] = useState<CourseDraft>(EMPTY_COURSE_DRAFT);
  const [topicDraft, setTopicDraft] = useState<TopicDraft>(EMPTY_TOPIC_DRAFT);
  const [itemDraft, setItemDraft] = useState<ItemDraft>(EMPTY_ITEM_DRAFT);
  const [problemDraft, setProblemDraft] = useState<ProblemDraft>(EMPTY_PROBLEM_DRAFT);
  const [courseSavedSnapshot, setCourseSavedSnapshot] = useState('');
  const [topicSavedSnapshot, setTopicSavedSnapshot] = useState('');
  const [itemSavedSnapshot, setItemSavedSnapshot] = useState('');
  const [problemSavedSnapshot, setProblemSavedSnapshot] = useState('');
  const [extraError, setExtraError] = useState<string | null>(null);
  const [createDraft, setCreateDraft] = useState<CreateDraft | null>(null);

  // Serialized in the render body these re-ran on every keystroke in any of
  // the four editors; each draft only changes identity when it is edited.
  const courseSnapshot = useMemo(() => JSON.stringify(courseDraft), [courseDraft]);
  const topicSnapshot = useMemo(() => JSON.stringify(topicDraft), [topicDraft]);
  const itemSnapshot = useMemo(() => JSON.stringify(itemDraft), [itemDraft]);
  const problemSnapshot = useMemo(() => JSON.stringify(problemDraft), [problemDraft]);
  const courseDirty = selection?.kind === 'course' && courseSnapshot !== courseSavedSnapshot;
  const topicDirty = selection?.kind === 'topic' && topicSnapshot !== topicSavedSnapshot;
  const itemDirty = selection?.kind === 'item' && itemSnapshot !== itemSavedSnapshot;
  const problemDirty = Boolean(problemDetail) && problemSnapshot !== problemSavedSnapshot;
  const hasDirtyEdits = courseDirty || topicDirty || itemDirty || problemDirty;

  // Mirrors the dirty flags for reads that happen after an `await`: a save's
  // refresh lands long after the render that started it, and by then the
  // operator may have typed again into a draft that closure believed clean.
  const dirtyRef = useRef<KeepDirtyDrafts>({});
  dirtyRef.current = {
    course: courseDirty,
    topic: topicDirty,
    item: itemDirty,
    problem: problemDirty,
  };
  // The editors stay live during a write, so a save compares against these to
  // tell whether the operator typed again before the server answered.
  const snapshotRef = useRef({
    course: courseSnapshot,
    topic: topicSnapshot,
    item: itemSnapshot,
    problem: problemSnapshot,
  });
  snapshotRef.current = {
    course: courseSnapshot,
    topic: topicSnapshot,
    item: itemSnapshot,
    problem: problemSnapshot,
  };

  useUnsavedChangesWarning(hasDirtyEdits);

  // Editors that hold operator work outside the draft snapshots — the quiz
  // question form — register a probe here. Selecting another catalog row
  // unmounts them, so without this the one path that actually destroys the form
  // is the one path with no prompt.
  const externalDirty = useRef(new Set<() => boolean>());
  const lessonEditorSaveBlocked = useRef(false);
  const setLessonEditorSaveBlocked = (blocked: boolean) => {
    lessonEditorSaveBlocked.current = blocked;
  };
  const registerDirtySource = useCallback((probe: () => boolean) => {
    externalDirty.current.add(probe);
    return () => {
      externalDirty.current.delete(probe);
    };
  }, []);
  const hasExternalDirty = () => [...externalDirty.current].some((probe) => probe());

  const { request: requestConfirm, dialog: actionDialog } = useConfirmAction();
  const { request: requestConflict, dialog: conflictDialog } = useSaveConflictPrompt();
  const { guard: guardDiscard, dialog: discardDialog } = useDiscardGuard({
    dirty: () => hasDirtyEdits || hasExternalDirty(),
    title: 'Discard unsaved content changes?',
    description: 'The open editor has changes that have not been saved.',
  });

  // `null` means "this response is not the truth" — superseded by a newer pull,
  // or failed outright. Callers must not rehydrate from it: the winning request
  // already painted a good tree, and rehydrating from nothing drops the
  // operator's selection.
  const load = useCallback(async (): Promise<ApiContentCourse[] | null> => {
    const reqId = catalogReq.begin();
    setLoading(true);
    setError(null);
    setCatalogError(null);
    const data = await pullAdminCatalogShared();
    if (!catalogReq.isLatest(reqId)) return null;
    if (!data) {
      // The gate already established the session before this module mounted, and
      // `pullAdminContentCatalog` collapses a network failure and a 403 into the
      // same null — so name what happened instead of guessing at a cause.
      const message = 'Could not load the catalog. Use Refresh to retry.';
      setError(message);
      setCatalogError(message);
      setCourses([]);
      setLoading(false);
      return null;
    }
    setCourses(data);
    setLoading(false);
    return data;
  }, [catalogReq]);

  useEffect(() => {
    void load();
  }, [load]);

  const visibleCourses = useMemo(() => {
    if (showArchived) return courses;
    return courses
      .filter((c) => !c.archived)
      .map((c) => ({
        ...c,
        topics: (c.topics ?? [])
          .filter((t) => !t.archived)
          .map((t) => ({
            ...t,
            items: (t.items ?? []).filter((i) => !i.archived),
          })),
        unplacedItems: (c.unplacedItems ?? []).filter((i) => !i.archived),
      }));
  }, [courses, showArchived]);

  const selectCourse = useCallback(
    (course: ApiContentCourse, keep?: KeepDirtyDrafts) => {
      // Supersede an item load still in flight, which would otherwise land its
      // problem detail and revisions under this course.
      itemReq.begin();
      setSelection({ kind: 'course', course });
      const nextDraft = buildCourseDraft(course);
      if (!keep?.course) {
        setCourseDraft(nextDraft);
        setCourseSavedSnapshot(JSON.stringify(nextDraft));
        baseVersion.current.course = course.updatedAt;
      }
      setTopicSavedSnapshot('');
      setItemSavedSnapshot('');
      setProblemSavedSnapshot('');
      setProblemDetail(null);
      setItemRevisions([]);
    },
    [itemReq],
  );

  const selectTopic = useCallback(
    (course: ApiContentCourse, topic: ApiContentTopic, keep?: KeepDirtyDrafts) => {
      itemReq.begin();
      setSelection({ kind: 'topic', course, topic });
      const nextDraft = buildTopicDraft(topic);
      if (!keep?.topic) {
        setTopicDraft(nextDraft);
        setTopicSavedSnapshot(JSON.stringify(nextDraft));
      }
      setCourseSavedSnapshot('');
      setItemSavedSnapshot('');
      setProblemSavedSnapshot('');
      setProblemDetail(null);
      setItemRevisions([]);
    },
    [itemReq],
  );

  const selectItem = useCallback(
    async (
      course: ApiContentCourse,
      topic: ApiContentTopic | null,
      item: ApiContentItem,
      keep?: KeepDirtyDrafts,
    ) => {
      const reqId = itemReq.begin();
      setError(null);
      setSelection({ kind: 'item', course, topic, item });
      const nextItemDraft = buildItemDraft(topic, item);
      if (!keep?.item) {
        setItemDraft(nextItemDraft);
        setItemSavedSnapshot(JSON.stringify(nextItemDraft));
        // The tree row's token, not the lesson-body read's below: the draft's
        // other fields come from this row, so an edit landing between the two
        // reads must still make the next save conflict.
        baseVersion.current.item = item.updatedAt;
      }
      setCourseSavedSnapshot('');
      setTopicSavedSnapshot('');
      const nextProblemId = item.problemId || item.id;
      const keepShowingProblem =
        item.kind === 'problem' && problemDetailRef.current?.id === nextProblemId;
      if (!keep?.problem && !keepShowingProblem) setProblemSavedSnapshot('');
      if (!keepShowingProblem) setProblemDetail(null);
      setItemRevisions([]);
      // AdminContentItems (the tree this `item` came from) never carries
      // lesson_body, so `nextItemDraft.lessonBody` above is always '' for a
      // reading/quiz item regardless of what is actually stored. Block Save
      // until the per-item read below either replaces it with the real body or
      // fails — a failure must not leave Save enabled over a draft that looks
      // empty but is not. See Learn infra flaw audit item 198.
      setItemBodyBlocked(item.kind === 'reading' || item.kind === 'quiz');
      const revisionPromise = pullAdminContentItemRevisions(item.id);
      if (item.kind === 'problem' && (item.problemId || item.id)) {
        const p = await pullAdminContentProblem(item.problemId || item.id);
        if (!itemReq.isLatest(reqId)) return;
        if (p) {
          setProblemDetail(p);
          setExtraError(null);
          const nextProblemDraft = buildProblemDraft(p);
          if (!keep?.problem) {
            setProblemDraft(nextProblemDraft);
            setProblemSavedSnapshot(JSON.stringify(nextProblemDraft));
            baseVersion.current.problem = p.updatedAt;
          }
        } else {
          setError(
            keepShowingProblem
              ? `Could not reload linked problem ${nextProblemId}. The last loaded copy stays on screen — use Refresh to retry.`
              : `Could not load linked problem ${nextProblemId}. Its solutions, animations, and quiz are hidden until it loads.`,
          );
        }
      } else if (item.kind === 'reading' || item.kind === 'quiz') {
        const full = await pullAdminContentItem(item.id);
        if (!itemReq.isLatest(reqId)) return;
        if (full) {
          setItemBodyBlocked(false);
          if (!keep?.item) {
            const lessonBody = jsonText(full.lessonBody);
            setItemDraft((d) => ({ ...d, lessonBody }));
            setItemSavedSnapshot(JSON.stringify({ ...nextItemDraft, lessonBody }));
          }
        } else {
          // Left blocked: an operator who cannot see the real body must not be
          // able to save a blank or from-scratch one over it.
          setError(
            `Could not load the stored lesson body for ${item.id}. Save stays disabled until it loads — use Refresh to retry.`,
          );
        }
      }
      const revisions = (await revisionPromise) ?? [];
      if (!itemReq.isLatest(reqId)) return;
      setItemRevisions(revisions);
    },
    [itemReq],
  );

  // The tree's handlers stay stable across editor keystrokes so the memoized
  // ContentCatalogTree skips re-rendering every row.
  const requestSelectCourse = useCallback(
    (course: ApiContentCourse) => {
      if (selection?.kind === 'course' && selection.course.id === course.id) return;
      guardDiscard(() => selectCourse(course));
    },
    [guardDiscard, selectCourse, selection],
  );

  const requestSelectTopic = useCallback(
    (course: ApiContentCourse, topic: ApiContentTopic) => {
      if (selection?.kind === 'topic' && selection.topic.id === topic.id) return;
      guardDiscard(() => selectTopic(course, topic));
    },
    [guardDiscard, selectTopic, selection],
  );

  const requestSelectItem = useCallback(
    (course: ApiContentCourse, topic: ApiContentTopic | null, item: ApiContentItem) => {
      if (selection?.kind === 'item' && selection.item.id === item.id) return;
      guardDiscard(() => void selectItem(course, topic, item));
    },
    [guardDiscard, selectItem, selection],
  );

  // Back to the catalog overview (where guided creation lives). A pending
  // item read is retired so it cannot repaint an editor nobody is looking at,
  // and the closed editor's error banner goes with it.
  const requestClearSelection = useCallback(() => {
    if (!selection) return;
    guardDiscard(() => {
      itemReq.begin();
      setSelection(null);
      setProblemDetail(null);
      setItemRevisions([]);
      setError(null);
      setExtraError(null);
    });
  }, [guardDiscard, itemReq, selection]);

  const rehydrateSelection = useCallback(
    async (tree: ApiContentCourse[], prev: ContentSelection, keep?: KeepDirtyDrafts) => {
      if (!prev) {
        setSelection(null);
        return;
      }
      if (prev.kind === 'course') {
        const course = tree.find((c) => c.id === prev.course.id);
        if (course) selectCourse(course, keep);
        else setSelection(null);
        return;
      }
      if (prev.kind === 'topic') {
        const course = tree.find((c) => c.id === prev.course.id);
        const topic = course?.topics?.find((t) => t.id === prev.topic.id);
        if (course && topic) selectTopic(course, topic, keep);
        else setSelection(null);
        return;
      }
      const course = tree.find((c) => c.id === prev.course.id);
      const topic =
        course?.topics?.find((t) => t.items?.some((i) => i.id === prev.item.id)) ?? null;
      const item =
        topic?.items?.find((i) => i.id === prev.item.id) ??
        course?.unplacedItems?.find((i) => i.id === prev.item.id);
      if (course && item) await selectItem(course, topic, item, keep);
      else setSelection(null);
    },
    [selectCourse, selectTopic, selectItem],
  );

  // Read by the refresh listener below, which outlives the render it was bound in.
  const selectionRef = useRef<ContentSelection>(null);
  selectionRef.current = selection;

  // Same-tab refresh when the Create panel, Course health, or the studio header
  // mutates or reloads the catalog. The open record is rehydrated from the new
  // tree too (clean drafts only): reloading just the tree left the editor on the
  // pre-refresh copy, e.g. still offering Publish on an item Course health had
  // just published.
  useEffect(() => {
    // `refreshAdminCatalog` dispatches synchronously, so a write of our own is
    // still inside `afterMutate` here — and that already reloads. Without the
    // guard every save pulled the whole 380-problem tree twice.
    const onRefresh = () => {
      if (selfRefresh.current) return;
      void load().then((tree) => {
        // Whatever is open now, including a row picked while this ran: one
        // picked from the pre-refresh tree still holds its stale objects.
        const current = selectionRef.current;
        if (!tree || !current) return;
        return rehydrateSelection(tree, current, { ...dirtyRef.current });
      });
    };
    window.addEventListener('linear-pad-admin-catalog-refresh', onRefresh);
    return () => window.removeEventListener('linear-pad-admin-catalog-refresh', onRefresh);
  }, [load, rehydrateSelection]);

  /**
   * `preserveDirty` is for the save paths only: the item and its linked problem
   * have independent Save buttons, so a refresh must not re-seed the half the
   * operator is still editing. The discard paths deliberately leave it off —
   * there the re-seed is how "Discard unsaved content changes?" takes effect.
   */
  const afterMutate = async (opts?: AfterMutateOpts): Promise<ApiContentCourse[] | null> => {
    setError(null);
    // Siblings (Create, Course health, the header counts) still need telling;
    // our own listener is muted for the duration because `load()` follows here.
    selfRefresh.current = true;
    refreshAdminCatalog();
    selfRefresh.current = false;
    const prev = selectionRef.current;
    const tree = await load();
    // The tree stays clickable while it reloads: a row picked meanwhile wins
    // over both the clear and the re-seed of the pre-reload selection. It was
    // picked from the old tree, though — a stale baseVersion would make its
    // next save a false 409, and a row deleted meanwhile would stay open — so
    // it is re-read from the new one, keeping anything already typed into it.
    const current = selectionRef.current;
    if (current !== prev || (opts?.createdFrom && current !== opts.createdFrom.selection)) {
      if (tree) await rehydrateSelection(tree, current, { ...dirtyRef.current });
      return tree;
    }
    if (opts?.clearSelection) {
      setSelection(null);
      setProblemDetail(null);
      setItemRevisions([]);
      return tree;
    }
    if (!prev || !tree || opts?.createdFrom) return tree;
    await rehydrateSelection(tree, prev, opts?.preserveDirty ? { ...dirtyRef.current } : undefined);
    return tree;
  };

  const refreshCatalog = async () => {
    await afterMutate({ preserveDirty: true });
  };

  const { saveCourse, saveTopic, saveItem, saveProblem, saveLinkedEdits } = useContentSaveActions({
    canEditContent,
    selection,
    problemDetail,
    courseDraft,
    topicDraft,
    itemDraft,
    problemDraft,
    courseSnapshot,
    topicSnapshot,
    itemSnapshot,
    problemSnapshot,
    itemSavedSnapshot,
    itemBodyBlocked,
    itemDirty,
    problemDirty,
    baseVersion,
    dirtyRef,
    snapshotRef,
    selectionRef,
    lessonEditorSaveBlocked,
    hasExternalDirty,
    setSaving,
    setError,
    setExtraError,
    setCourseSavedSnapshot,
    setTopicSavedSnapshot,
    setItemSavedSnapshot,
    setProblemSavedSnapshot,
    setProblemDetail,
    setProblemDraft,
    toast,
    load,
    afterMutate,
    rehydrateSelection,
    requestConflict,
  });

  const { addCourse, addTopic, addItem, submitCreateDraft, duplicateItem } =
    useContentCreateDuplicate({
      canCreateContent,
      courses,
      selection,
      selectionRef,
      saving,
      createDraft,
      itemDraft,
      itemDirty,
      problemDirty,
      itemBodyBlocked,
      hasExternalDirty,
      setCreateDraft,
      setExpanded,
      setSaving,
      setError,
      toast,
      guardDiscard,
      afterMutate,
      selectCourse,
      selectTopic,
      selectItem,
    });

  const {
    toggleArchive,
    togglePublished,
    hardDelete,
    moveItem,
    toggleProblemArchive,
    hardDeleteProblem,
    confirmPendingDelete,
  } = useContentCatalogActions({
    canEditContent,
    canDeleteContent,
    courses,
    showArchived,
    selection,
    problemDetail,
    pendingDelete,
    itemDirty,
    problemDirty,
    hasExternalDirty,
    setPendingDelete,
    setSaving,
    setError,
    toast,
    guardDiscard,
    requestConfirm,
    afterMutate,
  });

  // Attached to the studio's root by `ContentModule`: Content Studio can hold
  // this editor and the free-set panels dirty at once, and ⌘S belongs to
  // whichever of them has focus.
  const saveScope = useAdminSaveShortcut(
    () => {
      if (courseDirty) void saveCourse();
      else if (topicDirty) void saveTopic();
      else if (selection?.kind === 'item') void saveLinkedEdits();
    },
    canEditContent && hasDirtyEdits && !saving,
  );

  return {
    saveScope,
    toast,
    canCreateContent,
    canEditContent,
    canDeleteContent,
    courses,
    setCourses,
    loading,
    saving,
    error,
    setError,
    catalogError,
    showArchived,
    setShowArchived,
    query,
    setQuery,
    selection,
    pendingDelete,
    setPendingDelete,
    confirmPendingDelete,
    expanded,
    setExpanded,
    problemDetail,
    setProblemDetail,
    itemRevisions,
    lessonMode,
    setLessonMode,
    itemBodyBlocked,
    problemOptions,
    registerDirtySource,
    courseDraft,
    setCourseDraft,
    topicDraft,
    setTopicDraft,
    itemDraft,
    setItemDraft,
    problemDraft,
    setProblemDraft,
    courseSavedSnapshot,
    topicSavedSnapshot,
    itemSavedSnapshot,
    problemSavedSnapshot,
    extraError,
    setExtraError,
    createDraft,
    setCreateDraft,
    courseDirty,
    topicDirty,
    itemDirty,
    problemDirty,
    hasDirtyEdits,
    visibleCourses,
    load,
    requestSelectCourse,
    requestSelectTopic,
    requestSelectItem,
    requestClearSelection,
    saveCourse,
    saveTopic,
    saveItem,
    setLessonEditorSaveBlocked,
    saveProblem,
    saveLinkedEdits,
    guardDiscard,
    discardDialog,
    actionDialog,
    conflictDialog,
    toggleArchive,
    togglePublished,
    hardDelete,
    duplicateItem,
    addCourse,
    addTopic,
    addItem,
    submitCreateDraft,
    moveItem,
    toggleProblemArchive,
    hardDeleteProblem,
    afterMutate,
    refreshCatalog,
  };
}

export type ContentAdminModel = ReturnType<typeof useContentAdminModel>;
