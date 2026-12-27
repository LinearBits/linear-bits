import { requestConfirm } from '@/lib/chrome/confirmDialogStore';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookXIcon,
  CheckCircle2Icon,
  PlusIcon,
  RotateCcwIcon,
  SparklesIcon,
  Trash2Icon,
  Wand2Icon,
} from 'lucide-react';
import {
  createMistakeJournalEntry,
  deleteMistakeJournalEntry,
  listMistakeJournal,
  updateMistakeJournalEntry,
  type MistakeJournalEntry,
  type MistakeRootCause,
  type MistakeSourceKind,
} from '@/platform/api/learningMistakeApi';
import { synthesizeMistakePostmortem } from '@/platform/api/mistakePostmortem';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { useAuthOptional } from '@/platform/session/authContext';
import {
  describeAllowance,
  resolvePlanAllowance,
} from '@/surfaces/commerce/billing/catalog/planAllowances';
import { LearnWidget } from '../widgets/LearnWidget';

export { synthesizeMistakePostmortem };

/** Entries shown before "Show all". */
const SHORT_LIST = 8;

const SOURCE_LABELS: Record<MistakeSourceKind, string> = {
  problem: 'Problem',
  mock_interview: 'Mock Interview',
  pattern_quest: 'Pattern Quest',
  quiz: 'Quiz',
};

const CAUSE_LABELS: Record<MistakeRootCause, string> = {
  edge_case: 'Edge case',
  complexity: 'Complexity',
  logic_bug: 'Logic bug',
  pattern_mismatch: 'Pattern mismatch',
  communication: 'Communication',
  star_framing: 'STAR framing',
  other: 'Other',
};

/**
 * Persisted post-attempt & mock-interview Mistake Journal (#13).
 * Tracks root causes, takeaways, and FSRS-spaced review dates across devices.
 */
export function SpacedMistakeJournalSection({
  onOpenProblem,
}: {
  onOpenProblem?: (problemId: string) => void;
}) {
  const auth = useAuthOptional();
  const proAi = resolvePlanAllowance(
    useOptionalEntitlements()?.fullCatalog?.plans,
    'pro',
    'ai_requests',
  );
  const signedIn = Boolean(auth && !auth.loading && auth.profile?.id && !auth.isAnonymous);
  const accountKey = signedIn ? `${auth?.profile?.id ?? ''}:${auth?.identityEpoch ?? 0}` : '';

  const [entriesState, setEntriesState] = useState<{
    key: string;
    entries: MistakeJournalEntry[];
    dueCount: number;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [showResolved, setShowResolved] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [adding, setAdding] = useState(false);

  const [sourceKind, setSourceKind] = useState<MistakeSourceKind>('problem');
  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState('');
  const [promptExcerpt, setPromptExcerpt] = useState('');
  const [rootCause, setRootCause] = useState<MistakeRootCause>('edge_case');
  const [takeaway, setTakeaway] = useState('');
  const [confidence, setConfidence] = useState(2);
  const [synthesisNote, setSynthesisNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pendingIds, setPendingIds] = useState<Set<string>>(() => new Set());
  const pendingIdsRef = useRef<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  /** The list itself could not be read; only this one is worth reloading for. */
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    setAdding(false);
    setSynthesisNote(null);
    setError(null);
    setLoadError(null);
  }, [accountKey]);

  // Toggling "Show resolved" twice, or a write's follow-up read racing the
  // toggle, leaves two lists in flight; only the newest request may land.
  const reloadSeq = useRef(0);
  const reload = useCallback(async () => {
    if (!accountKey) return;
    const seq = ++reloadSeq.current;
    setLoading(true);
    const res = await listMistakeJournal(showResolved, 100);
    if (seq !== reloadSeq.current) return;
    setLoading(false);
    if (res.ok && res.data) {
      setLoadError(null);
      setEntriesState({
        key: accountKey,
        entries: res.data.entries,
        dueCount: res.data.dueCount,
      });
    } else if (!res.ok) {
      setLoadError(res.error || 'Could not load mistake journal');
    }
  }, [accountKey, showResolved]);

  useEffect(() => {
    void reload();
  }, [reload]);
  // Writes re-read through the current filter, not the one captured when they began.
  const reloadRef = useRef(reload);
  reloadRef.current = reload;

  if (!signedIn) return null;
  const entries = entriesState?.key === accountKey ? entriesState.entries : [];
  const dueCount = entriesState?.key === accountKey ? entriesState.dueCount : 0;

  const handleSynthesize = () => {
    const seedTitle = title.trim() || 'LRU Cache capacity=1 update eviction bug';
    if (!title.trim()) setTitle(seedTitle);
    const synthesized = synthesizeMistakePostmortem({
      title: seedTitle,
      topic,
      symptom: promptExcerpt,
      currentCause: rootCause,
    });
    setRootCause(synthesized.rootCause);
    setTopic(synthesized.topic);
    setTakeaway(synthesized.takeaway);
    setConfidence(synthesized.confidence);
    setSynthesisNote(
      `Synthesized ${CAUSE_LABELS[synthesized.rootCause]} postmortem · FSRS next review in ${synthesized.nextReviewDays}d. ${
        proAi && proAi.limit !== 0
          ? `Pro includes ${describeAllowance(proAi, ['AI Coach reply', 'AI Coach replies'])} for code-diff diagnoses`
          : 'Pro adds AI Coach code-diff diagnoses'
      } (or connect your own BYOK key free).`,
    );
  };

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim() || saving) return;
    setSaving(true);
    setError(null);
    const res = await createMistakeJournalEntry({
      sourceKind,
      title: title.trim(),
      topic: topic.trim(),
      ...(promptExcerpt.trim() ? { promptExcerpt: promptExcerpt.trim() } : {}),
      rootCause,
      takeaway: takeaway.trim(),
      confidence,
    });
    setSaving(false);
    if (!res.ok) {
      setError(res.error || 'Could not save journal entry');
      return;
    }
    setTitle('');
    setTopic('');
    setPromptExcerpt('');
    setTakeaway('');
    setSynthesisNote(null);
    setAdding(false);
    await reloadRef.current();
  };

  const runEntryMutation = async (
    id: string,
    work: () => Promise<{ ok: boolean; error?: string }>,
    fallbackError: string,
  ) => {
    if (pendingIdsRef.current.has(id)) return;
    pendingIdsRef.current.add(id);
    setPendingIds(new Set(pendingIdsRef.current));
    setError(null);
    try {
      const res = await work();
      if (!res.ok) {
        setError(res.error || fallbackError);
        return;
      }
      await reloadRef.current();
    } finally {
      pendingIdsRef.current.delete(id);
      setPendingIds(new Set(pendingIdsRef.current));
    }
  };

  const handleUpdate = (id: string, patch: Parameters<typeof updateMistakeJournalEntry>[1]) =>
    runEntryMutation(
      id,
      () => updateMistakeJournalEntry(id, patch),
      'Could not update journal entry',
    );

  const handleDelete = async (entry: MistakeJournalEntry) => {
    const confirmed = await requestConfirm({
      title: 'Delete this mistake?',
      body: `“${entry.title}” and its review history will be deleted. This cannot be undone.`,
      confirmLabel: 'Delete',
    });
    if (!confirmed) return;
    await runEntryMutation(
      entry.id,
      () => deleteMistakeJournalEntry(entry.id),
      'Could not delete journal entry',
    );
  };

  return (
    <LearnWidget
      id="mistake-journal"
      className="mt-4"
      title="Spaced Mistake Journal"
      stat={dueCount > 0 ? `${dueCount} due` : `${entries.length} logged`}
      sensitive
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-ink3">
          Capture post-attempt postmortems &amp; mock-interview takeaways on a spaced review queue.
        </span>
        <div className="flex items-center gap-2">
          <button
            tabIndex={0}
            type="button"
            className="lw-btn"
            onClick={() => setShowResolved((v) => !v)}
          >
            {showResolved ? 'Hide resolved' : 'Show resolved'}
          </button>
          <button
            tabIndex={0}
            type="button"
            className="lw-btn"
            aria-expanded={adding}
            onClick={() => setAdding((v) => !v)}
          >
            <PlusIcon className="h-3.5 w-3.5" aria-hidden />
            {adding ? 'Cancel' : 'Log mistake'}
          </button>
        </div>
      </div>

      {(error ?? loadError) ? (
        <p role="alert" className="mb-2 text-xs text-bad">
          {error ?? loadError}
        </p>
      ) : null}

      {adding ? (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="mb-3 grid gap-2 rounded-lg border border-edge bg-panel2/60 p-3 text-xs"
        >
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="flex flex-col gap-1">
              <span className="text-ink2">Source</span>
              <select
                value={sourceKind}
                onChange={(e) => setSourceKind(e.target.value as MistakeSourceKind)}
                className="h-8 rounded border border-edge bg-panel px-2 text-ink"
              >
                {Object.entries(SOURCE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-ink2">Root cause</span>
              <select
                value={rootCause}
                onChange={(e) => setRootCause(e.target.value as MistakeRootCause)}
                className="h-8 rounded border border-edge bg-panel px-2 text-ink"
              >
                {Object.entries(CAUSE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-ink2">Confidence ({confidence}/5)</span>
              <input
                type="range"
                min={1}
                max={5}
                value={confidence}
                onChange={(e) => setConfidence(Number(e.target.value))}
              />
            </label>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              type="text"
              aria-label="Problem or interview round title"
              required
              placeholder="Problem or interview round title *"
              value={title}
              maxLength={160}
              onChange={(e) => setTitle(e.target.value)}
              className="h-8 rounded border border-edge bg-panel px-2.5 text-ink"
            />
            <input
              type="text"
              aria-label="Topic"
              placeholder="Topic (e.g. Graphs, Distributed Cache)"
              value={topic}
              maxLength={100}
              onChange={(e) => setTopic(e.target.value)}
              className="h-8 rounded border border-edge bg-panel px-2.5 text-ink"
            />
          </div>
          <input
            type="text"
            aria-label="Failing test case or prompt excerpt (optional)"
            placeholder="Optional failing test case, symptom, or interview prompt excerpt..."
            value={promptExcerpt}
            maxLength={400}
            onChange={(e) => setPromptExcerpt(e.target.value)}
            className="h-8 rounded border border-edge bg-panel px-2.5 text-ink"
          />
          <textarea
            rows={2}
            aria-label="Key takeaway"
            placeholder="Invariant rule / key takeaway so you don't repeat this bug..."
            value={takeaway}
            maxLength={2000}
            onChange={(e) => setTakeaway(e.target.value)}
            className="rounded border border-edge bg-panel px-2.5 py-1.5 text-ink"
          />
          {synthesisNote ? (
            <p
              role="status"
              data-testid="mistake-synthesis-status"
              className="rounded border border-accent/30 bg-accent/10 px-2.5 py-1.5 text-[length:var(--fs-tight,11px)] text-ink2"
            >
              {synthesisNote}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              tabIndex={0}
              type="button"
              data-testid="mistake-ai-synthesize-btn"
              onClick={handleSynthesize}
              className="lw-btn inline-flex items-center gap-1"
            >
              <Wand2Icon className="h-3.5 w-3.5 text-accent" aria-hidden />
              Synthesize Postmortem
            </button>
            <button
              tabIndex={0}
              type="submit"
              disabled={saving || !title.trim()}
              className="lw-btn"
            >
              {saving ? 'Saving…' : 'Save entry'}
            </button>
          </div>
        </form>
      ) : null}

      {loading && entries.length === 0 ? (
        <p className="text-xs text-ink3">Loading journal…</p>
      ) : entries.length === 0 && loadError ? (
        <button tabIndex={0} type="button" className="lw-btn" onClick={() => void reload()}>
          Try again
        </button>
      ) : entries.length === 0 ? (
        <div className="flex items-center gap-2 rounded-lg border border-edge bg-panel2/40 px-3 py-2 text-xs text-ink3">
          <BookXIcon className="h-4 w-4 shrink-0" aria-hidden />
          <span>
            No open mistake-journal items right now. Log failed runs or interview takeaways to
            schedule spaced reviews.
          </span>
        </div>
      ) : (
        <ul className="grid gap-2">
          {(showAll ? entries : entries.slice(0, SHORT_LIST)).map((entry) => {
            const isDue = !entry.resolvedAt && Date.parse(entry.nextReviewAt) <= Date.now();
            const isBusy = pendingIds.has(entry.id);
            return (
              <li
                key={entry.id}
                className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-edge bg-panel px-3 py-2 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-ink">{entry.title}</span>
                    <span className="rounded bg-panel2 px-1.5 py-0.5 text-[length:var(--fs-tight,11px)] text-ink2">
                      {CAUSE_LABELS[entry.rootCause] ?? entry.rootCause}
                    </span>
                    <span className="rounded bg-panel2 px-1.5 py-0.5 text-[length:var(--fs-tight,11px)] text-ink3">
                      {SOURCE_LABELS[entry.sourceKind] ?? entry.sourceKind}
                    </span>
                    {isDue ? (
                      <span className="rounded bg-warn/15 px-1.5 py-0.5 text-[length:var(--fs-tight,11px)] font-medium text-warn">
                        Due for review
                      </span>
                    ) : entry.resolvedAt ? (
                      <span className="rounded bg-good/15 px-1.5 py-0.5 text-[length:var(--fs-tight,11px)] font-medium text-good">
                        Resolved
                      </span>
                    ) : null}
                  </div>
                  {entry.takeaway ? <p className="mt-1 text-ink2">{entry.takeaway}</p> : null}
                  <p className="mt-0.5 text-[length:var(--fs-tight,11px)] text-ink3">
                    {entry.topic ? `${entry.topic} · ` : ''}Confidence {entry.confidence}/5 ·{' '}
                    Reviewed {entry.reviewCount}×
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {entry.itemId && onOpenProblem ? (
                    <button
                      tabIndex={0}
                      type="button"
                      className="lw-btn"
                      onClick={() => onOpenProblem(entry.itemId)}
                    >
                      Open
                    </button>
                  ) : null}
                  {!entry.resolvedAt ? (
                    <>
                      <button
                        tabIndex={isBusy ? -1 : 0}
                        type="button"
                        className="lw-btn"
                        disabled={isBusy}
                        title="Record spaced review and extend interval"
                        onClick={() =>
                          void handleUpdate(entry.id, {
                            advanceReview: true,
                            confidence: Math.min(5, entry.confidence + 1),
                          })
                        }
                      >
                        <SparklesIcon className="h-3 w-3" aria-hidden />
                        Reviewed
                      </button>
                      <button
                        tabIndex={isBusy ? -1 : 0}
                        type="button"
                        className="lw-btn"
                        disabled={isBusy}
                        onClick={() => void handleUpdate(entry.id, { resolve: true })}
                      >
                        <CheckCircle2Icon className="h-3 w-3" aria-hidden />
                        Resolve
                      </button>
                    </>
                  ) : (
                    <button
                      tabIndex={isBusy ? -1 : 0}
                      type="button"
                      className="lw-btn"
                      disabled={isBusy}
                      onClick={() => void handleUpdate(entry.id, { reopen: true })}
                    >
                      <RotateCcwIcon className="h-3 w-3" aria-hidden />
                      Reopen
                    </button>
                  )}
                  <button
                    tabIndex={isBusy ? -1 : 0}
                    type="button"
                    aria-label={`Delete ${entry.title}`}
                    className="lw-btn"
                    disabled={isBusy}
                    onClick={() => void handleDelete(entry)}
                  >
                    <Trash2Icon className="h-3 w-3" aria-hidden />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {entries.length > SHORT_LIST ? (
        <button
          tabIndex={0}
          type="button"
          className="lw-btn mt-2"
          aria-expanded={showAll}
          onClick={() => setShowAll((value) => !value)}
        >
          {showAll ? 'Show fewer' : `Show all ${entries.length}`}
        </button>
      ) : null}
    </LearnWidget>
  );
}
