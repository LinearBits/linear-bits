import { useEffect, useMemo, useRef } from 'react';
import { Check, Code2, Copy } from 'lucide-react';
import { writeClipboardText } from '@/platform/clipboard';
import { Btn, Hint } from '@/components/shared/formControls';
import { DEFAULT_PROGRAMMING_LANGUAGE } from '@/lib/programmingLanguage';
import { problemSourceLookupId } from '@/lib/run/problemSourceAvailability';
import { nodeIconGlyph } from '@linearbits/design/ui/typography';
import { useCanvasStatic } from '@/surfaces/collaboration/canvas/CanvasContext';
import { TypeAlongSnippet } from '@/surfaces/learning/learn/studio/components/typealong/TypeAlongSnippet';
import { requestStudioStage } from '@/surfaces/learning/learn/studio/studioStageNav';
import { COPY_FEEDBACK_MS } from '@/lib/utils/copyFeedback';
import { problemContentIdForItem } from '@/content/catalog';
import {
  codeVariantIdentity,
  LangTabs,
  useCodeVariantSelection,
  useProblemCodeVariants,
} from '../shared/codeVariants';
import { SolutionViewConsent } from '../problem/run-studio/ReferencePeek';
import {
  recordedSolutionVariants,
  useSolutionViewGate,
} from '../problem/run-studio/useSolutionViewGate';
import { invalidateRunRecallAttempt } from '@/store/study/runRecallAttempt';
import { useTransientValue } from '@/hooks/useTransientValue';
export function CopyPanelBody() {
  const { item, plugin } = useCanvasStatic();
  const runnerProblemId = problemSourceLookupId(item);
  const solutionView = useSolutionViewGate(item);
  const {
    variants: fallbackVariants,
    proSolutionLanguages: fallbackProLanguages,
    selectionKey,
    unreachable: sourceUnreachable,
    retry: retrySource,
    runnerSupportSettled = true,
  } = useProblemCodeVariants(
    problemContentIdForItem(item),
    {
      ...(plugin.code !== undefined ? { code: plugin.code } : {}),
      ...(plugin.extraCode !== undefined ? { extraCode: plugin.extraCode } : {}),
    },
    runnerProblemId,
    item.id,
    !solutionView.signedIn,
  );
  const variants = useMemo(() => {
    if (!solutionView.signedIn) return fallbackVariants;
    return recordedSolutionVariants(solutionView.data, runnerProblemId, runnerSupportSettled);
  }, [
    fallbackVariants,
    runnerProblemId,
    runnerSupportSettled,
    solutionView.data,
    solutionView.signedIn,
  ]);
  const proSolutionLanguages = solutionView.signedIn
    ? (solutionView.data?.proSolutionLanguages ?? [])
    : fallbackProLanguages;
  const { active, setActive } = useCodeVariantSelection(variants, item.id, selectionKey);
  const variant = variants[Math.min(active, Math.max(variants.length - 1, 0))];
  // `null` when there is nothing to copy, so the Copy button can refuse rather
  // than putting the literal placeholder on the learner's clipboard.
  const code = variant?.text ?? null;
  const methodKey = variant ? codeVariantIdentity(variant, active) : `variant-${active}`;
  const file = variant?.file ?? 'solution';
  const [status, showStatus] = useTransientValue<'idle' | 'copied' | 'failed'>('idle');
  const codeRef = useRef<HTMLDivElement>(null);

  // This panel renders the published answer in full; mounting or switching its
  // variant is already a reveal even if the clipboard button is never pressed.
  useEffect(() => {
    if (code && !solutionView.needsConsent) {
      invalidateRunRecallAttempt(item.id, methodKey, 'copy-panel');
    }
  }, [code, item.id, methodKey, solutionView.needsConsent]);

  if (solutionView.needsConsent) {
    return (
      <div className="code-panel code-panel--copy source-panel-shell flex min-h-0 flex-col gap-2">
        <SolutionViewConsent gate={solutionView} title="Reference solution" />
      </div>
    );
  }

  const copy = async () => {
    if (!code) return;
    invalidateRunRecallAttempt(item.id, methodKey, 'copy-panel');
    try {
      await writeClipboardText(code);
      showStatus('copied', COPY_FEEDBACK_MS);
    } catch {
      const block = codeRef.current;
      const sel = window.getSelection();
      if (block && sel) {
        const range = document.createRange();
        range.selectNodeContents(block);
        sel.removeAllRanges();
        sel.addRange(range);
      }
      showStatus('failed', 2500);
    }
  };

  return (
    <div className="code-panel code-panel--copy source-panel-shell flex min-h-0 flex-col gap-2">
      <div className="source-panel-toolbar flex items-center gap-2 rounded-lg border border-edge bg-panel2/40 px-2 py-1.5">
        <LangTabs
          variants={variants}
          active={active}
          onPick={setActive}
          proSolutionLanguages={proSolutionLanguages}
        />
        <span className="source-file-pill inline-flex min-w-0 items-center gap-1.5 rounded-md border border-edge bg-panel/70 px-2 py-1 font-mono text-[length:var(--fs-2xs)] text-ink2">
          <Code2 className="h-3.5 w-3.5 shrink-0 text-accent" />
          <span className="truncate">{file}</span>
        </span>
        <span className="flex-1" />
        <Btn
          variant="good"
          size="sm"
          disabled={!code}
          onClick={() => void copy()}
          icon={
            status === 'copied' ? (
              <Check className={nodeIconGlyph} />
            ) : (
              <Copy className={nodeIconGlyph} />
            )
          }
        >
          {status === 'copied' ? 'Copied' : 'Copy'}
        </Btn>
      </div>
      {status === 'failed' && <Hint>Selected — press ⌘/Ctrl+C to copy.</Hint>}
      {!code && sourceUnreachable && (
        <p role="status" className="text-[length:var(--fs-sm)] text-ink3">
          The solution couldn’t load — the content service is unreachable.{' '}
          <button type="button" className="font-semibold text-ink underline" onClick={retrySource}>
            Try again
          </button>
        </p>
      )}
      <div
        ref={codeRef}
        className="source-code-frame flex min-h-[12rem] flex-1 overflow-hidden rounded-lg border border-edge bg-panel shadow-[var(--shadow-sm)]"
      >
        <TypeAlongSnippet
          code={code ?? ''}
          lang={variant?.lang ?? DEFAULT_PROGRAMMING_LANGUAGE}
          itemId={`copy-${item.id}`}
          curriculumItemId={item.id}
          langIdx={active}
          fill
          codeShape
          className="source-panel-code min-h-0 flex-1"
          onOpenRunPage={() => requestStudioStage('run')}
        />
      </div>
    </div>
  );
}
