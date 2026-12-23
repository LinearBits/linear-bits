import type { ReactNode } from 'react';
import { RotateCcwIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { EmptyState } from '@/surfaces/collaboration/canvas';
import type { CodeStudioSourceState } from '../hooks/codeStudioContextStore';
import { useCodeStudioContent } from '../hooks/useCodeStudio';

/**
 * What stands in for practice content while its source is not there: a status
 * line while it resolves, a retry card when the read failed. One copy, so the
 * provider's own gate and every pane under a kept page say the same thing.
 */
export function CodeStudioSourceNotice({
  state,
  onRetry,
}: {
  state: Exclude<CodeStudioSourceState, 'ready'>;
  onRetry: () => void;
}) {
  if (state === 'loading') {
    return (
      <p role="status" className={cn('code-studio-empty px-3 py-2 text-ink3', chromeText.base)}>
        Preparing practice…
      </p>
    );
  }
  return (
    <div
      role="status"
      className={cn('code-studio-empty flex flex-col gap-2 px-3 py-2 text-ink3', chromeText.base)}
    >
      <p>
        Practice code couldn’t load — the content service is unreachable. If trying again doesn’t
        help, reload the page.
      </p>
      <button
        tabIndex={0}
        type="button"
        onClick={onRetry}
        className="self-start rounded-lg border border-edge px-3 py-1.5 font-semibold text-ink transition hover:bg-panel2"
      >
        <RotateCcwIcon className="mr-1.5 inline h-3.5 w-3.5" aria-hidden />
        Try again
      </button>
    </div>
  );
}

/**
 * The empty state of a pane whose body needs the solution text. Under a kept
 * page that text is simply absent while it loads or after its read failed, and
 * "this problem has no solution" is a false thing to tell the learner then.
 */
export function SourceEmptyState(props: {
  readonly icon?: ReactNode;
  readonly title: string;
  readonly hint?: string;
}) {
  const { sourceState, retrySource } = useCodeStudioContent();
  if (sourceState === 'loading' || sourceState === 'failed') {
    return <CodeStudioSourceNotice state={sourceState} onRetry={retrySource} />;
  }
  return <EmptyState {...props} />;
}
