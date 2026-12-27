import { memo, useMemo } from 'react';
import { CheckIcon, CopyIcon } from 'lucide-react';
import { useTimedKey } from '@/lib/hooks/useTimedKey';
import { cn } from '@/lib/utils/cn';
import { COPY_FEEDBACK_MS } from '@/lib/utils/copyFeedback';
import { formatJsonDisplay } from '@/lib/utils/formatJsonDisplay';
import { highlightJson } from '@/lib/utils/highlightJson';
import { writeClipboardText } from '@linearbits/shared/browser/clipboard';
import { nodeText } from '@linearbits/design/ui/typography';

export interface JsonBlockProps {
  value: unknown;
  /** CSS max-height for the scroll container. Default: 320px. */
  maxHeight?: string;
  size?: 'sm' | 'xs';
  variant?: 'panel' | 'nested';
  className?: string;
}

/**
 * Read-only pretty-printed JSON with vertical scroll.
 *
 * Memoized end to end: the diff and brief panels render one of these per
 * changed key / example value, and both the recursive formatter and the
 * per-token highlighter used to re-run on every parent render.
 */
export const JsonBlock = memo(function JsonBlock({
  value,
  maxHeight = '320px',
  size = 'sm',
  variant = 'panel',
  className,
}: JsonBlockProps) {
  const copyFlash = useTimedKey<'copied' | 'failed'>(COPY_FEEDBACK_MS);
  const copied = copyFlash.key === 'copied';
  const copyFailed = copyFlash.key === 'failed';
  const text = useMemo(() => formatJsonDisplay(value), [value]);
  const highlighted = useMemo(() => (text ? highlightJson(text) : null), [text]);
  if (!text) return null;

  const pre = (
    <pre
      style={{ maxHeight }}
      className={cn(
        'json-block nodrag ws-scroll m-0 overflow-auto font-mono leading-relaxed text-ink2',
        size === 'xs' ? nodeText.xs : nodeText.sm,
        variant === 'panel' && 'rounded-md border border-edge/60 bg-panel2/50 p-2',
        variant === 'nested' && 'rounded-sm bg-panel2/30 p-1.5',
        className,
      )}
    >
      <code>{highlighted}</code>
    </pre>
  );

  if (variant === 'panel') {
    return (
      <div className="json-block-shell group relative overflow-hidden">
        <button
          tabIndex={0}
          type="button"
          onClick={() => {
            void writeClipboardText(text)
              .then(() => copyFlash.mark('copied'))
              .catch(() => copyFlash.mark('failed'));
          }}
          aria-label={copied ? 'Copied JSON' : copyFailed ? 'Could not copy JSON' : 'Copy JSON'}
          className="nodrag absolute right-1.5 top-1.5 z-10 inline-flex items-center gap-1 rounded border border-edge/70 bg-panel/90 px-1.5 py-0.5 text-[10px] font-medium text-ink3 opacity-0 shadow-theme-xs backdrop-blur-sm transition-opacity group-hover:opacity-100 focus-visible:opacity-100 hover:text-ink"
        >
          {copied ? (
            <CheckIcon className="h-2.5 w-2.5 text-good" aria-hidden="true" />
          ) : (
            <CopyIcon className="h-2.5 w-2.5" aria-hidden="true" />
          )}
          {copied ? 'Copied' : copyFailed ? 'Copy failed' : 'Copy'}
        </button>
        {pre}
      </div>
    );
  }

  return pre;
});
