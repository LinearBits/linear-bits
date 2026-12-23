/**
 * Supabase `CodeBlock` & `SimpleCodeBlock` (packages/ui-patterns/src/CodeBlock):
 * Hairline-bordered code surface with optional filename/language bar, line
 * numbers, and copy-to-clipboard action.
 */
import { CheckIcon, CopyIcon, TerminalIcon } from 'lucide-react';
import { useState, type HTMLAttributes, type ReactNode } from 'react';
import { cn } from './cn';
import { copyToClipboard } from './copyToClipboard';
import { focusRing, RADIUS_CTRL } from './typography';

export interface CodeBlockProps extends HTMLAttributes<HTMLDivElement> {
  readonly code: string;
  readonly language?: string | undefined;
  readonly filename?: string | undefined;
  readonly showLineNumbers?: boolean | undefined;
  readonly hideCopy?: boolean | undefined;
  readonly headerActions?: ReactNode;
  readonly preClassName?: string | undefined;
}

export function CodeBlock({
  code,
  language,
  filename,
  showLineNumbers = false,
  hideCopy = false,
  headerActions,
  preClassName,
  className,
  ...props
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const lines = code.replace(/\n$/, '').split('\n');

  function handleCopy() {
    copyToClipboard(code, () => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  }

  const showHeader = Boolean(filename || language || headerActions || !hideCopy);

  return (
    <div
      data-slot="code-block"
      className={cn(
        'group relative min-w-0 overflow-hidden rounded-[var(--radius)] border border-border-default bg-surface-75 text-ink',
        className,
      )}
      {...props}
    >
      {showHeader ? (
        <div className="flex items-center justify-between gap-2 border-b border-border-muted bg-surface-100 px-3 py-1.5 text-xs text-foreground-lighter">
          <div className="flex min-w-0 items-center gap-1.5 truncate font-mono">
            <TerminalIcon className="size-3.5 shrink-0 text-foreground-muted" aria-hidden="true" />
            {filename ? <span className="truncate font-medium text-ink2">{filename}</span> : null}
            {language ? (
              <span className="rounded bg-surface-200 px-1.5 py-px text-[10px] uppercase tracking-wider text-foreground-light">
                {language}
              </span>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {headerActions}
            {!hideCopy ? (
              <button
                tabIndex={0}
                type="button"
                onClick={handleCopy}
                aria-label={copied ? 'Copied code' : 'Copy code'}
                className={cn(
                  focusRing,
                  RADIUS_CTRL,
                  'inline-flex items-center gap-1 border border-border-control bg-control px-2 py-0.5 text-xs font-medium text-foreground-light transition-colors hover:border-border-control-hover hover:text-ink',
                )}
              >
                {copied ? (
                  <>
                    <CheckIcon className="size-3 text-good" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <CopyIcon className="size-3" aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
      <pre
        className={cn(
          'm-0 overflow-x-auto p-3.5 font-mono text-xs leading-relaxed text-ink',
          preClassName,
        )}
      >
        <code>
          {showLineNumbers
            ? lines.map((line, index) => (
                <span key={index} className="table-row">
                  <span
                    aria-hidden="true"
                    className="table-cell select-none pe-4 text-end text-foreground-muted tabular-nums"
                  >
                    {index + 1}
                  </span>
                  <span className="table-cell whitespace-pre">{line}</span>
                </span>
              ))
            : code}
        </code>
      </pre>
    </div>
  );
}

/** Compact inline-styled `SimpleCodeBlock` for snippets without a filename header. */
export function SimpleCodeBlock({
  code,
  language,
  hideCopy = false,
  className,
}: {
  readonly code: string;
  readonly language?: string | undefined;
  readonly hideCopy?: boolean | undefined;
  readonly className?: string | undefined;
}) {
  return (
    <CodeBlock
      code={code}
      language={language}
      hideCopy={hideCopy}
      showLineNumbers={false}
      className={className}
    />
  );
}
