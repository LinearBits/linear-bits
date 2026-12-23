import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  type ApiContentCourse,
  type ApiContentItemRevision,
  type ApiContentProblem,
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
  EMPTY_COURSE_DRAFT,
  EMPTY_ITEM_DRAFT,
  EMPTY_PROBLEM_DRAFT,
  EMPTY_TOPIC_DRAFT,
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
import { useContentSelectionActions } from './useContentSelection';

export { TITLE_REQUIRED };

export function useContentAdminModel() {
  const runtime = useAppRuntime();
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
  const baseVersion = useRef<Partial<Record<VersionedDraft, string | undefined>>>({});
  const [itemRevisions, setItemRevisions] = useState<ApiContentItemRevision[]>([]);
  const [lessonMode, setLessonMode] = useState<'visual' | 'block' | 'json'>('block');
  const [itemBodyBlocked, setItemBodyBlocked] = useState(false);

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

  const courseSnapshot = useMemo(() => JSON.stringify(courseDraft), [courseDraft]);
  const topicSnapshot = useMemo(() => JSON.stringify(topicDraft), [topicDraft]);
  const itemSnapshot = useMemo(() => JSON.stringify(itemDraft), [itemDraft]);
  const problemSnapshot = useMemo(() => JSON.stringify(problemDraft), [problemDraft]);
  const courseDirty = selection?.kind === 'course' && courseSnapshot !== courseSavedSnapshot;
  const topicDirty = selection?.kind === 'topic' && topicSnapshot !== topicSavedSnapshot;
  const itemDirty = selection?.kind === 'item' && itemSnapshot !== itemSavedSnapshot;
  const problemDirty = Boolean(problemDetail) && problemSnapshot !== problemSavedSnapshot;
  const hasDirtyEdits = courseDirty || topicDirty || itemDirty || problemDirty;

  const dirtyRef = useRef<KeepDirtyDrafts>({});
  dirtyRef.current = {
    course: courseDirty,
    topic: topicDirty,
    item: itemDirty,
    problem: problemDirty,
  };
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

  const load = useCallback(async (): Promise<ApiContentCourse[] | null> => {
    const reqId = catalogReq.begin();
    setLoading(true);
    setError(null);
    setCatalogError(null);
    const data = await pullAdminCatalogShared(runtime);
    if (!catalogReq.isLatest(reqId)) return null;
    if (!data) {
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
  }, [catalogReq, runtime]);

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

  const {
    selectCourse,
    selectTopic,
    selectItem,
    requestSelectCourse,
    requestSelectTopic,
    requestSelectItem,
    requestClearSelection,
    rehydrateSelection,
  } = useContentSelectionActions({
    itemReq,
    selection,
    problemDetailRef,
    baseVersion,
    guardDiscard,
    setSelection,
    setCourseDraft,
    setTopicDraft,
    setItemDraft,
    setProblemDraft,
    setCourseSavedSnapshot,
    setTopicSavedSnapshot,
    setItemSavedSnapshot,
    setProblemSavedSnapshot,
    setProblemDetail,
    setItemRevisions,
    setItemBodyBlocked,
    setError,
    setExtraError,
  });

  const selectionRef = useRef<ContentSelection>(null);
  selectionRef.current = selection;

  useEffect(() => {
    const onRefresh = () => {
      if (selfRefresh.current) return;
      void load().then((tree) => {
        const current = selectionRef.current;
        if (!tree || !current) return;
        return rehydrateSelection(tree, current, { ...dirtyRef.current });
      });
    };
    window.addEventListener('linear-pad-admin-catalog-refresh', onRefresh);
    return () => window.removeEventListener('linear-pad-admin-catalog-refresh', onRefresh);
  }, [load, rehydrateSelection]);

  const afterMutate = async (opts?: AfterMutateOpts): Promise<ApiContentCourse[] | null> => {
    setError(null);
    selfRefresh.current = true;
    refreshAdminCatalog(runtime);
    selfRefresh.current = false;
    const prev = selectionRef.current;
    const tree = await load();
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
