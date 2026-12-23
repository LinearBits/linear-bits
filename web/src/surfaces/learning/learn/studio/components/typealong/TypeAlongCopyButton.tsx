import { CheckIcon, CopyIcon } from 'lucide-react';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { cn } from '@/lib/utils/cn';

/**
 * Hover-revealed "Copy" button anchored at the top-right of a Type-Along code
 * surface (.tal-surface). Mirrors CodeMirror's `.cm-copy-code` affordance while
 * keeping typing focus undisturbed when clicked.
 */
export function TypeAlongCopyButton({
  code,
  hidden = false,
  className,
}: {
  code: string;
  hidden?: boolean;
  className?: string;
}) {
  const { copied, copy } = useCopyFeedback();

  if (hidden || !code.trim()) return null;

  return (
    <div className={cn('tal-copy-code-anchor', className)}>
      <button
        tabIndex={0}
        type="button"
        className="tal-copy-code nodrag"
        title="Copy code"
        aria-label={copied ? 'Code copied' : 'Copy code'}
        data-copied={copied ? '' : undefined}
        onMouseDown={(event) => {
          event.preventDefault();
          event.stopPropagation();
        }}
        onPointerDown={(event) => {
          event.stopPropagation();
        }}
        onClick={(event) => {
          event.stopPropagation();
          void copy(code);
        }}
      >
        {copied ? (
          <CheckIcon className="h-3 w-3 shrink-0" aria-hidden />
        ) : (
          <CopyIcon className="h-3 w-3 shrink-0" aria-hidden />
        )}
        <span>{copied ? 'Copied' : 'Copy'}</span>
      </button>
    </div>
  );
}
