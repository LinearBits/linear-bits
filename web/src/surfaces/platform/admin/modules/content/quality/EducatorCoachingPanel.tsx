import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  MessageSquareTextIcon,
  RefreshCwIcon,
  SearchIcon,
  ShieldCheckIcon,
  Trash2Icon,
  UsersRoundIcon,
} from 'lucide-react';
// Focused subpath rather than the `@linearbits/shared` barrel: this panel is the
// coaching client's only importer in this app, and reaching it through the
// barrel is what let rollup pull a shared module into the Content Studio chunk —
// after which the barrel chunk statically imported the console, putting heavy
// admin rich-editor dependencies on the learner's first load. The chunk pin in vite.config.ts
// (`shared-boot`) is the belt; this is the braces.
import {
  createCoachingNote,
  createEducatorAssignment,
  deleteCoachingNote,
  pullEducatorLearner,
  pullEducatorLearners,
  updateEducatorAssignment,
} from '@linearbits/shared/api/coachingApi';
import type {
  Assignment,
  EducatorLearner,
  EducatorLearnerDetail,
} from '@linearbits/shared/api/learningContracts';
import { cn } from '@linearbits/shared/ui/cn';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { InfoButton } from '@admin/shell/InfoPopover';
import { ConfirmDialog } from '@admin/shell/overlays';
import {
  LoadingLine,
  btnCls,
  dangerCls,
  inputCls,
  primaryBtnCls,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { useToast } from '@admin/shell/ToastProvider';
import { applyMutationResult, type MutationResult } from '@admin/lib/mutationResult';
import {
  assignmentItems,
  AssignmentsSection,
  dueDateValue,
  emptyDraft,
  EvidenceSection,
  readableDate,
  ScopeLocked,
  sectionCls,
  type CoachingDraft,
} from './EducatorCoachingSections';

export function EducatorCoachingPanel() {
  const { toast } = useToast();
  const listReq = useLatestRequest();
  const detailReq = useLatestRequest();
  const [learners, setLearners] = useState<EducatorLearner[]>([]);
  const [selectedLearnerId, setSelectedLearnerId] = useState('');
  const [listVersion, setListVersion] = useState(0);
  const [detail, setDetail] = useState<EducatorLearnerDetail | null>(null);
  const [search, setSearch] = useState('');
  const [listLoading, setListLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draftState, setDraftState] = useState<CoachingDraft>(() => emptyDraft(''));
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const draft =
    draftState.learnerId === selectedLearnerId ? draftState : emptyDraft(selectedLearnerId);
  const patchDraft = (patch: Partial<Omit<CoachingDraft, 'learnerId'>>) =>
    setDraftState((current) => ({
      ...(current.learnerId === selectedLearnerId ? current : emptyDraft(selectedLearnerId)),
      ...patch,
    }));
  useUnsavedChangesWarning(
    Boolean(draft.title.trim() || draft.itemIds.trim() || draft.dueAt || draft.note.trim()),
  );

  const loadLearners = useCallback(async () => {
    const reqId = listReq.begin();
    detailReq.begin();
    setDetail(null);
    setDetailLoading(false);
    setListLoading(true);
    setError(null);
    const next = await pullEducatorLearners();
    if (!listReq.isLatest(reqId)) return;
    if (!next) {
      setLearners([]);
      setSelectedLearnerId('');
      setError('Learners are unavailable. Confirm this account has content-editor access.');
      setListLoading(false);
      return;
    }
    setLearners(next);
    setSelectedLearnerId((current) => {
      if (current && next.some((learner) => learner.id === current)) return current;
      return next[0]?.id ?? '';
    });
    setListVersion((current) => current + 1);
    setListLoading(false);
  }, [detailReq, listReq]);

  /**
   * Reads one learner's share. The current detail stays on screen while a
   * post-write refresh is in flight: unmounting it took the focused control
   * (Save note, Assign, a status select) with it after every write.
   */
  const loadDetail = useCallback(
    async (learnerId: string) => {
      const reqId = detailReq.begin();
      if (!learnerId) {
        setDetail(null);
        setDetailLoading(false);
        return;
      }
      setDetailLoading(true);
      setError(null);
      const next = await pullEducatorLearner(learnerId);
      if (!detailReq.isLatest(reqId)) return;
      setDetail(next);
      if (!next) setError('This learner record could not be loaded.');
      setDetailLoading(false);
    },
    [detailReq],
  );

  useEffect(() => {
    void loadLearners();
  }, [loadLearners]);

  useEffect(() => {
    void loadDetail(selectedLearnerId);
  }, [loadDetail, selectedLearnerId, listVersion]);

  const visibleLearners = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return learners;
    const matches = learners.filter(
      (learner) =>
        learner.displayName.toLowerCase().includes(query) ||
        learner.id.toLowerCase().includes(query),
    );
    // The selected learner stays in the list even when the query excludes them:
    // otherwise the picker goes blank while assignments and notes below still
    // belong to — and are still written against — that now-unnamed learner.
    const selected = learners.find((learner) => learner.id === selectedLearnerId);
    if (selected && !matches.some((learner) => learner.id === selected.id)) {
      return [selected, ...matches];
    }
    return matches;
  }, [learners, search, selectedLearnerId]);

  const sharedScopes = detail?.sharing.scopes ?? [];

  const refreshSelected = useCallback(async () => {
    if (selectedLearnerId) await loadDetail(selectedLearnerId);
  }, [loadDetail, selectedLearnerId]);

  /** Runs one coaching write; on success re-reads the learner's share. */
  const runWrite = async <T,>(
    run: () => Promise<MutationResult<T>>,
    successMessage: string,
    onSuccess?: () => void,
  ) => {
    setWorking(true);
    setError(null);
    const result = await run();
    setWorking(false);
    applyMutationResult(result, toast, { successMessage });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSuccess?.();
    await refreshSelected();
  };

  const addAssignment = () => {
    const itemIds = assignmentItems(draft.itemIds);
    if (!selectedLearnerId || !draft.title.trim() || itemIds.length === 0) {
      setError('Assignment title and at least one catalog item ID are required.');
      return;
    }
    const dueAt = dueDateValue(draft.dueAt);
    void runWrite(
      () =>
        createEducatorAssignment({
          learnerId: selectedLearnerId,
          title: draft.title.trim(),
          itemIds,
          ...(dueAt ? { dueAt } : {}),
        }),
      'Assignment added',
      () => patchDraft({ title: '', itemIds: '', dueAt: '' }),
    );
  };

  // Educators may move an assignment between assigned and in progress only;
  // completed and cancelled belong to the learner.
  const setAssignmentStatus = (assignment: Assignment, status: 'assigned' | 'in_progress') =>
    void runWrite(
      () =>
        updateEducatorAssignment(assignment.id, {
          learnerId: assignment.learnerId,
          title: assignment.title,
          itemIds: assignment.itemIds,
          ...(assignment.dueAt ? { dueAt: assignment.dueAt } : {}),
          status,
        }),
      'Assignment status updated',
    );

  const addNote = () => {
    if (!selectedLearnerId || !draft.note.trim()) return;
    void runWrite(
      () => createCoachingNote(selectedLearnerId, draft.note.trim()),
      'Note saved',
      () => patchDraft({ note: '' }),
    );
  };

  const removeNote = async (noteId: string) => {
    setWorking(true);
    setError(null);
    try {
      const result = await deleteCoachingNote(noteId);
      if (!result.ok) throw new Error(result.error);
      toast('Note deleted', 'good');
      await refreshSelected();
    } catch (deleteError) {
      const failure =
        deleteError instanceof Error ? deleteError : new Error('Could not delete coaching note');
      setError(failure.message);
      toast(failure.message, 'bad');
      throw failure;
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 overflow-auto p-1">
      <div className="space-y-2 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_50%,transparent)] p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1">
            <h2 className="text-sm font-semibold text-ink">Learner coaching</h2>
            <InfoButton
              label="About Learner coaching"
              icon={UsersRoundIcon}
              info={{
                title: 'Learner coaching',
                summary:
                  'Learners who granted you coaching access; each section follows their chosen scopes.',
                points: [
                  'Search by name or id, then pick a learner.',
                  'Assignments need the assignments scope, notes the notes scope, evidence the progress, assessments or reviews scopes.',
                  'Refresh re-reads the share list and clears loaded detail.',
                ],
                note: 'Source code, mistakes, personal notes and reflections stay private to the learner.',
              }}
            />
            <span className="ms-1 text-[11px] tabular-nums text-ink3">
              {listLoading ? '' : `${learners.length} shared`}
            </span>
          </div>
          <button
            tabIndex={listLoading || working ? -1 : 0}
            type="button"
            className={btnCls}
            onClick={() => void loadLearners()}
            disabled={listLoading || working}
          >
            <RefreshCwIcon className={cn('h-3.5 w-3.5', listLoading && 'animate-spin')} />
            Refresh
          </button>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="relative block">
            <span className="sr-only">Search learners</span>
            <SearchIcon
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink3"
              aria-hidden
            />
            <input
              className={cn(inputCls, 'pl-8')}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search learners by name or ID"
            />
          </label>
          <select
            className={inputCls}
            aria-label="Selected learner"
            value={selectedLearnerId}
            onChange={(event) => {
              detailReq.begin();
              setDetail(null);
              setPendingDeleteId(null);
              setSelectedLearnerId(event.target.value);
            }}
            disabled={listLoading || working || visibleLearners.length === 0}
          >
            {visibleLearners.length === 0 ? <option value="">No matching learners</option> : null}
            {visibleLearners.map((learner) => (
              <option key={learner.id} value={learner.id}>
                {learner.displayName} · {learner.sharingScopes.join(', ')}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-[color:color-mix(in_srgb,var(--bad)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] px-3 py-2 text-xs text-bad"
        >
          {error}
        </div>
      ) : null}

      {listLoading || (detailLoading && !detail) ? (
        <LoadingLine>{listLoading ? 'Loading learners…' : 'Loading learner detail…'}</LoadingLine>
      ) : null}

      {!listLoading && detail ? (
        <>
          {/* Both learner queries require a share row with at least one scope, so
              a loaded detail is always a shared one — there is no private branch
              to render, only which scopes were granted. */}
          <p className="flex items-start gap-2 rounded-lg border border-[color:color-mix(in_srgb,var(--good)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--good)_10%,transparent)] px-3 py-2 text-good">
            <ShieldCheckIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="min-w-0">
              <span className="block text-xs font-semibold">
                Learner shared: {sharedScopes.join(', ')}
              </span>
              <span className="block text-[11px] opacity-80">
                Source code, mistakes, personal notes, and reflections stay private.
              </span>
            </span>
          </p>

          <div className="grid grid-cols-1 gap-2 xl:grid-cols-2">
            <AssignmentsSection
              detail={detail}
              enabled={sharedScopes.includes('assignments')}
              working={working}
              draft={draft}
              onDraft={patchDraft}
              onAssign={addAssignment}
              onStatus={setAssignmentStatus}
            />
            <EvidenceSection detail={detail} scopes={sharedScopes} />
          </div>

          <section className={sectionCls}>
            <div className="flex items-center gap-2">
              <MessageSquareTextIcon className="h-4 w-4 text-accent" aria-hidden />
              <h3 className="text-sm font-semibold text-ink">Private coaching notes</h3>
              <InfoButton
                label="About private coaching notes"
                icon={MessageSquareTextIcon}
                info={{
                  title: 'Private coaching notes',
                  summary: 'Only you see these; never in telemetry or AI prompts.',
                  points: [
                    'Delete removes a note for good; nothing else about the learner changes.',
                  ],
                }}
              />
            </div>
            {sharedScopes.includes('notes') ? (
              <>
                <textarea
                  aria-label="Coaching note"
                  className={cn(inputCls, 'min-h-16')}
                  value={draft.note}
                  onChange={(event) => patchDraft({ note: event.target.value })}
                  placeholder="Write a concise coaching note"
                />
                <button
                  tabIndex={0}
                  type="button"
                  className={primaryBtnCls}
                  disabled={working || !draft.note.trim()}
                  onClick={addNote}
                >
                  <MessageSquareTextIcon className="h-3.5 w-3.5" />
                  Save note
                </button>
                <div className="space-y-1">
                  {detail.coachingNotes.map((note) => (
                    <article
                      key={note.id}
                      className="flex items-start justify-between gap-2 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_50%,transparent)] px-2 py-1.5"
                    >
                      <div className="min-w-0">
                        <p className="whitespace-pre-wrap break-words text-xs text-ink">
                          {note.body}
                        </p>
                        <p className="text-[11px] text-ink3">
                          Updated {readableDate(note.updatedAt)}
                        </p>
                      </div>
                      <button
                        tabIndex={working ? -1 : 0}
                        type="button"
                        className={cn(dangerCls, 'w-8 shrink-0 px-0')}
                        aria-label="Delete coaching note"
                        disabled={working}
                        onClick={() => setPendingDeleteId(note.id)}
                      >
                        <Trash2Icon className="h-3.5 w-3.5" />
                      </button>
                    </article>
                  ))}
                </div>
              </>
            ) : (
              <ScopeLocked>This learner has not shared coaching-note access.</ScopeLocked>
            )}
          </section>
        </>
      ) : null}

      {pendingDeleteId ? (
        <ConfirmDialog
          open
          onClose={() => setPendingDeleteId(null)}
          title="Delete this coaching note?"
          description="The note is removed for good. Nothing else about the learner changes."
          confirmLabel="Delete note"
          destructive
          onConfirm={() => removeNote(pendingDeleteId)}
        />
      ) : null}
    </div>
  );
}
