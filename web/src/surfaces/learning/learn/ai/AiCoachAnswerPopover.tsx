import type { CSSProperties, RefObject } from 'react';
import { Loader2Icon, RotateCcwIcon, ShieldCheckIcon, XIcon } from 'lucide-react';
import type { Item } from '@/content/types';
import type { LearnerAiMode, LearningAiResult } from '@/platform/api/learningAi';
import { cn } from '@/lib/utils/cn';
import { actionLabel, countCompletedHints, readableAuditTime } from './aiCoachPresentation';
import { CoachAnswer } from './CoachAnswer';

interface AiCoachAnswerPopoverProps {
  panelRef: RefObject<HTMLDivElement | null>;
  panelId: string;
  inlineAnswer: boolean;
  hasPosition: boolean;
  panelStyle: CSSProperties | undefined;
  popoverTitle: string;
  loadingMode: LearnerAiMode | null;
  hasAnswer: boolean;
  hints: LearningAiResult[];
  response: LearningAiResult | null;
  item: Item;
  requestError: string | null;
  retryableFallback: boolean;
  latest: LearningAiResult | null;
  hasLastAttempt: boolean;
  onClose: () => void;
  onConfirmTool: (
    mode: LearnerAiMode,
    tool: { source: string; name: string; arguments?: unknown },
    level?: number,
  ) => void;
  onRetry: () => void;
  onRegenerate: () => void;
}

export function AiCoachAnswerPopover({
  panelRef,
  panelId,
  inlineAnswer,
  hasPosition,
  panelStyle,
  popoverTitle,
  loadingMode,
  hasAnswer,
  hints,
  response,
  item,
  requestError,
  retryableFallback,
  latest,
  hasLastAttempt,
  onClose,
  onConfirmTool,
  onRetry,
  onRegenerate,
}: AiCoachAnswerPopoverProps) {
  return (
    <div
      ref={panelRef}
      id={panelId}
      role={inlineAnswer ? 'region' : 'dialog'}
      tabIndex={-1}
      aria-label={popoverTitle}
      aria-live="polite"
      aria-busy={loadingMode != null}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        onClose();
      }}
      style={inlineAnswer ? undefined : panelStyle}
      className={cn(
        'ai-coach__popover',
        inlineAnswer && 'ai-coach__popover--inline',
        !inlineAnswer && !hasPosition && 'ai-coach__popover--measuring',
        !inlineAnswer && hasPosition && 'ai-coach__popover--visible',
      )}
    >
      <header className="ai-coach__popover-head">
        <div className="ai-coach__popover-title">
          <span className="ai-coach__popover-eyebrow">AI Coach</span>
          <strong>{popoverTitle}</strong>
        </div>
        <button
          tabIndex={0}
          type="button"
          className="ai-coach__popover-close"
          aria-label="Close coach response"
          onClick={onClose}
        >
          <XIcon aria-hidden="true" />
        </button>
      </header>
      <div className="ai-coach__popover-body nowheel">
        {loadingMode && !hasAnswer ? (
          <p className="ai-coach__loading">
            <Loader2Icon className="ai-coach__spin" aria-hidden="true" />
            Grounding guidance in this published item…
          </p>
        ) : null}
        {hints.map((hint, index) => {
          const hintNumber = Math.min(3, countCompletedHints(hints.slice(0, index)) + 1);
          return (
            <CoachAnswer
              key={hint.requestId}
              result={hint}
              label={`Hint ${hintNumber}`}
              item={item}
              confirmDisabled={loadingMode != null}
              onConfirmTool={(tool) => onConfirmTool(hint.mode, tool, hintNumber)}
            />
          );
        })}
        {response ? (
          <CoachAnswer
            key={response.requestId}
            result={response}
            label={actionLabel(response.mode)}
            item={item}
            confirmDisabled={loadingMode != null}
            onConfirmTool={(tool) => onConfirmTool(response.mode, tool)}
          />
        ) : null}
        {loadingMode && hasAnswer ? (
          <p className="ai-coach__loading">
            <Loader2Icon className="ai-coach__spin" aria-hidden="true" />
            Updating guidance…
          </p>
        ) : null}
        {requestError ? (
          <p className="ai-coach__empty" role="alert">
            {requestError}
          </p>
        ) : null}
        {!loadingMode && (requestError || retryableFallback) && hasLastAttempt ? (
          <button tabIndex={0} type="button" className="ai-coach__retry" onClick={onRetry}>
            <RotateCcwIcon aria-hidden="true" />
            Retry this guidance
          </button>
        ) : null}
        {!loadingMode && latest && !latest.fallback && hasLastAttempt ? (
          <button tabIndex={0} type="button" className="ai-coach__retry" onClick={onRegenerate}>
            <RotateCcwIcon aria-hidden="true" />
            Generate a new answer · uses a reply
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function AiCoachDisclosure({ latest }: { latest: LearningAiResult | null }) {
  return (
    <details className="ai-coach__disclosure">
      <summary>
        <ShieldCheckIcon aria-hidden="true" />
        Privacy, quota & audit
      </summary>
      <p>
        The server derives your identity and grounds responses from this published item. No full
        source code, raw output, notes, or reflection text is transmitted. A requested explanation
        sends only the stable question id and selected option index; test feedback sends aggregate
        pass counts. Successful answers are saved privately to your account, with a delete option
        above. Static guidance can be reused after access checks; personal feedback stays private.
        AI cannot publish, certify mastery, or grade high-stakes work.
      </p>
      <dl>
        <div>
          <dt>Policy</dt>
          <dd>{latest?.audit.policyVersion ?? 'learning-ai-v1'}</dd>
        </div>
        <div>
          <dt>Provider</dt>
          <dd>{latest?.audit.provider ?? 'Not called'}</dd>
        </div>
        <div>
          <dt>Quota</dt>
          <dd>
            {latest?.quotaRemaining == null ? 'Available after request' : latest.quotaRemaining}
          </dd>
        </div>
        <div>
          <dt>Requested</dt>
          <dd>{readableAuditTime(latest?.audit.requestedAt)}</dd>
        </div>
      </dl>
    </details>
  );
}
