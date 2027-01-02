import { useState } from 'react';
import {
  BotIcon,
  BugIcon,
  CheckCircle2Icon,
  CopyIcon,
  NotebookPenIcon,
  PinIcon,
  RotateCcwIcon,
  ShieldAlertIcon,
} from 'lucide-react';
import { RawJsonView } from '@linearbits/design/ui/RawJsonView';
import type { Item } from '@/content/types';
import { clipboardWriteSupported, copyText } from '@/platform/clipboard';
import { addToIdeaBoard } from '@/lib/navigation/ideaBoardInbox';
import type {
  LearningAIPendingToolConfirmation,
  LearningAiResult,
} from '@/platform/api/learningAi';
import { createMistakeJournalEntry } from '@/platform/api/learningMistakeApi';
import { synthesizeMistakePostmortem } from '@/platform/api/mistakePostmortem';
import { createScratch } from '@/store/persistence/multiScratchStore';
import { fallbackLabel, safeCitationHref } from './aiCoachPresentation';

export function CoachAnswer({
  result,
  label,
  item,
  confirmDisabled = false,
  onConfirmTool,
}: {
  result: LearningAiResult;
  label: string;
  item: Item;
  confirmDisabled?: boolean;
  onConfirmTool?: (tool: LearningAIPendingToolConfirmation) => void;
}) {
  const fallback = fallbackLabel(result);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const [pinned, setPinned] = useState(false);
  const [savedToScratch, setSavedToScratch] = useState(false);
  const [loggedToJournal, setLoggedToJournal] = useState(false);
  const [loggingToJournal, setLoggingToJournal] = useState(false);
  const [journalError, setJournalError] = useState<string | null>(null);
  const [dismissedConfirmation, setDismissedConfirmation] = useState(false);
  const canCopy = clipboardWriteSupported();
  return (
    <article className="ai-coach__answer border-border-default bg-surface-100">
      <div className="ai-coach__answer-label">
        <span>
          {result.fallback ? (
            <RotateCcwIcon aria-hidden="true" />
          ) : (
            <CheckCircle2Icon aria-hidden="true" />
          )}
          {label}
        </span>
        <div className="ai-coach__answer-tools">
          {fallback ? (
            <em>{fallback}</em>
          ) : result.cacheSource ? (
            <em>Reused guidance · no AI call</em>
          ) : (
            <em>Grounded response</em>
          )}
          <button
            tabIndex={0}
            type="button"
            aria-label={pinned ? `${label} pinned to board` : `Pin ${label} to board`}
            onClick={() => {
              addToIdeaBoard({ kind: 'problem', id: item.id, title: item.title }, { open: false });
              setPinned(true);
            }}
          >
            <PinIcon aria-hidden="true" />
            {pinned ? 'Pinned' : 'Pin to board'}
          </button>
          <button
            tabIndex={0}
            type="button"
            aria-label={savedToScratch ? `${label} saved to scratch` : `Save ${label} to scratch`}
            onClick={() => {
              createScratch({
                title: `AI Coach · ${label} · ${item.title}`,
                type: 'markdown',
                content: `# ${label} — ${item.title}\n\n${result.text}`,
                problemId: item.id,
                problemTitle: item.title,
                tags: ['ai-coach', result.mode],
              });
              setSavedToScratch(true);
            }}
          >
            <NotebookPenIcon aria-hidden="true" />
            {savedToScratch ? 'Saved' : 'Save to scratch'}
          </button>
          <button
            tabIndex={0}
            type="button"
            data-testid="ai-coach-log-mistake-btn"
            disabled={loggingToJournal}
            title={journalError ?? undefined}
            aria-label={
              loggedToJournal
                ? `${label} logged to Mistake Journal`
                : `Log ${label} to Mistake Journal`
            }
            onClick={() => {
              if (loggedToJournal || loggingToJournal) return;
              const synthesized = synthesizeMistakePostmortem({
                title: `${item.title} · ${label}`,
                topic: item.skillIds?.[0] ?? item.courseId ?? '',
                symptom: result.text,
              });
              setLoggingToJournal(true);
              setJournalError(null);
              void createMistakeJournalEntry({
                sourceKind: 'problem',
                itemId: item.id,
                title: `${item.title} (${label})`,
                topic: synthesized.topic,
                rootCause: synthesized.rootCause,
                promptExcerpt: result.text.slice(0, 400),
                takeaway: synthesized.takeaway,
                confidence: synthesized.confidence,
              })
                .then((res) => {
                  if (res.ok) {
                    setLoggedToJournal(true);
                  } else {
                    setJournalError(res.error ?? 'Could not log mistake to journal.');
                  }
                })
                .catch(() => {
                  setJournalError('Could not log mistake to journal.');
                })
                .finally(() => {
                  setLoggingToJournal(false);
                });
            }}
          >
            <BugIcon aria-hidden="true" />
            {loggedToJournal
              ? 'Logged to journal'
              : loggingToJournal
                ? 'Logging…'
                : journalError
                  ? 'Retry log'
                  : 'Log mistake'}
          </button>
          {canCopy ? (
            <button
              tabIndex={0}
              type="button"
              aria-label={copyStatus === 'idle' ? `Copy ${label}` : `${label} ${copyStatus}`}
              onClick={() => {
                void copyText(result.text).then((ok) => setCopyStatus(ok ? 'copied' : 'error'));
              }}
            >
              <CopyIcon aria-hidden="true" />
              {copyStatus === 'copied' ? 'Copied' : copyStatus === 'error' ? 'Copy failed' : 'Copy'}
            </button>
          ) : null}
        </div>
      </div>
      <p>{result.text}</p>
      {result.toolTrace?.length ? (
        <div
          data-testid="ai-coach-tool-trace"
          className="mt-2 space-y-1 rounded border border-border-default bg-surface-75 px-2.5 py-2 text-2xs"
        >
          <div className="flex items-center gap-1.5 font-medium text-ink2">
            <BotIcon className="size-3.5" aria-hidden="true" />
            <span>MCP tool calls ({result.toolTrace.length})</span>
          </div>
          <ul className="space-y-1">
            {result.toolTrace.map((step, idx) => (
              <li
                key={`${step.name}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 text-ink3"
              >
                <span className="font-mono text-ink2">
                  {step.name}
                  {step.source ? ` (${step.source})` : ''}
                </span>
                <span>
                  {step.ok ? 'ok' : 'error'} · {step.durationMs}ms
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {result.pendingConfirmation && !dismissedConfirmation ? (
        <div
          data-testid="ai-coach-tool-confirmation"
          className="mt-2 space-y-2 rounded border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-2xs text-ink"
        >
          <div className="flex items-start gap-2">
            <ShieldAlertIcon className="mt-0.5 size-4 shrink-0 text-amber-500" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                Approve write action:{' '}
                <code className="font-mono">
                  {result.pendingConfirmation.qualifiedName || result.pendingConfirmation.name}
                </code>
              </p>
              <p className="text-ink3">
                Server: {result.pendingConfirmation.serverName} — confirm before running this write
                tool.
              </p>
              {result.pendingConfirmation.arguments != null ? (
                <RawJsonView
                  data={result.pendingConfirmation.arguments}
                  copyLabel="Copy tool arguments"
                  className="mt-1 max-h-64"
                />
              ) : null}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              tabIndex={0}
              type="button"
              data-testid="ai-coach-confirm-tool-btn"
              disabled={confirmDisabled}
              onClick={() => onConfirmTool?.(result.pendingConfirmation!)}
              className="rounded bg-amber-600 px-2.5 py-1 font-medium text-white hover:bg-amber-500 disabled:opacity-50"
            >
              Approve &amp; run
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={() => setDismissedConfirmation(true)}
              className="rounded border border-edge px-2.5 py-1 text-ink2 hover:text-ink"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}
      {result.fallback && result.fallbackReason === 'quota_exceeded' ? (
        <p
          data-testid="ai-coach-cloud-pro-note"
          className="mt-1.5 rounded border border-edge/60 bg-panel2/60 px-2.5 py-1.5 text-2xs text-ink3"
        >
          Showing instant local deterministic guidance · LinearBits Pro includes 20 daily Cloud AI
          Coach replies (or connect your own BYOK key in Profile → Integrations).
        </p>
      ) : null}
      {result.citations.length ? (
        <div className="ai-coach__citations" aria-label="Sources">
          <strong>Sources</strong>
          <ul>
            {result.citations.map((citation) => {
              const href = safeCitationHref(citation.url);
              return (
                <li key={citation.id}>
                  {href ? (
                    <a href={href} target="_blank" rel="noreferrer">
                      {citation.title}
                    </a>
                  ) : (
                    <span>{citation.title}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </article>
  );
}
