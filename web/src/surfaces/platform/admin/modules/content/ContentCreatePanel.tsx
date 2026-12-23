import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import { Loader2Icon, PlusIcon } from 'lucide-react';
import { type ApiContentCourse } from '@linearbits/shared/api/types';
import { applyMutationResult } from '@admin/lib/mutationResult';
import { useToast } from '@admin/shell/ToastProvider';
import { useAdminPermission } from '@admin/shell/useAdminPermission';
import {
  btnCls,
  Field,
  inputCls,
  LoadingLine,
  primaryBtnCls,
  slugify,
} from '@admin/shell/forms/adminFormUi';
import { consoleChrome } from '@admin/shell/console';
import {
  invalidateAdminCatalogPull,
  pullAdminCatalogShared,
  refreshAdminCatalog,
} from './contentSelection';
import { createContentNode } from './createContentNode';
import { ContentBulkImportPanel } from './ContentBulkImportPanel';
import BlockEditor from '@linearbits/block-editor/BlockEditor';
import type { Block } from '@linearbits/block-editor/types';
import {
  blockEditorToLessonBlocks,
  LESSON_BLOCK_EDITOR_TYPES,
} from './lesson-editor/lessonAdapter';

/**
 * The block editor sits inside the create form, and its plugin buttons carry no
 * `type` (so they submit) while Enter in its inputs submits implicitly: either
 * created the item mid-draft. Neither reaches the form from in here.
 */
function keepClickFromSubmitting(event: MouseEvent<HTMLElement>) {
  const button = (event.target as Element).closest('button');
  if (button?.type === 'submit' && event.currentTarget.contains(button)) event.preventDefault();
}

function keepEnterFromSubmitting(event: KeyboardEvent<HTMLElement>) {
  if (
    event.key === 'Enter' &&
    !event.nativeEvent.isComposing &&
    event.target instanceof HTMLInputElement
  ) {
    event.preventDefault();
  }
}

export function ContentCreatePanel() {
  const { toast } = useToast();
  const canCreateContent = useAdminPermission('content', 'create');
  const [mode, setMode] = useState<'course' | 'topic' | 'item'>('course');
  const [id, setId] = useState('');
  const [title, setTitle] = useState('');
  const [courseId, setCourseId] = useState('');
  const [topicId, setTopicId] = useState('');
  const courseIdRef = useRef('');
  courseIdRef.current = courseId;
  const [kind, setKind] = useState<'problem' | 'reading' | 'quiz'>('problem');
  // New problem items default to Free across all difficulties.
  const [free, setFree] = useState(true);
  const [composeWithBlockEditor, setComposeWithBlockEditor] = useState(false);
  const [initialBlocks, setInitialBlocks] = useState<Block[]>([]);
  const [slugEdited, setSlugEdited] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [noteIsError, setNoteIsError] = useState(false);
  const [courses, setCourses] = useState<ApiContentCourse[]>([]);
  // pullAdminContentCatalog resolves null on any failure (network, 401, 500) — data ?? []
  // used to fold that silently into "no courses exist yet", so a failed fetch rendered an
  // empty, unremarkable course dropdown with no sign anything was wrong.
  const [catalogError, setCatalogError] = useState(false);
  const [catalogLoading, setCatalogLoading] = useState(true);

  // The console already holds the catalog, so the parent ids are picked, not
  // typed — a mistyped FK is the one failure this form used to invite.
  useEffect(() => {
    let alive = true;
    // Each refresh event starts a new pull, and an invalidated earlier one is not
    // joined — so an older pull can land last and repaint the pre-write catalog.
    let latest = 0;
    const load = () => {
      const seq = ++latest;
      const current = () => alive && seq === latest;
      setCatalogLoading(true);
      void pullAdminCatalogShared()
        .then((data) => {
          if (!current()) return;
          const next = data ?? [];
          setCatalogError(data == null);
          setCourses(next);
          const nextCourse = next.find((c) => c.id === courseIdRef.current) ?? next[0];
          setCourseId(nextCourse?.id ?? '');
          setTopicId((prev) =>
            prev && nextCourse?.topics?.some((t) => t.id === prev)
              ? prev
              : (nextCourse?.topics?.[0]?.id ?? ''),
          );
        })
        .catch(() => {
          if (!current()) return;
          setCatalogError(true);
          setCourses([]);
        })
        .finally(() => {
          if (current()) setCatalogLoading(false);
        });
    };
    load();
    window.addEventListener('linear-pad-admin-catalog-refresh', load);
    return () => {
      alive = false;
      window.removeEventListener('linear-pad-admin-catalog-refresh', load);
    };
  }, []);

  const topics = courses.find((course) => course.id === courseId)?.topics ?? [];
  const selectedTopic = topics.find((topic) => topic.id === topicId);
  const needsCatalog = mode !== 'course';

  const announceCreated = (label: string) => {
    refreshAdminCatalog();
    setNote(`${label} created.`);
    setNoteIsError(false);
    setId('');
    setTitle('');
    setSlugEdited(false);
    setInitialBlocks([]);
    setFree(true);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canCreateContent) return;
    const slug = slugify(id || title);
    if (!slug || !title.trim() || busy) return;
    if (mode === 'topic' && !courseId) {
      setNote('Select a course');
      setNoteIsError(true);
      return;
    }
    if (mode === 'item' && (!topicId || !courseId)) {
      setNote('Select a course and a topic');
      setNoteIsError(true);
      return;
    }
    setBusy(true);
    setNote(null);
    setNoteIsError(false);
    try {
      const result = await createContentNode(
        mode === 'course'
          ? { type: 'course', id: slug, title: title.trim(), sortOrder: courses.length }
          : mode === 'topic'
            ? {
                type: 'topic',
                id: slug,
                title: title.trim(),
                courseId,
                sortOrder: topics.length,
              }
            : {
                type: 'item',
                id: slug,
                title: title.trim(),
                courseId,
                topicId,
                kind,
                ...(kind === 'problem'
                  ? { access: free ? ('free' as const) : ('pro' as const) }
                  : {}),
                sortOrder: (selectedTopic?.items ?? []).length,
                ...(kind === 'reading' && composeWithBlockEditor && initialBlocks.length > 0
                  ? { lessonBody: { blocks: blockEditorToLessonBlocks(initialBlocks) } }
                  : {}),
              },
      );
      const label = mode === 'course' ? 'Course' : mode === 'topic' ? 'Topic' : 'Item';
      applyMutationResult(result, toast, {
        successMessage: `${label} created`,
        onSuccess: () => announceCreated(label),
      });
      if (!result.ok) {
        setNote(result.error);
        setNoteIsError(true);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : `Could not create ${mode}`;
      setNote(message);
      setNoteIsError(true);
      toast(message, 'bad');
    } finally {
      setBusy(false);
    }
  };

  if (!canCreateContent) return null;

  return [
    <form key="guided-create" className="space-y-2" onSubmit={(e) => void submit(e)}>
      <p className={consoleChrome.metaLabel}>Guided create</p>
      <div className="grid grid-cols-3 gap-1" role="group" aria-label="Content type to create">
        {(['course', 'topic', 'item'] as const).map((m) => (
          <button
            tabIndex={busy ? -1 : 0}
            key={m}
            type="button"
            className={btnCls}
            disabled={busy}
            onClick={() => {
              setMode(m);
              setNote(null);
              setNoteIsError(false);
            }}
            style={mode === m ? { borderColor: 'var(--accent)' } : undefined}
            aria-pressed={mode === m}
          >
            {m}
          </button>
        ))}
      </div>
      {needsCatalog && catalogLoading ? <LoadingLine as="p">Loading courses…</LoadingLine> : null}
      {needsCatalog && catalogError ? (
        <p role="alert" className="flex flex-wrap items-center gap-2 text-xs text-bad">
          Couldn't load courses.
          <button
            tabIndex={0}
            type="button"
            className="font-semibold underline underline-offset-2"
            onClick={() => {
              // A retry is a read, not a write: `refreshAdminCatalog` would also
              // tell every open learner tab the catalog changed.
              invalidateAdminCatalogPull();
              window.dispatchEvent(new Event('linear-pad-admin-catalog-refresh'));
            }}
          >
            Retry
          </button>
        </p>
      ) : null}
      <Field label="Title">
        <input
          className={inputCls}
          value={title}
          disabled={busy}
          onChange={(e) => {
            setTitle(e.target.value);
            if (!slugEdited) setId(slugify(e.target.value));
          }}
          required
        />
      </Field>
      <Field label="Id (slug)">
        <input
          className={inputCls}
          value={id}
          disabled={busy}
          onChange={(e) => {
            setId(e.target.value);
            setSlugEdited(true);
          }}
          required
        />
      </Field>
      {mode === 'topic' || mode === 'item' ? (
        <Field label="Course">
          <select
            className={inputCls}
            value={courseId}
            onChange={(e) => {
              const nextId = e.target.value;
              setCourseId(nextId);
              setTopicId(courses.find((c) => c.id === nextId)?.topics?.[0]?.id ?? '');
            }}
            disabled={busy || catalogLoading || catalogError}
            required
          >
            {!courseId ? <option value="">Select a course</option> : null}
            {courses.map((course) => (
              <option key={course.id} value={course.id}>
                {course.title}
              </option>
            ))}
          </select>
        </Field>
      ) : null}
      {mode === 'item' ? (
        <>
          <Field label="Topic">
            <select
              className={inputCls}
              value={topicId}
              onChange={(e) => setTopicId(e.target.value)}
              disabled={!courseId || busy || catalogLoading || catalogError}
              required
            >
              {!topicId ? <option value="">Select a topic</option> : null}
              {topics.map((topic) => (
                <option key={topic.id} value={topic.id}>
                  {topic.title}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Kind">
            <select
              className={inputCls}
              value={kind}
              disabled={busy}
              onChange={(e) => setKind(e.target.value as typeof kind)}
            >
              <option value="problem">problem</option>
              <option value="reading">reading</option>
              <option value="quiz">quiz</option>
            </select>
          </Field>
          {kind === 'problem' ? (
            <label className="flex items-center gap-2 text-xs text-ink2">
              <input
                type="checkbox"
                checked={free}
                disabled={busy}
                onChange={(e) => setFree(e.target.checked)}
              />
              Free problem (default across all difficulties; uncheck to restrict to Pro)
            </label>
          ) : null}
          {kind === 'reading' ? (
            <div className="space-y-1.5">
              <button
                tabIndex={0}
                type="button"
                className={btnCls}
                aria-pressed={composeWithBlockEditor}
                onClick={() => setComposeWithBlockEditor((prev) => !prev)}
              >
                {composeWithBlockEditor
                  ? 'Hide Block Editor draft'
                  : 'Write initial lesson in Block Editor'}
              </button>
              {composeWithBlockEditor ? (
                <div
                  aria-label="Initial reading block editor"
                  className="rounded-lg border border-edge bg-panel p-2 text-ink"
                  onClickCapture={keepClickFromSubmitting}
                  onKeyDownCapture={keepEnterFromSubmitting}
                >
                  <BlockEditor
                    value={initialBlocks}
                    allowedTypes={LESSON_BLOCK_EDITOR_TYPES}
                    onChange={setInitialBlocks}
                    flushOnBlur
                  />
                </div>
              ) : null}
            </div>
          ) : null}
        </>
      ) : null}
      <button
        tabIndex={busy || (needsCatalog && (catalogLoading || catalogError)) ? -1 : 0}
        type="submit"
        className={primaryBtnCls}
        disabled={busy || (needsCatalog && (catalogLoading || catalogError))}
      >
        {busy ? <Loader2Icon className="h-3 w-3 animate-spin" /> : <PlusIcon className="h-3 w-3" />}
        Create {mode}
      </button>
      {note ? (
        <p
          role={noteIsError ? 'alert' : 'status'}
          className={noteIsError ? 'text-xs text-bad' : 'text-xs text-ink3'}
        >
          {note}
        </p>
      ) : null}
    </form>,
    <ContentBulkImportPanel key="bulk-import" />,
  ];
}
