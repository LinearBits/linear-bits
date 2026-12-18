import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { createItem } from '@linearbits/shared/api/contentApi';
import {
  type ApiContentCourse,
  type ApiContentItem,
  type ApiContentTopic,
} from '@linearbits/shared/api/types';
import { applyMutationResult, type ToastVariant } from '@admin/lib/mutationResult';
import { slugify } from '@admin/shell/forms/adminFormUi';
import { type ContentSelection } from './contentSelection';
import { createContentNode } from './createContentNode';
import { duplicateIdCandidates, duplicateItemBody, isIdConflict } from './duplicateItem';
import {
  type AfterMutateOpts,
  type CreateDraft,
  type ItemDraft,
  type KeepDirtyDrafts,
} from './contentDraftTypes';

interface UseContentCreateDuplicateArgs {
  canCreateContent: boolean;
  courses: ApiContentCourse[];
  selection: ContentSelection;
  selectionRef: MutableRefObject<ContentSelection>;
  saving: boolean;
  createDraft: CreateDraft | null;
  itemDraft: ItemDraft;
  itemDirty: boolean;
  problemDirty: boolean;
  itemBodyBlocked: boolean;
  hasExternalDirty: () => boolean;
  setCreateDraft: Dispatch<SetStateAction<CreateDraft | null>>;
  setExpanded: Dispatch<SetStateAction<Record<string, boolean>>>;
  setSaving: Dispatch<SetStateAction<boolean>>;
  setError: Dispatch<SetStateAction<string | null>>;
  toast: (message: string, variant?: ToastVariant) => void;
  guardDiscard: (run: () => void) => void;
  afterMutate: (opts?: AfterMutateOpts) => Promise<ApiContentCourse[] | null>;
  selectCourse: (course: ApiContentCourse, keep?: KeepDirtyDrafts) => void;
  selectTopic: (course: ApiContentCourse, topic: ApiContentTopic, keep?: KeepDirtyDrafts) => void;
  selectItem: (
    course: ApiContentCourse,
    topic: ApiContentTopic | null,
    item: ApiContentItem,
    keep?: KeepDirtyDrafts,
  ) => Promise<void>;
}

export function useContentCreateDuplicate(args: UseContentCreateDuplicateArgs) {
  const {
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
  } = args;

  const addCourse = () => {
    if (!canCreateContent) return;
    setCreateDraft({ type: 'course', id: '', title: '' });
  };

  const addTopic = useCallback(
    (course: ApiContentCourse) => {
      if (!canCreateContent) return;
      setCreateDraft({ type: 'topic', course, id: '', title: '' });
    },
    [canCreateContent, setCreateDraft],
  );

  const addItem = useCallback(
    (course: ApiContentCourse, topic: ApiContentTopic) => {
      if (!canCreateContent) return;
      setCreateDraft({ type: 'item', course, topic, id: '', title: '', kind: 'problem' });
    },
    [canCreateContent, setCreateDraft],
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

  const runCreateDraft = async (draft: CreateDraft, id: string, title: string) => {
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

  return {
    addCourse,
    addTopic,
    addItem,
    submitCreateDraft,
    duplicateItem,
  };
}
