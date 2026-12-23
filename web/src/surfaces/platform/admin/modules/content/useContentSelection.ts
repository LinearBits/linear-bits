import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import {
  pullAdminContentItem,
  pullAdminContentItemRevisions,
  pullAdminContentProblem,
} from '@linearbits/shared/api/contentApi';
import type {
  ApiContentCourse,
  ApiContentItem,
  ApiContentItemRevision,
  ApiContentProblem,
  ApiContentTopic,
} from '@linearbits/shared/api/types';
import type { useLatestRequest } from '@admin/lib/latestRequest';
import type { ContentSelection } from './contentSelection';
import {
  buildCourseDraft,
  buildItemDraft,
  buildProblemDraft,
  buildTopicDraft,
  jsonText,
  type CourseDraft,
  type ItemDraft,
  type KeepDirtyDrafts,
  type ProblemDraft,
  type TopicDraft,
  type VersionedDraft,
} from './contentDraftTypes';

export function useContentSelectionActions({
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
}: {
  itemReq: ReturnType<typeof useLatestRequest>;
  selection: ContentSelection;
  problemDetailRef: MutableRefObject<ApiContentProblem | null>;
  baseVersion: MutableRefObject<Partial<Record<VersionedDraft, string | undefined>>>;
  guardDiscard: (action: () => void) => void;
  setSelection: Dispatch<SetStateAction<ContentSelection>>;
  setCourseDraft: Dispatch<SetStateAction<CourseDraft>>;
  setTopicDraft: Dispatch<SetStateAction<TopicDraft>>;
  setItemDraft: Dispatch<SetStateAction<ItemDraft>>;
  setProblemDraft: Dispatch<SetStateAction<ProblemDraft>>;
  setCourseSavedSnapshot: Dispatch<SetStateAction<string>>;
  setTopicSavedSnapshot: Dispatch<SetStateAction<string>>;
  setItemSavedSnapshot: Dispatch<SetStateAction<string>>;
  setProblemSavedSnapshot: Dispatch<SetStateAction<string>>;
  setProblemDetail: Dispatch<SetStateAction<ApiContentProblem | null>>;
  setItemRevisions: Dispatch<SetStateAction<ApiContentItemRevision[]>>;
  setItemBodyBlocked: Dispatch<SetStateAction<boolean>>;
  setError: Dispatch<SetStateAction<string | null>>;
  setExtraError: Dispatch<SetStateAction<string | null>>;
}) {
  const selectCourse = useCallback(
    (course: ApiContentCourse, keep?: KeepDirtyDrafts) => {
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
    [
      baseVersion,
      itemReq,
      setCourseDraft,
      setCourseSavedSnapshot,
      setItemRevisions,
      setItemSavedSnapshot,
      setProblemDetail,
      setProblemSavedSnapshot,
      setSelection,
      setTopicSavedSnapshot,
    ],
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
    [
      itemReq,
      setCourseSavedSnapshot,
      setItemRevisions,
      setItemSavedSnapshot,
      setProblemDetail,
      setProblemSavedSnapshot,
      setSelection,
      setTopicDraft,
      setTopicSavedSnapshot,
    ],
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
          setError(
            `Could not load the stored lesson body for ${item.id}. Save stays disabled until it loads — use Refresh to retry.`,
          );
        }
      }
      const revisions = (await revisionPromise) ?? [];
      if (!itemReq.isLatest(reqId)) return;
      setItemRevisions(revisions);
    },
    [
      baseVersion,
      itemReq,
      problemDetailRef,
      setCourseSavedSnapshot,
      setError,
      setExtraError,
      setItemBodyBlocked,
      setItemDraft,
      setItemRevisions,
      setItemSavedSnapshot,
      setProblemDetail,
      setProblemDraft,
      setProblemSavedSnapshot,
      setSelection,
      setTopicSavedSnapshot,
    ],
  );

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
  }, [
    guardDiscard,
    itemReq,
    selection,
    setError,
    setExtraError,
    setItemRevisions,
    setProblemDetail,
    setSelection,
  ]);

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
    [selectCourse, selectTopic, selectItem, setSelection],
  );

  return {
    selectCourse,
    selectTopic,
    selectItem,
    requestSelectCourse,
    requestSelectTopic,
    requestSelectItem,
    requestClearSelection,
    rehydrateSelection,
  };
}
