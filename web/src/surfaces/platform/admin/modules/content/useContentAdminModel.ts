import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  archiveCourse,
  archiveItem,
  archiveProblem,
  archiveTopic,
  createItem,
  deleteCourse,
  deleteItem,
  deleteProblem,
  deleteTopic,
  pullAdminContentItem,
  pullAdminContentItemRevisions,
  pullAdminContentProblem,
  publishItem,
  reorderItem,
  unarchiveCourse,
  unarchiveItem,
  unarchiveProblem,
  unarchiveTopic,
  unpublishItem,
  updateCourse,
  updateItem,
  updateProblem,
  updateTopic,
} from '@linearbits/shared/api/contentApi';
import {
  type ApiContentCourse,
  type ApiContentItem,
  type ApiContentItemRevision,
  type ApiContentProblem,
  type ApiContentSolution,
  type ApiContentTopic,
  type ApiProblemAnimation,
} from '@linearbits/shared/api/types';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { applyMutationResult } from '@admin/lib/mutationResult';
import { useAdminPermission } from '@admin/shell/useAdminPermission';
import { useToast } from '@admin/shell/ToastProvider';
import {
  slugify,
  useAdminSaveShortcut,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { useConfirmAction, useDiscardGuard, useSaveConflictPrompt } from './adminUi';
import { normalizeLessonBodyPayload } from './lesson-editor/lessonAdapter';
import type { ProblemOption } from './lesson-editor/tools/problemRef';
import { animationsError } from './AnimationsEditor';
import {
  mapSolutions,
  pullAdminCatalogShared,
  refreshAdminCatalog,
  sourceUrlError,
  validateCheckpointBody,
  type ContentSelection,
} from './contentSelection';
import { createContentNode } from './createContentNode';
import { duplicateIdCandidates, duplicateItemBody, isIdConflict } from './duplicateItem';

/** Drafts a refresh must leave alone because they hold unsaved operator work. */
type KeepDirtyDrafts = {
  course?: boolean;
  topic?: boolean;
  item?: boolean;
  problem?: boolean;
};

/** A PUT the server refused because the record changed after it was loaded. */
function isStaleWrite(res: { ok: boolean }): boolean {
  return !res.ok && (res as { status?: number }).status === 409;
}

/** The revision token an update sends back, when the loaded copy carried one. */
function expectedVersion(updatedAt: string | undefined): { expectedUpdatedAt?: string } {
  return updatedAt ? { expectedUpdatedAt: updatedAt } : {};
}

type VersionedDraft = 'course' | 'item' | 'problem';

function snapshotHasLessonBody(snapshot: string): boolean {
  if (!snapshot) return false;
  try {
    const parsed = JSON.parse(snapshot) as { lessonBody?: unknown };
    return typeof parsed.lessonBody === 'string' && parsed.lessonBody.trim().length > 0;
  } catch {
    // An unreadable snapshot is treated as "had a body": sending null would
    // wipe stored blocks rather than fail closed.
    return true;
  }
}

export const TITLE_REQUIRED = 'Title is required.';

/** Editor text for a jsonb column: '' for NULL, strings as stored, objects pretty-printed. */
function jsonText(value: unknown): string {
  if (value == null) return '';
  return typeof value === 'string' ? value : JSON.stringify(value, null, 2);
}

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
  const [pendingDelete, setPendingDelete] = useState<{
    kind: 'course' | 'topic' | 'item' | 'problem';
    id: string;
  } | null>(null);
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
  const [courseDraft, setCourseDraft] = useState({
    id: '',
    title: '',
    summary: '',
    icon: 'BookOpen',
    group: 'curated',
    family: 'Algorithms',
    sortOrder: 0,
  });
  const [topicDraft, setTopicDraft] = useState({
    id: '',
    title: '',
    summary: '',
    sortOrder: 0,
  });
  const [itemDraft, setItemDraft] = useState({
    id: '',
    title: '',
    summary: '',
    topicId: '',
    kind: 'problem',
    difficulty: 'Medium',
    problemId: '',
    pluginId: '',
    svg: '',
    icon: '',
    prereqs: '',
    curriculumRole: 'core' as NonNullable<ApiContentItem['curriculumRole']>,
    requiredForCompletion: true,
    skillIds: '',
    learningObjectives: '',
    contentVersion: '1',
    estimatedMinutes: 15,
    sortOrder: 0,
    lessonBody: '',
  });
  const [problemDraft, setProblemDraft] = useState({
    title: '',
    difficulty: 'Medium',
    summary: '',
    pattern: '',
    visual: '',
    timeComplexity: '',
    spaceComplexity: '',
    narrative: '',
    gist: '',
    svg: '',
    icon: '',
    pluginId: '',
    sourceUrl: '',
    tags: '',
    solutions: [] as ApiContentSolution[],
    animations: [] as ApiProblemAnimation[],
    extra: '',
  });
  const [courseSavedSnapshot, setCourseSavedSnapshot] = useState('');
  const [topicSavedSnapshot, setTopicSavedSnapshot] = useState('');
  const [itemSavedSnapshot, setItemSavedSnapshot] = useState('');
  const [problemSavedSnapshot, setProblemSavedSnapshot] = useState('');
  const [extraError, setExtraError] = useState<string | null>(null);
  const [createDraft, setCreateDraft] = useState<
    | null
    | { type: 'course'; id: string; title: string }
    | { type: 'topic'; course: ApiContentCourse; id: string; title: string }
    | {
        type: 'item';
        course: ApiContentCourse;
        topic: ApiContentTopic;
        id: string;
        title: string;
        kind: 'problem' | 'reading' | 'quiz';
      }
  >(null);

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

  const { request: requestConfirm, dialog: actionDialog } = useConfirmAction();
  const { request: requestConflict, dialog: conflictDialog } = useSaveConflictPrompt();
  const { guard: guardDiscard, dialog: discardDialog } = useDiscardGuard({
    dirty: () => hasDirtyEdits || [...externalDirty.current].some((probe) => probe()),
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
      const nextDraft = {
        id: course.id,
        title: course.title,
        summary: course.summary ?? '',
        icon: course.icon || 'BookOpen',
        group: course.group,
        family: course.family,
        sortOrder: course.sortOrder ?? 0,
      };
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
      const nextDraft = {
        id: topic.id,
        title: topic.title,
        summary: topic.summary ?? '',
        sortOrder: topic.sortOrder ?? 0,
      };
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
      const nextItemDraft = {
        id: item.id,
        title: item.title,
        summary: item.summary ?? '',
        topicId: topic?.id ?? '',
        kind: item.kind,
        // Go marshals these columns as plain strings, so a NULL arrives as ''.
        // `??` would keep it, and the server then rejects the empty value on
        // the next save while the control looks perfectly filled in. Only a
        // problem gets the default: `defaultItemInput` creates readings and
        // quizzes with a NULL difficulty, and seeding 'Medium' here wrote one
        // back on the first save of an item that never had one.
        difficulty: item.difficulty || (item.kind === 'problem' ? 'Medium' : ''),
        problemId: item.problemId ?? '',
        pluginId: item.pluginId || item.problemId || '',
        svg: item.svg ?? '',
        icon: item.icon ?? '',
        prereqs: (item.prereqs ?? []).join(', '),
        curriculumRole: item.curriculumRole || (item.kind === 'quiz' ? 'assessment' : 'core'),
        requiredForCompletion: item.requiredForCompletion ?? item.curriculumRole !== 'reference',
        skillIds: (item.skillIds ?? []).join(', '),
        learningObjectives: (item.learningObjectives ?? []).join('\n'),
        contentVersion: item.contentVersion || '1',
        estimatedMinutes: item.estimatedMinutes ?? 15,
        sortOrder: item.sortOrder ?? 0,
        lessonBody: jsonText(item.lessonBody),
      };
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
          const nextProblemDraft = {
            title: p.title,
            difficulty: p.difficulty,
            summary: p.summary ?? '',
            pattern: p.pattern ?? '',
            visual: p.visual ?? '',
            timeComplexity: p.timeComplexity ?? '',
            spaceComplexity: p.spaceComplexity ?? '',
            narrative: p.narrative ?? '',
            gist: p.gist ?? '',
            svg: p.svg ?? '',
            icon: p.icon ?? '',
            pluginId: p.pluginId ?? p.id,
            sourceUrl: p.sourceUrl ?? '',
            tags: (p.tags ?? []).join(', '),
            solutions: mapSolutions(p.solutions),
            animations: p.animations ?? [],
            extra: jsonText(p.extra),
          };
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
  const afterMutate = async (opts?: {
    clearSelection?: boolean;
    preserveDirty?: boolean;
    /**
     * A create or duplicate, with the selection it started from. While that is
     * still selected the caller opens the new record itself, so nothing is
     * re-seeded here; a row picked since is treated as picked mid-reload.
     */
    createdFrom?: { selection: ContentSelection };
  }): Promise<ApiContentCourse[] | null> => {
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

  const hasExternalDirty = () => [...externalDirty.current].some((probe) => probe());

  const blockExternalDirty = (message: string) => {
    if (!hasExternalDirty()) return false;
    setError(message);
    toast(message, 'bad');
    return true;
  };

  // Keep mine re-runs the save from the newest render, not the one that failed.
  const retrySave = useRef<Record<VersionedDraft, () => Promise<unknown>>>({
    course: async () => undefined,
    item: async () => undefined,
    problem: async () => undefined,
  });

  /**
   * A save came back 409: someone saved this record after the draft was seeded.
   * Reload re-seeds just that draft from the server; Keep mine adopts the
   * server's current token and saves the draft over it.
   */
  const offerConflict = (
    kind: VersionedDraft,
    latestVersion: () => Promise<{ updatedAt?: string } | null>,
  ) => {
    requestConflict({
      noun: kind,
      reload: async () => {
        const prev = selectionRef.current;
        const tree = await load();
        if (tree && prev) {
          await rehydrateSelection(tree, prev, { ...dirtyRef.current, [kind]: false });
        }
      },
      keepMine: async () => {
        const latest = await latestVersion();
        if (!latest) {
          const message = `Could not load the current ${kind}. Your draft is unchanged — try again.`;
          setError(message);
          toast(message, 'bad');
          return;
        }
        baseVersion.current[kind] = latest.updatedAt;
        await retrySave.current[kind]();
      },
    });
  };

  const saveCourse = async () => {
    if (!canEditContent || !selection || selection.kind !== 'course') return;
    if (!courseDraft.title.trim()) {
      setError(TITLE_REQUIRED);
      toast(TITLE_REQUIRED, 'bad');
      return;
    }
    setSaving(true);
    setError(null);
    const submitted = courseSnapshot;
    const courseId = selection.course.id;
    const res = await updateCourse(courseId, {
      title: courseDraft.title,
      summary: courseDraft.summary,
      icon: courseDraft.icon,
      group: courseDraft.group,
      family: courseDraft.family,
      sortOrder: courseDraft.sortOrder,
      ...expectedVersion(baseVersion.current.course),
    });
    applyMutationResult(res, toast, {
      successMessage: 'Course saved',
      onSuccess: (data) => {
        baseVersion.current.course = data?.updatedAt;
        setCourseSavedSnapshot(JSON.stringify(courseDraft));
        // Typed again during the write: still dirty, so the refresh keeps it.
        if (snapshotRef.current.course === submitted) dirtyRef.current.course = false;
      },
    });
    // The refresh is part of the save: releasing `saving` before it lands leaves
    // the editor live over a draft the refetch is about to overwrite.
    if (res.ok) await afterMutate({ preserveDirty: true });
    setSaving(false);
    if (!res.ok) setError(res.error);
    if (isStaleWrite(res)) {
      offerConflict('course', async () => {
        const tree = await load();
        return tree ? (tree.find((c) => c.id === courseId) ?? null) : null;
      });
    }
  };

  const saveTopic = async () => {
    if (!canEditContent || !selection || selection.kind !== 'topic') return;
    if (!topicDraft.title.trim()) {
      setError(TITLE_REQUIRED);
      toast(TITLE_REQUIRED, 'bad');
      return;
    }
    setSaving(true);
    setError(null);
    const submitted = topicSnapshot;
    const res = await updateTopic(selection.topic.id, {
      title: topicDraft.title,
      summary: topicDraft.summary,
      sortOrder: topicDraft.sortOrder,
      courseId: selection.course.id,
    });
    applyMutationResult(res, toast, {
      successMessage: 'Topic saved',
      onSuccess: () => {
        setTopicSavedSnapshot(JSON.stringify(topicDraft));
        if (snapshotRef.current.topic === submitted) dirtyRef.current.topic = false;
      },
    });
    if (res.ok) await afterMutate({ preserveDirty: true });
    setSaving(false);
    if (!res.ok) setError(res.error);
  };

  const saveItem = async ({ refresh = true }: { refresh?: boolean } = {}): Promise<boolean> => {
    if (!canEditContent || !selection || selection.kind !== 'item') return false;
    if (lessonEditorSaveBlocked.current) {
      const message = 'Finish or correct the lesson media upload before saving.';
      setError(message);
      toast(message, 'bad');
      return false;
    }
    if (
      (itemDraft.topicId && !selection.course.topics?.some((t) => t.id === itemDraft.topicId)) ||
      (!itemDraft.topicId && selection.item.topicId)
    ) {
      const message = 'Choose a topic in this course before saving the item.';
      setError(message);
      toast(message, 'bad');
      return false;
    }
    // A problem item renders from its linked problem, so the console does not own
    // its stored body: sending the key at all round-tripped legacy values through
    // the block normalizer and made the whole item permanently unsaveable.
    const ownsBody = itemDraft.kind !== 'problem';
    // Belt-and-suspenders for the button's disabled state above: ⌘S calls
    // straight into `saveLinkedEdits` → here, bypassing it. A reading/quiz item
    // whose real lesson body never loaded must not be saveable through either
    // path. See Learn infra flaw audit item 198.
    if (ownsBody && itemBodyBlocked) {
      const message = 'Lesson body has not finished loading. Save stays disabled until it does.';
      setError(message);
      toast(message, 'bad');
      return false;
    }
    if (blockExternalDirty('Save or discard the open quiz question before saving.')) return false;
    if (ownsBody && !itemDraft.lessonBody.trim() && snapshotHasLessonBody(itemSavedSnapshot)) {
      const message =
        itemDraft.kind === 'quiz'
          ? 'Checkpoint body cannot be empty.'
          : 'Lesson body cannot be empty.';
      setError(message);
      toast(message, 'bad');
      return false;
    }
    setSaving(true);
    setError(null);
    const submitted = itemSnapshot;
    let lessonBody: unknown = null;
    if (ownsBody && itemDraft.lessonBody.trim()) {
      try {
        const parsed = JSON.parse(itemDraft.lessonBody) as unknown;
        if (itemDraft.kind === 'quiz') {
          const checkpointError = validateCheckpointBody(parsed);
          if (checkpointError) {
            setSaving(false);
            setError(checkpointError);
            toast(checkpointError, 'bad');
            return false;
          }
          lessonBody = parsed;
        } else {
          lessonBody = normalizeLessonBodyPayload(parsed);
          if (!lessonBody) {
            const message =
              'Lesson body has no valid blocks after normalization (check image HTTPS URLs, embeds, and HTML).';
            setSaving(false);
            setError(message);
            toast(message, 'bad');
            return false;
          }
        }
      } catch {
        const message =
          itemDraft.kind === 'quiz'
            ? 'Checkpoint body must be valid JSON.'
            : 'Lesson body must be valid JSON ({ "blocks": [...] } or a blocks array)';
        setSaving(false);
        setError(message);
        toast(message, 'bad');
        return false;
      }
    }
    const itemId = selection.item.id;
    const res = await updateItem(itemId, {
      title: itemDraft.title,
      summary: itemDraft.summary,
      kind: itemDraft.kind,
      // Readings and quizzes start with '' (sent as null) unless an editorial
      // difficulty is explicitly chosen in the form.
      difficulty:
        (itemDraft.kind === 'problem' ? itemDraft.difficulty || 'Medium' : itemDraft.difficulty) ||
        null,
      // '' is the explicit clear the handler looks for; `null` skips that branch
      // and the coalesce keeps the old link, so unlinking was a silent no-op.
      problemId: itemDraft.problemId.trim(),
      estimatedMinutes: itemDraft.estimatedMinutes,
      sortOrder: itemDraft.sortOrder,
      svg: itemDraft.svg,
      icon: itemDraft.icon,
      ...(ownsBody && itemDraft.lessonBody.trim() ? { lessonBody } : {}),
      prereqs: itemDraft.prereqs
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      curriculumRole: itemDraft.curriculumRole,
      requiredForCompletion: itemDraft.requiredForCompletion,
      skillIds: itemDraft.skillIds
        .split(',')
        .map((skill) => skill.trim())
        .filter(Boolean),
      learningObjectives: itemDraft.learningObjectives
        .split('\n')
        .map((objective) => objective.trim())
        .filter(Boolean),
      contentVersion: itemDraft.contentVersion.trim() || '1',
      ...(itemDraft.kind === 'quiz' ? { passPct: 100 } : {}),
      courseId: selection.course.id,
      ...(itemDraft.topicId ? { topicId: itemDraft.topicId } : {}),
      ...expectedVersion(baseVersion.current.item),
    });
    applyMutationResult(res, toast, {
      successMessage: 'Item saved',
      onSuccess: (data) => {
        baseVersion.current.item = data?.updatedAt;
        setItemSavedSnapshot(JSON.stringify(itemDraft));
        if (snapshotRef.current.item === submitted) dirtyRef.current.item = false;
      },
    });
    if (res.ok && refresh) await afterMutate({ preserveDirty: true });
    setSaving(false);
    if (!res.ok) setError(res.error);
    if (isStaleWrite(res)) offerConflict('item', () => pullAdminContentItem(itemId));
    return res.ok;
  };

  const saveProblem = async ({ refresh = true }: { refresh?: boolean } = {}): Promise<boolean> => {
    if (!canEditContent || !problemDetail) return false;
    if (blockExternalDirty('Save or discard the open quiz question before saving.')) return false;
    // The Save button's disabled state is not the guard: ⌘S routes straight here
    // through `saveLinkedEdits`, and a blank animation id or a rejected source
    // host would then be posted with no button ever pressed.
    const blockingIssue =
      sourceUrlError(problemDraft.sourceUrl) ?? animationsError(problemDraft.animations);
    if (blockingIssue) {
      setError(blockingIssue);
      toast(blockingIssue, 'bad');
      return false;
    }
    setSaving(true);
    setError(null);
    setExtraError(null);
    const submittedSnapshot = problemSnapshot;
    const tags = problemDraft.tags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    // Omitting the key means "leave the column alone" server-side, so an emptied
    // editor has to send an explicit null — otherwise clearing Extra is a no-op
    // that reports success and repaints the blob the operator just deleted.
    let extra: unknown | undefined;
    if (problemDraft.extra.trim()) {
      try {
        extra = JSON.parse(problemDraft.extra) as unknown;
      } catch {
        setSaving(false);
        setExtraError('Extra must be valid JSON');
        return false;
      }
    } else if (problemDetail.extra != null) {
      extra = null;
    }

    const problemId = problemDetail.id;
    const res = await updateProblem(problemId, {
      title: problemDraft.title,
      difficulty: problemDraft.difficulty,
      summary: problemDraft.summary,
      pattern: problemDraft.pattern,
      visual: problemDraft.visual,
      timeComplexity: problemDraft.timeComplexity,
      spaceComplexity: problemDraft.spaceComplexity,
      narrative: problemDraft.narrative,
      gist: problemDraft.gist,
      svg: problemDraft.svg,
      icon: problemDraft.icon,
      pluginId: problemDraft.pluginId,
      sourceUrl: problemDraft.sourceUrl,
      tags,
      // The server replaces every solution row from this list, so a field left
      // out here is erased — the method guide included.
      solutions: mapSolutions(problemDraft.solutions).map(({ id: _id, ...s }, i) => ({
        ...s,
        sortOrder: i,
      })),
      animations: problemDraft.animations.map((a, i) => ({
        animationId: a.animationId,
        label: a.label || undefined,
        isDefault: a.isDefault,
        sortOrder: i,
      })),
      ...(extra !== undefined ? { extra } : {}),
      ...expectedVersion(baseVersion.current.problem),
    });
    applyMutationResult(res, toast, {
      successMessage: 'Problem saved',
      onSuccess: (data) => {
        baseVersion.current.problem = data.updatedAt;
        setProblemDetail(data);
        const nextProblemDraft = {
          ...problemDraft,
          solutions: mapSolutions(data.solutions),
          animations: data.animations ?? [],
          extra: jsonText(data.extra),
        };
        setProblemSavedSnapshot(JSON.stringify(nextProblemDraft));
        // The editor stays live during the write: anything typed since the
        // submit is newer than `problemDraft`, so it is kept (and stays dirty)
        // instead of being replaced by the payload that was sent.
        if (snapshotRef.current.problem === submittedSnapshot) {
          setProblemDraft(nextProblemDraft);
          dirtyRef.current.problem = false;
        }
      },
    });
    if (res.ok && refresh) await afterMutate({ preserveDirty: true });
    setSaving(false);
    if (!res.ok) setError(res.error);
    if (isStaleWrite(res)) offerConflict('problem', () => pullAdminContentProblem(problemId));
    return res.ok;
  };

  retrySave.current = {
    course: () => saveCourse(),
    item: () => saveItem(),
    problem: () => saveProblem(),
  };

  const saveLinkedEdits = async () => {
    if (!canEditContent || !selection || selection.kind !== 'item') return;
    if (itemDirty && !(await saveItem({ refresh: false }))) return;
    if (problemDirty && !(await saveProblem({ refresh: false }))) return;
    setSaving(true);
    await afterMutate({ preserveDirty: true });
    setSaving(false);
  };

  const runToggleArchive = async (): Promise<string | null> => {
    if (!canEditContent || !selection) return null;
    setSaving(true);
    setError(null);
    const res =
      selection.kind === 'course'
        ? selection.course.archived
          ? await unarchiveCourse(selection.course.id)
          : await archiveCourse(selection.course.id)
        : selection.kind === 'topic'
          ? selection.topic.archived
            ? await unarchiveTopic(selection.topic.id)
            : await archiveTopic(selection.topic.id)
          : selection.item.archived
            ? await unarchiveItem(selection.item.id)
            : await archiveItem(selection.item.id);
    applyMutationResult(res, toast, {
      successMessage:
        selection.kind === 'course'
          ? selection.course.archived
            ? 'Course restored'
            : 'Course archived'
          : selection.kind === 'topic'
            ? selection.topic.archived
              ? 'Topic restored'
              : 'Topic archived'
            : selection.item.archived
              ? 'Item restored'
              : 'Item archived',
    });
    // Held until the refresh lands: released early, the editor stayed live on the
    // pre-change record and a second click repeated the write.
    if (res.ok) await afterMutate({ clearSelection: true });
    setSaving(false);
    if (!res.ok) setError(res.error);
    return res.ok ? null : res.error || 'Could not change the archive state';
  };

  const toggleArchive = () => {
    if (!canEditContent || !selection) return;
    const archived =
      selection.kind === 'course'
        ? selection.course.archived
        : selection.kind === 'topic'
          ? selection.topic.archived
          : selection.item.archived;
    if (archived) {
      guardDiscard(() => void runToggleArchive());
      return;
    }
    const label =
      selection.kind === 'course'
        ? selection.course.title
        : selection.kind === 'topic'
          ? selection.topic.title
          : selection.item.title;
    guardDiscard(() =>
      requestConfirm({
        title: `Archive this ${selection.kind}?`,
        description: `${label || 'It'} disappears from the learner catalog${
          selection.kind === 'item' ? '' : ', along with everything filed under it,'
        } until it is restored.`,
        confirmLabel: 'Archive',
        run: async () => {
          const failure = await runToggleArchive();
          if (failure) throw new Error(failure);
        },
      }),
    );
  };

  const runTogglePublished = async (): Promise<string | null> => {
    if (!canEditContent || !selection || selection.kind !== 'item') return null;
    if (itemDirty || problemDirty || hasExternalDirty()) {
      const message = 'Save item and linked problem changes before changing publish status.';
      setError(message);
      toast(message, 'bad');
      return message;
    }
    setSaving(true);
    setError(null);
    const currentlyPublished = selection.item.published !== false;
    const result = currentlyPublished
      ? await unpublishItem(selection.item.id)
      : await publishItem(selection.item.id);
    applyMutationResult(result, toast, {
      successMessage: currentlyPublished ? 'Item unpublished' : 'Item published',
    });
    // Until the refresh lands, `selection.item.published` is the old value: an
    // early release left "Publish" clickable on an item that was already live,
    // and a second click wrote a second publish.
    if (result.ok) await afterMutate();
    setSaving(false);
    if (!result.ok) setError(result.error);
    return result.ok ? null : result.error || 'Could not change the publish status';
  };

  const togglePublished = async () => {
    if (!canEditContent || !selection || selection.kind !== 'item') return;
    if (selection.item.published === false) {
      await runTogglePublished();
      return;
    }
    requestConfirm({
      title: 'Unpublish this item?',
      description: `${selection.item.title || 'This item'} stops being visible to learners until it is published again.`,
      confirmLabel: 'Unpublish',
      run: async () => {
        const failure = await runTogglePublished();
        if (failure) throw new Error(failure);
      },
    });
  };

  const hardDelete = () => {
    if (!canDeleteContent || !selection) return;
    setPendingDelete({
      kind: selection.kind,
      id:
        selection.kind === 'course'
          ? selection.course.id
          : selection.kind === 'topic'
            ? selection.topic.id
            : selection.item.id,
    });
  };

  const addCourse = () => {
    if (!canCreateContent) return;
    setCreateDraft({ type: 'course', id: '', title: '' });
  };

  const addTopic = useCallback(
    (course: ApiContentCourse) => {
      if (!canCreateContent) return;
      setCreateDraft({ type: 'topic', course, id: '', title: '' });
    },
    [canCreateContent],
  );

  const addItem = useCallback(
    (course: ApiContentCourse, topic: ApiContentTopic) => {
      if (!canCreateContent) return;
      setCreateDraft({ type: 'item', course, topic, id: '', title: '', kind: 'problem' });
    },
    [canCreateContent],
  );

  /**
   * After a create or duplicate: the new record is opened only while the
   * operator is still on the selection the action started from. One who picked
   * another row meanwhile (and may be typing in it) keeps it; they are told
   * where the new record went instead.
   */
  const leftCreatedFrom = (createdFrom: { selection: ContentSelection }, label: string) => {
    if (selectionRef.current === createdFrom.selection) return false;
    toast(`${label} was created — it is in the tree; your open record stays selected.`, 'info');
    return true;
  };

  const runCreateDraft = async (
    draft: NonNullable<typeof createDraft>,
    id: string,
    title: string,
  ) => {
    if (!canCreateContent) return;
    const createdFrom = { selection: selectionRef.current };
    setSaving(true);
    setError(null);
    try {
      if (draft.type === 'course') {
        const res = await createContentNode({
          type: 'course',
          id,
          title,
          sortOrder: courses.length,
        });
        if (
          !applyMutationResult(res, toast, {
            successMessage: 'Course created',
            onSuccess: () => {
              setCreateDraft(null);
            },
          })
        ) {
          setError(res.ok ? null : res.error);
          return;
        }
        const tree = await afterMutate({ createdFrom });
        if (leftCreatedFrom(createdFrom, `Course ${id}`)) return;
        const created = tree?.find((course) => course.id === id);
        if (created) selectCourse(created);
      } else if (draft.type === 'topic') {
        const res = await createContentNode({
          type: 'topic',
          id,
          courseId: draft.course.id,
          title,
          sortOrder: (draft.course.topics ?? []).length,
        });
        if (
          !applyMutationResult(res, toast, {
            successMessage: 'Topic created',
            onSuccess: () => {
              setExpanded((e) => ({ ...e, [draft.course.id]: true }));
              setCreateDraft(null);
            },
          })
        ) {
          setError(res.ok ? null : res.error);
          return;
        }
        const tree = await afterMutate({ createdFrom });
        if (leftCreatedFrom(createdFrom, `Topic ${id}`)) return;
        const createdCourse = tree?.find((course) => course.id === draft.course.id);
        const createdTopic = createdCourse?.topics?.find((topic) => topic.id === id);
        if (createdCourse && createdTopic) selectTopic(createdCourse, createdTopic);
      } else {
        const { kind, course, topic } = draft;
        const res = await createContentNode({
          type: 'item',
          id,
          courseId: course.id,
          topicId: topic.id,
          title,
          kind,
          sortOrder: (topic.items ?? []).length,
        });
        if (!res.ok) {
          toast(res.error, 'bad');
          setError(res.error);
          return;
        }
        toast('Item created', 'good');
        // Plain ids: the tree reads `expanded[topic.id]`, so a composite key
        // matched nothing and the item just created stayed out of sight.
        setExpanded((e) => ({ ...e, [course.id]: true, [topic.id]: true }));
        setCreateDraft(null);
        const tree = await afterMutate({ createdFrom });
        if (leftCreatedFrom(createdFrom, `Item ${id}`)) return;
        const createdCourse = tree?.find((row) => row.id === course.id);
        const createdTopic = createdCourse?.topics?.find((row) => row.id === topic.id);
        const createdItem = createdTopic?.items?.find((row) => row.id === id);
        if (createdCourse && createdTopic && createdItem) {
          await selectItem(createdCourse, createdTopic, createdItem);
        }
      }
    } finally {
      setSaving(false);
    }
  };

  // A copy is built from the saved item, never from unsaved edits, and is
  // always created as a draft (the create API never sets published_at).
  const duplicateItem = async () => {
    if (!canCreateContent || !selection || selection.kind !== 'item' || saving) return;
    const { course, topic, item } = selection;
    if (!topic) {
      toast('Only an item filed under a topic can be duplicated.', 'bad');
      return;
    }
    if (itemDirty || problemDirty || hasExternalDirty()) {
      toast('Save or discard this item’s changes before duplicating it.', 'bad');
      return;
    }
    if (itemBodyBlocked) {
      toast('The lesson body has not loaded yet, so it cannot be copied.', 'bad');
      return;
    }
    const taken = new Set<string>();
    for (const c of courses)
      for (const t of c.topics ?? []) for (const i of t.items ?? []) taken.add(i.id);
    const createdFrom = { selection: selectionRef.current };
    setSaving(true);
    setError(null);
    try {
      let lastError = '';
      for (const id of duplicateIdCandidates(item.id, taken)) {
        const built = duplicateItemBody(itemDraft, {
          id,
          courseId: course.id,
          topicId: topic.id,
          sortOrder: (topic.items ?? []).length,
        });
        if (!built.ok) {
          toast(built.error, 'bad');
          setError(built.error);
          return;
        }
        const res = await createItem(built.body);
        if (isIdConflict(res)) {
          lastError = res.ok ? '' : res.error;
          continue;
        }
        if (!res.ok) {
          toast(res.error, 'bad');
          setError(res.error);
          return;
        }
        toast(`Duplicated as ${id} (draft)`, 'good');
        setExpanded((e) => ({ ...e, [course.id]: true, [topic.id]: true }));
        const tree = await afterMutate({ createdFrom });
        if (leftCreatedFrom(createdFrom, `Copy ${id}`)) return;
        const nextCourse = tree?.find((row) => row.id === course.id);
        const nextTopic = nextCourse?.topics?.find((row) => row.id === topic.id);
        const created = nextTopic?.items?.find((row) => row.id === id);
        if (nextCourse && nextTopic && created) await selectItem(nextCourse, nextTopic, created);
        return;
      }
      const message = lastError || 'No free id for the copy.';
      toast(message, 'bad');
      setError(message);
    } finally {
      setSaving(false);
    }
  };

  const submitCreateDraft = () => {
    if (!canCreateContent || !createDraft) return;
    const draft = createDraft;
    const id = slugify(draft.id || draft.title);
    const title = draft.title.trim() || id;
    if (!id) {
      setError('Id / title required');
      return;
    }
    guardDiscard(() => void runCreateDraft(draft, id, title));
  };

  // One move at a time: a second click while the first's steps were in flight
  // interleaved its swaps with them, both computed from the same old order.
  const moveInFlight = useRef(false);

  const runMoveItem = async (
    course: ApiContentCourse,
    topic: ApiContentTopic,
    item: ApiContentItem,
    delta: -1 | 1,
  ) => {
    if (!canEditContent || moveInFlight.current) return;
    // The tree is handed the filtered courses, but the server swaps sort_order
    // against every sibling. Walking the unfiltered topic is what makes "move
    // down" step over a hidden archived row instead of trading places with it
    // and reporting success while nothing on screen changes.
    const siblings = [
      ...(courses.find((c) => c.id === course.id)?.topics?.find((t) => t.id === topic.id)?.items ??
        topic.items ??
        []),
    ].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.id.localeCompare(b.id));
    const idx = siblings.findIndex((i) => i.id === item.id);
    if (idx < 0) return;
    let steps = 0;
    for (let at = idx + delta; at >= 0 && at < siblings.length; at += delta) {
      if (showArchived || !siblings[at]!.archived) {
        steps = Math.abs(at - idx);
        break;
      }
    }
    if (steps === 0) return;
    moveInFlight.current = true;
    setSaving(true);
    setError(null);
    try {
      let res = await reorderItem(item.id, delta);
      for (let step = 1; step < steps && res.ok; step += 1) {
        res = await reorderItem(item.id, delta);
      }
      applyMutationResult(res, toast, { successMessage: 'Order updated' });
      // Each step is a relative swap, so a retry must start from the server's
      // order: a step that failed or timed out may still have landed, and a
      // retry computed from the old tree would move the item one place too far.
      await afterMutate();
      if (!res.ok) setError(res.error);
    } finally {
      moveInFlight.current = false;
      setSaving(false);
    }
  };

  // `runMoveItem` reads this render's `courses`/`showArchived`; the ref hands a
  // stable `moveItem` the same click-time closure the inline version captured.
  const runMoveItemRef = useRef(runMoveItem);
  runMoveItemRef.current = runMoveItem;
  const moveItem = useCallback(
    (course: ApiContentCourse, topic: ApiContentTopic, item: ApiContentItem, delta: -1 | 1) => {
      if (!canEditContent || (delta !== -1 && delta !== 1)) return;
      const run = runMoveItemRef.current;
      guardDiscard(() => void run(course, topic, item, delta));
    },
    [canEditContent, guardDiscard],
  );

  const runToggleProblemArchive = async (): Promise<string | null> => {
    if (!canEditContent || !problemDetail) return null;
    setSaving(true);
    setError(null);
    const res = problemDetail.archived
      ? await unarchiveProblem(problemDetail.id)
      : await archiveProblem(problemDetail.id);
    applyMutationResult(res, toast, {
      successMessage: problemDetail.archived ? 'Problem restored' : 'Problem archived',
    });
    // No trailing refetch of its own: it escaped `itemReq`, so switching items
    // mid-flight landed the old problem under the new item's editor — and the
    // rehydration below already refetches the problem for the live selection.
    if (res.ok) await afterMutate();
    setSaving(false);
    if (!res.ok) setError(res.error);
    return res.ok ? null : res.error || 'Could not change the archive state';
  };

  const toggleProblemArchive = () => {
    if (!canEditContent || !problemDetail) return;
    if (problemDetail.archived) {
      guardDiscard(() => void runToggleProblemArchive());
      return;
    }
    // Archiving the problem takes it off every item that links it, so it gets
    // the item Archive's confirmation instead of a one-click write.
    const label = problemDetail.title || problemDetail.id;
    guardDiscard(() =>
      requestConfirm({
        title: 'Archive this problem?',
        description: `${label} disappears from the learner catalog until it is restored.`,
        confirmLabel: 'Archive problem',
        run: async () => {
          const failure = await runToggleProblemArchive();
          if (failure) throw new Error(failure);
        },
      }),
    );
  };

  const hardDeleteProblem = () => {
    if (!canDeleteContent || !problemDetail) return;
    setPendingDelete({ kind: 'problem', id: problemDetail.id });
  };

  /**
   * Runs the delete the operator confirmed. Throws on failure so the shared
   * ConfirmDialog keeps the server's own message on screen instead of closing
   * over a silent no-op.
   */
  const confirmPendingDelete = async () => {
    if (!canDeleteContent || !pendingDelete) return;
    const { kind, id } = pendingDelete;
    setSaving(true);
    setError(null);
    const res =
      kind === 'course'
        ? await deleteCourse(id)
        : kind === 'topic'
          ? await deleteTopic(id)
          : kind === 'item'
            ? await deleteItem(id)
            : await deleteProblem(id);
    setSaving(false);
    if (!res.ok) throw new Error(res.error);
    toast(`${kind} deleted`, 'good');
    // Every kind clears the selection: re-selecting an item whose problem row is
    // gone refetches a 404 and paints the "could not load" error over a success.
    await afterMutate({ clearSelection: true });
  };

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
