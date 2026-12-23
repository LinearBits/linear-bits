/**
 * MultipleCodeBlock — one code block with tabbed variants (npm / pnpm / yarn,
 * JS / Python, …). ARIA tabs with automatic activation and Arrow/Home/End
 * navigation, an optional `storageKey` that remembers the chosen tab in
 * localStorage, and a copy button for the active file. The body reuses
 * `CodeBlock` (header hidden) so code styling stays in one place.
 *
 * Adapted from Supabase packages/ui-patterns/src/MultipleCodeBlock (Apache-2.0).
 */
import { CheckIcon, CopyIcon } from 'lucide-react';
import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  useState,
  type HTMLAttributes,
  type KeyboardEvent,
} from 'react';
import { cn } from './cn';
import { CodeBlock } from './CodeBlock';
import { copyToClipboard } from './copyToClipboard';
import { focusRing, RADIUS_CTRL, RADIUS_SHELL } from './typography';

export interface MultipleCodeBlockFile {
  readonly name: string;
  readonly language?: string | undefined;
  readonly code: string;
}

export interface MultipleCodeBlockProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onCopy'> {
  readonly files: readonly MultipleCodeBlockFile[];
  /** Controlled active file name. */
  readonly value?: string | undefined;
  /** Initial file name when uncontrolled; defaults to the first file. */
  readonly defaultValue?: string | undefined;
  readonly onValueChange?: ((name: string) => void) | undefined;
  /** localStorage key used to remember the chosen tab across mounts / pages. */
  readonly storageKey?: string | undefined;
  readonly showLineNumbers?: boolean | undefined;
  /** Accessible name for the tab list. Default "Code variants". */
  readonly tabListLabel?: string | undefined;
  readonly onCopy?: ((file: MultipleCodeBlockFile) => void) | undefined;
}

function readStored(key: string | undefined): string | null {
  if (!key || typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(key: string | undefined, value: string): void {
  if (!key || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* storage may be unavailable (private mode, quota) */
  }
}

export const MultipleCodeBlock = forwardRef<HTMLDivElement, MultipleCodeBlockProps>(
  function MultipleCodeBlock(
    {
      files,
      value,
      defaultValue,
      onValueChange,
      storageKey,
      showLineNumbers = false,
      tabListLabel = 'Code variants',
      onCopy,
      className,
      ...props
    },
    ref,
  ) {
    const baseId = useId();
    const isControlled = value !== undefined;
    const [internal, setInternal] = useState<string | undefined>(defaultValue);
    const [copied, setCopied] = useState(false);
    const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
    const copyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

    const filesRef = useRef(files);
    filesRef.current = files;

    // Restore the persisted tab after mount (keeps SSR markup deterministic).
    useEffect(() => {
      if (isControlled) return;
      const stored = readStored(storageKey);
      if (stored !== null && filesRef.current.some((file) => file.name === stored)) {
        setInternal(stored);
      }
    }, [isControlled, storageKey]);

    useEffect(() => () => clearTimeout(copyTimer.current), []);

    const requested = isControlled ? value : internal;
    const activeIndex = Math.max(
      0,
      files.findIndex((file) => file.name === requested),
    );
    const active = files[activeIndex];

    function select(index: number, focus: boolean) {
      const file = files[index];
      if (!file) return;
      if (focus) tabRefs.current[index]?.focus();
      if (file.name === active?.name) return;
      if (!isControlled) setInternal(file.name);
      writeStored(storageKey, file.name);
      setCopied(false);
      onValueChange?.(file.name);
    }

    function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
      const last = files.length - 1;
      let next: number | null = null;
      if (event.key === 'ArrowRight') next = index === last ? 0 : index + 1;
      else if (event.key === 'ArrowLeft') next = index === 0 ? last : index - 1;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = last;
      if (next === null) return;
      event.preventDefault();
      select(next, true);
    }

    function handleCopy() {
      if (!active) return;
      const file = active;
      copyToClipboard(file.code, () => {
        setCopied(true);
        onCopy?.(file);
        clearTimeout(copyTimer.current);
        copyTimer.current = setTimeout(() => setCopied(false), 1800);
      });
    }

    if (files.length === 0) return null;

    return (
      <div
        ref={ref}
        data-slot="multiple-code-block"
        className={cn(
          'min-w-0 overflow-hidden border border-border-default bg-surface-75',
          RADIUS_SHELL,
          className,
        )}
        {...props}
      >
        <div className="flex items-center justify-between gap-2 border-b border-border-muted bg-surface-100 pe-2">
          <div
            role="tablist"
            aria-label={tabListLabel}
            className="flex min-w-0 gap-4 overflow-x-auto px-3"
          >
            {files.map((file, index) => {
              const selected = index === activeIndex;
              return (
                <button
                  key={file.name}
                  ref={(node) => {
                    tabRefs.current[index] = node;
                  }}
                  type="button"
                  role="tab"
                  id={`${baseId}-tab-${index}`}
                  aria-selected={selected}
                  aria-controls={`${baseId}-panel-${index}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => select(index, false)}
                  onKeyDown={(event) => handleKeyDown(event, index)}
                  className={cn(
                    focusRing,
                    '-mb-px whitespace-nowrap border-b-2 py-2 font-mono text-xs transition-colors',
                    selected
                      ? 'border-accent text-ink'
                      : 'border-transparent text-ink3 hover:text-ink2',
                  )}
                >
                  {file.name}
                </button>
              );
            })}
          </div>
          <button
            tabIndex={0}
            type="button"
            onClick={handleCopy}
            aria-label={
              copied ? `Copied ${active?.name ?? 'code'}` : `Copy ${active?.name ?? 'code'}`
            }
            className={cn(
              focusRing,
              RADIUS_CTRL,
              'inline-flex shrink-0 items-center gap-1 border border-border-control bg-control px-2 py-0.5 text-xs font-medium text-ink2 transition-colors hover:border-border-control-hover hover:text-ink',
            )}
          >
            {copied ? (
              <CheckIcon className="size-3 text-good" aria-hidden="true" />
            ) : (
              <CopyIcon className="size-3" aria-hidden="true" />
            )}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
        {files.map((file, index) => (
          <div
            key={file.name}
            role="tabpanel"
            id={`${baseId}-panel-${index}`}
            aria-labelledby={`${baseId}-tab-${index}`}
            data-language={file.language}
            hidden={index !== activeIndex}
            tabIndex={0}
            className={cn(focusRing, 'max-h-72 overflow-y-auto')}
          >
            <CodeBlock
              code={file.code.trim()}
              hideCopy
              showLineNumbers={showLineNumbers}
              className="rounded-none border-0 bg-transparent"
            />
          </div>
        ))}
        <span className="sr-only" aria-live="polite">
          {copied ? 'Copied to clipboard' : ''}
        </span>
      </div>
    );
  },
);
