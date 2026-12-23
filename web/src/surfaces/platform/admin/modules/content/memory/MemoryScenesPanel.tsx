import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  EyeIcon,
  EyeOffIcon,
  ImagesIcon,
  Loader2Icon,
  RefreshCwIcon,
  SearchIcon,
  ShieldCheckIcon,
} from 'lucide-react';
import { cn } from '@admin/lib/cn';
import { InfoButton } from '@admin/shell/InfoPopover';
import { StatCard, StatGrid } from '@admin/shell/StatCard';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { btnCls, dangerCls, Field, inputCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog, Dialog } from '@admin/shell/overlays';
import { useAdminPermission } from '@admin/shell/useAdminPermission';
import { useToast } from '@admin/shell/ToastProvider';
import {
  ContentEditorEmpty,
  ContentEditorLoadFailure,
  ContentEditorLoading,
  ContentEditorPagerBar,
  ContentEditorShell,
  ContentEditorToolbar,
  editorFailureMessage,
} from '../contentEditorChrome';
import {
  createAdminMemoryScene,
  fetchAdminMemoryScenes,
  publishAdminMemoryScene,
  reorderAdminMemoryScenes,
  setDefaultAdminMemoryScene,
  unpublishAdminMemoryScene,
  updateAdminMemoryScene,
  type AdminMemoryScene,
  type AdminMemorySceneCatalog,
  type AdminMemorySceneProblem,
  type AdminMemorySceneUpload,
} from './memoryScenesApi';
import { SceneEditor, type SceneDraft, type SceneEditorTarget } from './SceneEditor';
import { ProblemScenes } from './SceneCards';

const PAGE_SIZE = 16;

type StatusFilter = 'all' | 'unpublished' | 'missing';

type StatusTarget = {
  problem: AdminMemorySceneProblem;
  scene: AdminMemoryScene;
  /** true = publish to learners, false = unpublish. */
  publish: boolean;
};

type PendingEditorChange = {
  target: SceneEditorTarget | null;
};

/**
 * A 409 means the display versions on screen are stale, so every retry would
 * conflict again: the panel re-reads the stored order before saying so.
 */
function sceneConflictMessage(problem: AdminMemorySceneProblem) {
  return `The ${problem.problemTitle} scenes were changed elsewhere. They have been reloaded — review them and try again.`;
}

export function MemoryScenesPanel() {
  const { toast } = useToast();
  const canPublish = useAdminPermission('content', 'delete');
  const canEdit = useAdminPermission('content', 'edit');
  const request = useLatestRequest();
  const [catalog, setCatalog] = useState<AdminMemorySceneCatalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [page, setPage] = useState(0);
  const [pendingStatus, setPendingStatus] = useState<StatusTarget | null>(null);
  // A set: one problem finishing must not re-enable another's controls mid-save.
  const [reordering, setReordering] = useState<ReadonlySet<string>>(() => new Set());
  const [settingDefault, setSettingDefault] = useState('');
  const [editor, setEditor] = useState<SceneEditorTarget | null>(null);
  const [pendingEditorChange, setPendingEditorChange] = useState<PendingEditorChange | null>(null);
  // Each editor instance owns its draft; the revision remounts it on every
  // target change, including a discard back onto the same scene.
  const [editorRevision, setEditorRevision] = useState(0);
  // The editor target whose update came back 409. Held by identity so a stale
  // save finishing after the operator moved on cannot flag the next editor.
  const [conflictTarget, setConflictTarget] = useState<SceneEditorTarget | null>(null);
  const editorRef = useRef(editor);
  editorRef.current = editor;
  const editorDirtyRef = useRef(false);
  const noteEditorDirty = useCallback((dirty: boolean) => {
    editorDirtyRef.current = dirty;
  }, []);

  /** Resolves with this read's catalog once it is on screen, else null. */
  const load = useCallback(async (): Promise<AdminMemorySceneCatalog | null> => {
    const id = request.begin();
    setRefreshing(true);
    try {
      const next = await fetchAdminMemoryScenes();
      if (!request.isLatest(id)) return null;
      setCatalog(next);
      setError('');
      return next;
    } catch (loadError) {
      if (!request.isLatest(id)) return null;
      setError(editorFailureMessage(loadError, 'Scene Book could not be loaded'));
      return null;
    } finally {
      if (request.isLatest(id)) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [request]);

  useEffect(() => {
    void load();
    return () => {
      request.begin();
    };
  }, [load, request]);

  useEffect(() => setPage(0), [query, topic, statusFilter]);

  const topics = useMemo(() => {
    const values = new Map<string, string>();
    for (const problem of catalog?.problems ?? []) values.set(problem.topicId, problem.topicTitle);
    return [...values].sort((a, b) => a[1].localeCompare(b[1]));
  }, [catalog]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (catalog?.problems ?? []).filter((problem) => {
      if (topic && problem.topicId !== topic) return false;
      if (statusFilter === 'unpublished' && problem.scenes.every((scene) => scene.published)) {
        return false;
      }
      if (statusFilter === 'missing' && problem.scenes.some((scene) => scene.published)) {
        return false;
      }
      if (!q) return true;
      return [
        problem.problemId,
        problem.problemTitle,
        problem.topicTitle,
        ...problem.scenes.flatMap((scene) => [scene.id, scene.title, scene.trigger]),
      ].some((value) => value.toLowerCase().includes(q));
    });
  }, [catalog, query, topic, statusFilter]);

  // Problems the learner Scene Book leaves out: none of their scenes is published.
  const problemsWithoutScene = useMemo(
    () =>
      (catalog?.problems ?? []).filter(
        (problem) => !problem.scenes.some((scene) => scene.published),
      ).length,
    [catalog],
  );

  // Clamped, not stored: a write can shrink the filtered list under the
  // operator (publishing the last unpublished scene on the final page of an
  // "unpublished" filter), and an unclamped page then rendered "no matches"
  // over a list that still had rows on the pages before it.
  const currentPage = Math.min(page, Math.max(0, Math.ceil(filtered.length / PAGE_SIZE) - 1));
  const pageRows = useMemo(
    () => filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE),
    [filtered, currentPage],
  );

  const confirmStatus = async (reason: string) => {
    if (!pendingStatus) return;
    const { problem, scene, publish } = pendingStatus;
    const result = publish
      ? await publishAdminMemoryScene(problem.problemId, scene.id, reason)
      : await unpublishAdminMemoryScene(problem.problemId, scene.id, reason);
    if (!result.ok) throw new Error(result.error);
    toast(publish ? `${scene.title} published` : `${scene.title} unpublished`, 'good');
    await load();
  };

  const replaceProblem = useCallback((updated: AdminMemorySceneProblem) => {
    setCatalog((prev) =>
      prev
        ? {
            ...prev,
            problems: prev.problems.map((problem) =>
              problem.problemId === updated.problemId ? updated : problem,
            ),
          }
        : prev,
    );
  }, []);

  const rememberUpload = useCallback((upload: AdminMemorySceneUpload) => {
    setCatalog((prev) =>
      prev
        ? {
            ...prev,
            uploads: [upload, ...prev.uploads.filter((known) => known.src !== upload.src)],
          }
        : prev,
    );
  }, []);

  const reorderScenes = useCallback(
    async (problem: AdminMemorySceneProblem, nextActiveIds: string[]) => {
      const activeScenes = problem.scenes.filter((scene) => scene.published);
      const unpublishedScenes = problem.scenes.filter((scene) => !scene.published);
      const byId = new Map(activeScenes.map((scene) => [scene.id, scene] as const));
      const items = nextActiveIds.map((sceneId) => ({
        sceneId,
        expectedVersion: byId.get(sceneId)?.displayVersion ?? 0,
      }));
      const reordered = nextActiveIds
        .map((sceneId) => byId.get(sceneId))
        .filter((scene): scene is AdminMemoryScene => Boolean(scene));
      replaceProblem({ ...problem, scenes: [...reordered, ...unpublishedScenes] });
      setReordering((current) => new Set(current).add(problem.problemId));
      try {
        const result = await reorderAdminMemoryScenes(problem.problemId, items);
        if (!result.ok) {
          if (result.status === 409 && (await load())) {
            toast(sceneConflictMessage(problem), 'bad');
            return;
          }
          throw new Error(result.error);
        }
        replaceProblem(result.data);
      } catch (reorderError) {
        replaceProblem(problem);
        toast(editorFailureMessage(reorderError, 'Scene order could not be saved'), 'bad');
      } finally {
        setReordering((current) => {
          const next = new Set(current);
          next.delete(problem.problemId);
          return next;
        });
      }
    },
    [load, replaceProblem, toast],
  );

  const setDefaultScene = useCallback(
    async (problem: AdminMemorySceneProblem, scene: AdminMemoryScene) => {
      setSettingDefault(`${problem.problemId}/${scene.id}`);
      try {
        const result = await setDefaultAdminMemoryScene(
          problem.problemId,
          scene.id,
          scene.displayVersion,
        );
        if (!result.ok) {
          if (result.status === 409 && (await load())) {
            toast(sceneConflictMessage(problem), 'bad');
            return;
          }
          throw new Error(result.error);
        }
        replaceProblem(result.data);
        toast(`${scene.title} set as default`, 'good');
      } catch (setDefaultError) {
        toast(
          setDefaultError instanceof Error
            ? setDefaultError.message
            : 'Default scene could not be saved',
          'bad',
        );
      } finally {
        setSettingDefault('');
      }
    },
    [load, replaceProblem, toast],
  );

  const applyEditorChange = (target: SceneEditorTarget | null) => {
    setConflictTarget(null);
    setEditor(target);
    setEditorRevision((revision) => revision + 1);
  };

  const requestEditorChange = (target: SceneEditorTarget | null) => {
    if (editorDirtyRef.current) {
      setPendingEditorChange({ target });
      return;
    }
    applyEditorChange(target);
  };

  const openEditor = (problem: AdminMemorySceneProblem, scene?: AdminMemoryScene) => {
    requestEditorChange(scene ? { problem, scene } : { problem });
  };

  const closeEditor = () => {
    requestEditorChange(null);
  };

  const saveScene = async (draft: SceneDraft) => {
    if (!editor) return;
    const input = {
      title: draft.title.trim(),
      trigger: draft.trigger.trim(),
      story: draft.story.trim(),
      artSrc: draft.artSrc,
      motifIds: draft.motifIds,
      reason: draft.reason.trim(),
    };
    const result = editor.scene
      ? await updateAdminMemoryScene(editor.problem.problemId, editor.scene.id, {
          ...input,
          expectedVersion: editor.scene.version,
        })
      : await createAdminMemoryScene(editor.problem.problemId, {
          ...input,
          id: draft.id.trim(),
          publish: draft.publish,
        });
    if (!result.ok) {
      // Retrying with the same expectedVersion can only conflict again.
      if (editor.scene && result.status === 409) {
        setConflictTarget(editor);
        return;
      }
      throw new Error(result.error);
    }
    toast(
      editor.scene
        ? `${input.title} updated`
        : draft.publish
          ? `${input.title} published`
          : `${input.title} saved as an unpublished draft`,
      'good',
    );
    setEditor((current) => (current === editor ? null : current));
    await load();
  };

  /**
   * Recovery for a 409 on a scene update. Keeping the draft swaps in the
   * server's current scene (and its version) under the open editor without
   * remounting it and hands that scene back, so the editor can merge only the
   * fields the operator changed onto it; reloading theirs re-opens the editor
   * on the stored copy.
   */
  const resolveEditorConflict = async (keepDraft: boolean): Promise<AdminMemoryScene | null> => {
    const target = editorRef.current;
    const scene = target?.scene;
    if (!target || !scene) return null;
    const next = await load();
    const problem = next?.problems.find((p) => p.problemId === target.problem.problemId);
    const latest = problem?.scenes.find((s) => s.id === scene.id);
    if (!problem || !latest) {
      toast(
        next
          ? `${scene.title} is no longer in the Scene Book.`
          : 'The latest scene could not be loaded. Your draft is unchanged — try again.',
        'bad',
      );
      return null;
    }
    if (editorRef.current !== target) return null;
    if (keepDraft) {
      setConflictTarget(null);
      setEditor({ problem, scene: latest });
      return latest;
    }
    applyEditorChange({ problem, scene: latest });
    return null;
  };

  if (loading && !catalog) {
    return <ContentEditorLoading label="Loading Scene Book…" />;
  }

  if (!catalog) {
    return (
      <ContentEditorLoadFailure
        error={error}
        fallback="The Scene Book is unavailable."
        onRetry={() => void load()}
      />
    );
  }

  return (
    <ContentEditorShell
      toolbar={
        <ContentEditorToolbar error={error}>
          <div className="flex items-start gap-1.5 text-[11px] text-ink3">
            <ShieldCheckIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-good" aria-hidden />
            <span className="min-w-0 flex-1">
              Unpublishing the last published scene takes that problem out of the Scene Book until
              one is published again.
            </span>
            <InfoButton
              label="About Scene Book publishing"
              icon={ShieldCheckIcon}
              align="end"
              className="-my-1"
              info={{
                title: 'Scene Book publishing',
                summary:
                  'Changes reach learners on their next load and are audited; an unpublished scene stays here, ready to publish again.',
                points: [
                  'Drag published scenes by their grip to set the order learners see.',
                  'The default scene is the one shown first for its problem.',
                  'A publish or unpublish note rides into the audit log beside the action.',
                ],
                note: 'Publishing and unpublishing need full admin; editing, ordering and the default need Content Studio edit.',
              }}
            />
          </div>
          {canPublish ? null : (
            <p className="text-[11px] text-ink3">
              Full admin access is required to publish or unpublish scenes.
            </p>
          )}

          <StatGrid className="grid-cols-3 md:grid-cols-3 xl:grid-cols-3">
            <StatCard
              icon={ImagesIcon}
              label="Problems"
              value={catalog.totals.problems.toLocaleString()}
              sub={`${problemsWithoutScene.toLocaleString()} without a published scene`}
              {...(problemsWithoutScene > 0 ? { tone: 'warn' as const } : {})}
            />
            <StatCard
              icon={EyeIcon}
              label="Published"
              value={catalog.totals.active.toLocaleString()}
              tone="good"
              ring={{
                value: catalog.totals.active,
                max: catalog.totals.active + catalog.totals.deleted,
                label: 'Scenes published',
              }}
            />
            <StatCard
              icon={EyeOffIcon}
              label="Unpublished"
              value={catalog.totals.deleted.toLocaleString()}
              tone={catalog.totals.deleted > 0 ? 'warn' : 'neutral'}
            />
          </StatGrid>

          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_11rem_11rem_auto]">
            <label className="relative block">
              <span className="sr-only">Search Scene Book scenes</span>
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink3" />
              <input
                type="search"
                className={cn(inputCls, 'pl-9')}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Problem, scene, or trigger"
              />
            </label>
            <label>
              <span className="sr-only">Filter by topic</span>
              <select
                className={inputCls}
                value={topic}
                onChange={(event) => setTopic(event.target.value)}
              >
                <option value="">All topics</option>
                {topics.map(([id, title]) => (
                  <option key={id} value={id}>
                    {title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="sr-only">Filter by publish status</span>
              <select
                className={inputCls}
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
              >
                <option value="all">All scenes</option>
                <option value="unpublished">Has unpublished scenes</option>
                <option value="missing">No published scene</option>
              </select>
            </label>
            <button
              tabIndex={refreshing ? -1 : 0}
              type="button"
              className={btnCls}
              disabled={refreshing}
              onClick={() => void load()}
            >
              <RefreshCwIcon className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} /> Refresh
            </button>
          </div>
        </ContentEditorToolbar>
      }
      overlay={
        editor ? (
          <SceneEditor
            key={editorRevision}
            target={editor}
            assets={catalog.assets}
            uploads={catalog.uploads}
            onUploaded={rememberUpload}
            onDirtyChange={noteEditorDirty}
            onCancel={closeEditor}
            onSave={saveScene}
            conflict={
              conflictTarget !== null && conflictTarget === editor
                ? {
                    onKeepMine: () => resolveEditorConflict(true),
                    onReloadTheirs: async () => {
                      await resolveEditorConflict(false);
                    },
                  }
                : null
            }
          />
        ) : null
      }
      pager={
        <ContentEditorPagerBar
          total={filtered.length}
          page={currentPage}
          pageSize={PAGE_SIZE}
          onPage={setPage}
        />
      }
      footer={
        <>
          {pendingStatus ? (
            <SceneStatusDialog
              target={pendingStatus}
              onClose={() => setPendingStatus(null)}
              onConfirm={confirmStatus}
            />
          ) : null}
          {pendingEditorChange ? (
            <ConfirmDialog
              open
              onClose={() => setPendingEditorChange(null)}
              title="Discard unsaved scene changes?"
              description="Your draft has not been saved. Discard it and continue?"
              confirmLabel="Discard changes"
              destructive
              onConfirm={() => applyEditorChange(pendingEditorChange.target)}
            />
          ) : null}
        </>
      }
    >
      {pageRows.length === 0 ? (
        <ContentEditorEmpty>No Scene Book scenes match these filters.</ContentEditorEmpty>
      ) : (
        <div className="space-y-3">
          {pageRows.map((problem) => (
            <ProblemScenes
              key={`${problem.topicId}/${problem.problemId}`}
              problem={problem}
              canCreate={canPublish}
              canEdit={canEdit}
              canPublish={canPublish}
              reordering={reordering}
              settingDefault={settingDefault}
              onStatus={(scene, publish) => setPendingStatus({ problem, scene, publish })}
              onCreate={() => openEditor(problem)}
              onEdit={(scene) => openEditor(problem, scene)}
              onReorder={(nextActiveIds) => void reorderScenes(problem, nextActiveIds)}
              onSetDefault={(scene) => void setDefaultScene(problem, scene)}
            />
          ))}
        </div>
      )}
    </ContentEditorShell>
  );
}

/**
 * Publish or unpublish one scene. The note is optional; it rides into the
 * audit log beside the action, which is where "why did this come down?" gets
 * answered later.
 */
function SceneStatusDialog({
  target,
  onClose,
  onConfirm,
}: {
  target: StatusTarget;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const { problem, scene, publish } = target;
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lastPublished = !publish && problem.activeCount <= 1;
  const description = publish
    ? `Learners will see ${scene.title} on ${problem.problemTitle} in the Scene Book on their next load.`
    : lastPublished
      ? `This is the only published scene for ${problem.problemTitle}. Unpublishing it removes that problem from the learner Scene Book until a scene is published again. The scene stays here and can be published again.`
      : `This hides ${scene.title} from every learner. It stays here with its artwork and history, and can be published again at any time.`;
  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      await onConfirm(reason);
      onClose();
    } catch (statusError) {
      setError(
        statusError instanceof Error
          ? statusError.message
          : publish
            ? 'Scene could not be published'
            : 'Scene could not be unpublished',
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      onClose={busy ? () => undefined : onClose}
      title={publish ? `Publish ${scene.title}?` : `Unpublish ${scene.title}?`}
      description={description}
      footer={
        <>
          <button
            tabIndex={busy ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            tabIndex={busy ? -1 : 0}
            type="button"
            className={publish ? primaryBtnCls : dangerCls}
            disabled={busy}
            onClick={() => void submit()}
          >
            {busy ? (
              <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
            ) : publish ? (
              <EyeIcon className="h-3.5 w-3.5" />
            ) : (
              <EyeOffIcon className="h-3.5 w-3.5" />
            )}
            {publish ? 'Publish scene' : 'Unpublish scene'}
          </button>
        </>
      }
    >
      <Field label="Audit note (optional)">
        <textarea
          className={cn(inputCls, 'min-h-16 resize-y')}
          value={reason}
          disabled={busy}
          maxLength={500}
          placeholder={publish ? 'Why this scene is ready' : 'Why this scene is coming down'}
          onChange={(event) => setReason(event.target.value)}
        />
      </Field>
      {error ? (
        <p role="alert" className="mt-2 text-xs text-bad">
          {error}
        </p>
      ) : null}
    </Dialog>
  );
}
