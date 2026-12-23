import { useEffect, useMemo } from 'react';
import { XIcon, CopyIcon, CheckIcon, AlertTriangleIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { COPY_FEEDBACK_MS } from '@/lib/utils/copyFeedback';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '../../../../shell/chromeUi';
import { useWorkspaceChrome } from '@/store/workspace';
import { useCanvasFrame } from '../CanvasContext';
import { useReplayStoreOptional } from '@/store/replay';
import { generateTrace } from '@/lib/canvas';
import { copyText } from '@/platform/clipboard';
import { Label } from '@/components/shared/nodeui';
import { useTransientValue } from '@/hooks/useTransientValue';

/** Global trace panel — full generated move trace (Strudel PatternPanel). */
export function TracePreviewPanel() {
  const { tracePreviewOpen, setTracePreviewOpen } = useWorkspaceChrome();
  const { frames, player } = useCanvasFrame();
  const replay = useReplayStoreOptional();
  const [copyStatus, showCopyStatus] = useTransientValue<'idle' | 'copied' | 'failed'>('idle');
  const copied = copyStatus === 'copied';
  const copyFailed = copyStatus === 'failed';

  useEffect(() => {
    if (!tracePreviewOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTracePreviewOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tracePreviewOpen, setTracePreviewOpen]);

  const replayTrace = replay?.trace;
  const traceText = useMemo(
    () => (tracePreviewOpen ? replayTrace || generateTrace(frames) : ''),
    [tracePreviewOpen, replayTrace, frames],
  );

  if (!tracePreviewOpen) return null;

  const header = `Generated trace · step ${player.index + 1}/${frames.length}`;

  const copy = () => {
    void copyText(traceText).then((ok) => {
      showCopyStatus(ok ? 'copied' : 'failed', COPY_FEEDBACK_MS);
    });
  };

  return (
    <div className="trace-preview pointer-events-none fixed inset-x-0 bottom-12 z-40 flex justify-end px-3 pb-1.5">
      <div className="trace-preview__card pointer-events-auto w-[min(50vw,560px)] overflow-hidden rounded-lg border border-edge bg-panel shadow-[var(--shadow-xl)]">
        <header className="trace-preview__header flex items-center gap-1.5 border-b border-edge px-2 py-1">
          <Label className="flex-1 truncate">{header}</Label>
          <Tooltip label={copyFailed ? 'Copy failed — try again' : 'Copy trace'}>
            <button
              tabIndex={0}
              type="button"
              onClick={copy}
              aria-label={copyFailed ? 'Copy trace failed, try again' : 'Copy trace'}
              className="trace-preview__action grid h-5 w-5 place-items-center rounded-md text-ink3 hover:bg-panel2 hover:text-ink"
            >
              {copyFailed ? (
                <AlertTriangleIcon className="h-3 w-3 text-bad" />
              ) : copied ? (
                <CheckIcon className="h-3 w-3 text-good" />
              ) : (
                <CopyIcon className="h-3 w-3" />
              )}
            </button>
          </Tooltip>
          <button
            tabIndex={0}
            type="button"
            onClick={() => setTracePreviewOpen(false)}
            className="trace-preview__action grid h-5 w-5 place-items-center rounded-md text-ink3 hover:bg-panel2 hover:text-ink"
            aria-label="Close trace preview"
          >
            <XIcon className="h-3 w-3" />
          </button>
        </header>
        <pre
          className={cn(
            'trace-preview__body ws-scroll max-h-[240px] overflow-auto p-2 font-mono leading-relaxed text-ink2',
            chromeText.sm,
          )}
        >
          {traceText}
        </pre>
      </div>
    </div>
  );
}
