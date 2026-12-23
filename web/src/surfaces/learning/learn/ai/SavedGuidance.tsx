import { useEffect, useMemo, useRef, useState } from 'react';
import { HistoryIcon, NotebookPenIcon, PinIcon, Trash2Icon } from 'lucide-react';
import type { Item } from '@/content/types';
import { addToIdeaBoard } from '@/lib/navigation/ideaBoardInbox';
import type { LearningAIHistoryEntry } from '@linearbits/shared/api/learningContracts';
import {
  deleteLearningAiHistory,
  listLearningAiHistory,
  type LearnerAiMode,
} from '@/platform/api/learningAi';
import {
  accountQuery,
  setAccountQueryData,
  useAccountQuery,
} from '@/platform/api/query/accountQuery';
import { queryClient } from '@/platform/api/query/queryClient';
import { currentAccountSession } from '@/lib/session/accountSession';
import {
  clearCoachHighlightsForAccount,
  registerCoachHighlights,
  removeCoachHighlightsForAnswer,
} from '@/store/user-prefs/coachHighlights';
import {
  publishAiCoachHistoryDeletion,
  subscribeAiCoachHistoryDeletion,
} from '@/store/study/aiCoachHistoryEvents';
import { actionLabel, readableAuditTime, safeCitationHref } from './aiCoachPresentation';
import { useCoachScratchSave } from './useCoachScratchSave';

export function SavedGuidance({
  accountId,
  item,
  refreshKey,
}: {
  accountId: string;
  item: Item;
  refreshKey: number;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const scratchSave = useCoachScratchSave();
  const scope = `${accountId}\u0000${item.id}\u0000${item.contentVersion}`;
  const currentScope = useRef(scope);
  currentScope.current = scope;
  const historyQuery = useMemo(
    () =>
      accountQuery<LearningAIHistoryEntry[]>(
        ['learning', 'ai-history', accountId, item.id, item.contentVersion, refreshKey],
        (signal) => listLearningAiHistory(item.id, { signal }),
        { staleTime: 0 },
      ),
    [accountId, item.contentVersion, item.id, refreshKey],
  );
  const historyResult = useAccountQuery(historyQuery, { enabled: open });
  const loading = open && historyResult.isPending;
  const visibleEntries = open && !historyResult.isError ? (historyResult.data ?? []) : [];
  const loadError =
    open && historyResult.isError ? 'Saved guidance could not load. Try again.' : '';
  const shownError = error || loadError;

  useEffect(() => {
    setBusyId(null);
    setConfirmClear(false);
    setError('');
  }, [scope]);

  useEffect(() => {
    if (!open || !historyResult.data) return;
    for (const entry of historyResult.data) {
      registerCoachHighlights({ accountId, item, historyId: entry.id, text: entry.text });
    }
  }, [accountId, historyResult.data, item, open]);

  useEffect(
    () =>
      subscribeAiCoachHistoryDeletion((event) => {
        if (event.accountId !== accountId) return;
        setError('');
        const { identity } = currentAccountSession();
        if (event.historyId) {
          const shouldReload =
            open && queryClient.isFetching({ queryKey: [identity, ...historyQuery.key] }) > 0;
          setAccountQueryData(identity, historyQuery, (current) =>
            (current ?? []).filter((entry) => entry.id !== event.historyId),
          );
          if (shouldReload) {
            void queryClient.refetchQueries(
              { queryKey: [identity, ...historyQuery.key] },
              { cancelRefetch: true },
            );
          }
        } else {
          setConfirmClear(false);
          setAccountQueryData(identity, historyQuery, []);
        }
      }),
    [accountId, historyQuery, item.contentVersion, item.id, open],
  );

  const deleteOne = async (entry: LearningAIHistoryEntry) => {
    setBusyId(entry.id);
    setError('');
    try {
      await deleteLearningAiHistory(entry.id);
      removeCoachHighlightsForAnswer({ accountId, itemId: item.id, historyId: entry.id });
      publishAiCoachHistoryDeletion({ accountId, historyId: entry.id });
      if (currentScope.current === scope) {
        setAccountQueryData(currentAccountSession().identity, historyQuery, (current) =>
          (current ?? []).filter((saved) => saved.id !== entry.id),
        );
      }
    } catch {
      if (currentScope.current === scope) {
        setError('Saved guidance could not be deleted. Try again.');
      }
    } finally {
      if (currentScope.current === scope) setBusyId(null);
    }
  };

  const deleteAll = async () => {
    setBusyId('all');
    setError('');
    try {
      await deleteLearningAiHistory();
      clearCoachHighlightsForAccount(accountId);
      publishAiCoachHistoryDeletion({ accountId });
      if (currentScope.current === scope) {
        setAccountQueryData(currentAccountSession().identity, historyQuery, []);
        setConfirmClear(false);
      }
    } catch {
      if (currentScope.current === scope) {
        setError('Saved guidance could not be deleted. Try again.');
      }
    } finally {
      if (currentScope.current === scope) setBusyId(null);
    }
  };

  return (
    <section className="ai-coach__history" aria-label="Saved AI Coach guidance">
      <button
        tabIndex={0}
        type="button"
        className="ai-coach__history-toggle"
        aria-expanded={open}
        onClick={() => {
          setOpen((current) => !current);
          setConfirmClear(false);
        }}
      >
        <HistoryIcon aria-hidden="true" />
        Saved guidance
      </button>
      {open ? (
        <div className="ai-coach__history-body">
          <p>This saved list is private to your account. Reading it makes no AI request.</p>
          {loading ? <p role="status">Loading saved guidance…</p> : null}
          {shownError ? <p role="alert">{shownError}</p> : null}
          {!loading && !shownError && visibleEntries.length === 0 ? (
            <p>
              No current saved answers for this item. You can still clear saved answers from every
              problem below.
            </p>
          ) : null}
          {visibleEntries.length > 0 ? (
            <ul className="ai-coach__history-list">
              {visibleEntries.map((entry) => (
                <li key={entry.id}>
                  <details>
                    <summary>
                      {entry.mode === 'socratic_hint' && entry.hintLevel
                        ? `Hint ${entry.hintLevel}`
                        : actionLabel(entry.mode as LearnerAiMode)}{' '}
                      · {readableAuditTime(entry.createdAt)}
                    </summary>
                    <p>{entry.text}</p>
                    {entry.citations.length > 0 ? (
                      <ul className="ai-coach__citations" aria-label="Sources">
                        {entry.citations.map((citation) => {
                          const href = safeCitationHref(citation.url);
                          return (
                            <li key={citation.id}>
                              {href ? (
                                <a href={href} target="_blank" rel="noreferrer">
                                  {citation.title}
                                </a>
                              ) : (
                                citation.title
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    ) : null}
                    <div className="ai-coach__answer-tools">
                      <button
                        tabIndex={0}
                        type="button"
                        onClick={() => {
                          addToIdeaBoard(
                            { kind: 'problem', id: item.id, title: item.title },
                            { open: false },
                          );
                        }}
                      >
                        <PinIcon aria-hidden="true" />
                        Pin to board
                      </button>
                      {/* aria-disabled, not disabled: a disabled button drops the
                          keyboard focus that just pressed it. save() is a no-op
                          while the pad exists. */}
                      <button
                        tabIndex={0}
                        type="button"
                        aria-disabled={scratchSave.isSaved(entry.id) || undefined}
                        onClick={() => scratchSave.save(entry, item)}
                      >
                        <NotebookPenIcon aria-hidden="true" />
                        {scratchSave.isSaved(entry.id) ? 'Saved to scratch' : 'Save to scratch'}
                      </button>
                      <button
                        tabIndex={0}
                        type="button"
                        disabled={busyId !== null}
                        onClick={() => void deleteOne(entry)}
                      >
                        <Trash2Icon aria-hidden="true" />
                        Delete this answer
                      </button>
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          ) : null}
          {/* The server clears the whole account's history, not this item's, so
              the label has to say so. */}
          <button
            tabIndex={0}
            type="button"
            disabled={busyId !== null}
            onClick={() => {
              if (confirmClear) void deleteAll();
              else setConfirmClear(true);
            }}
          >
            <Trash2Icon aria-hidden="true" />
            {confirmClear
              ? 'Confirm: delete saved Coach answers for every problem'
              : 'Delete saved Coach answers for every problem'}
          </button>
        </div>
      ) : null}
    </section>
  );
}
