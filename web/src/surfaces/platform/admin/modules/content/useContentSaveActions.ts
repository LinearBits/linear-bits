import { useRef, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import {
  pullAdminContentItem,
  pullAdminContentProblem,
  updateCourse,
  updateItem,
  updateProblem,
  updateTopic,
} from '@linearbits/shared/api/contentApi';
import { type ApiContentCourse, type ApiContentProblem } from '@linearbits/shared/api/types';
import { applyMutationResult, type ToastVariant } from '@admin/lib/mutationResult';
import { type SaveConflictRequest } from './adminUi';
import { normalizeLessonBodyPayload } from './lesson-editor/lessonAdapter';
import { animationsError } from './AnimationsEditor';
import {
  mapSolutions,
  sourceUrlError,
  validateCheckpointBody,
  type ContentSelection,
} from './contentSelection';
import {
  expectedVersion,
  isStaleWrite,
  jsonText,
  snapshotHasLessonBody,
  TITLE_REQUIRED,
  type AfterMutateOpts,
  type CourseDraft,
  type ItemDraft,
  type KeepDirtyDrafts,
  type ProblemDraft,
  type TopicDraft,
  type VersionedDraft,
} from './contentDraftTypes';

interface UseContentSaveActionsArgs {
  canEditContent: boolean;
  selection: ContentSelection;
  problemDetail: ApiContentProblem | null;
  courseDraft: CourseDraft;
  topicDraft: TopicDraft;
  itemDraft: ItemDraft;
  problemDraft: ProblemDraft;
  courseSnapshot: string;
  topicSnapshot: string;
  itemSnapshot: string;
  problemSnapshot: string;
  itemSavedSnapshot: string;
  itemBodyBlocked: boolean;
  itemDirty: boolean;
  problemDirty: boolean;
  baseVersion: MutableRefObject<Partial<Record<VersionedDraft, string | undefined>>>;
  dirtyRef: MutableRefObject<KeepDirtyDrafts>;
  snapshotRef: MutableRefObject<{
    course: string;
    topic: string;
    item: string;
    problem: string;
  }>;
  selectionRef: MutableRefObject<ContentSelection>;
  lessonEditorSaveBlocked: MutableRefObject<boolean>;
  hasExternalDirty: () => boolean;
  setSaving: Dispatch<SetStateAction<boolean>>;
  setError: Dispatch<SetStateAction<string | null>>;
  setExtraError: Dispatch<SetStateAction<string | null>>;
  setCourseSavedSnapshot: Dispatch<SetStateAction<string>>;
  setTopicSavedSnapshot: Dispatch<SetStateAction<string>>;
  setItemSavedSnapshot: Dispatch<SetStateAction<string>>;
  setProblemSavedSnapshot: Dispatch<SetStateAction<string>>;
  setProblemDetail: Dispatch<SetStateAction<ApiContentProblem | null>>;
  setProblemDraft: Dispatch<SetStateAction<ProblemDraft>>;
  toast: (message: string, variant?: ToastVariant) => void;
  load: () => Promise<ApiContentCourse[] | null>;
  afterMutate: (opts?: AfterMutateOpts) => Promise<ApiContentCourse[] | null>;
  rehydrateSelection: (
    tree: ApiContentCourse[],
    prev: ContentSelection,
    keep?: KeepDirtyDrafts,
  ) => Promise<void>;
  requestConflict: (next: SaveConflictRequest) => void;
}

export function useContentSaveActions(args: UseContentSaveActionsArgs) {
  const {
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
  } = args;

  const savingRef = useRef(false);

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
    if (savingRef.current || !canEditContent || !selection || selection.kind !== 'course') return;
    if (!courseDraft.title.trim()) {
      setError(TITLE_REQUIRED);
      toast(TITLE_REQUIRED, 'bad');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setError(null);
    const submitted = courseSnapshot;
    const courseId = selection.course.id;
    try {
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
      if (!res.ok) setError(res.error);
      if (isStaleWrite(res)) {
        offerConflict('course', async () => {
          const tree = await load();
          return tree ? (tree.find((c) => c.id === courseId) ?? null) : null;
        });
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const saveTopic = async () => {
    if (savingRef.current || !canEditContent || !selection || selection.kind !== 'topic') return;
    if (!topicDraft.title.trim()) {
      setError(TITLE_REQUIRED);
      toast(TITLE_REQUIRED, 'bad');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setError(null);
    const submitted = topicSnapshot;
    try {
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
      if (!res.ok) setError(res.error);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const runSaveItem = async ({ refresh = true }: { refresh?: boolean } = {}): Promise<boolean> => {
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
    if (!res.ok) setError(res.error);
    if (isStaleWrite(res)) offerConflict('item', () => pullAdminContentItem(itemId));
    return res.ok;
  };

  const saveItem = async (opts: { refresh?: boolean } = {}): Promise<boolean> => {
    if (savingRef.current) return false;
    savingRef.current = true;
    try {
      return await runSaveItem(opts);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const runSaveProblem = async ({
    refresh = true,
  }: { refresh?: boolean } = {}): Promise<boolean> => {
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
    if (!res.ok) setError(res.error);
    if (isStaleWrite(res)) offerConflict('problem', () => pullAdminContentProblem(problemId));
    return res.ok;
  };

  const saveProblem = async (opts: { refresh?: boolean } = {}): Promise<boolean> => {
    if (savingRef.current) return false;
    savingRef.current = true;
    try {
      return await runSaveProblem(opts);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  retrySave.current = {
    course: () => saveCourse(),
    item: () => saveItem(),
    problem: () => saveProblem(),
  };

  const saveLinkedEdits = async () => {
    if (savingRef.current || !canEditContent || !selection || selection.kind !== 'item') return;
    savingRef.current = true;
    try {
      if (itemDirty && !(await runSaveItem({ refresh: false }))) return;
      if (problemDirty && !(await runSaveProblem({ refresh: false }))) return;
      setSaving(true);
      await afterMutate({ preserveDirty: true });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return {
    saveCourse,
    saveTopic,
    saveItem,
    saveProblem,
    saveLinkedEdits,
  };
}
