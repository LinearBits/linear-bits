import { useEffect, useId, useRef, useState } from 'react';
import { BookmarkCheckIcon, CheckIcon, FlagIcon, XIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import {
  clearProblemConfidence,
  CONFIDENCE_LEVELS,
  CONFIDENCE_META,
  setProblemConfidence,
  useProblemConfidence,
  type ConfidenceLevel,
} from '@/store/persistence/problemConfidence';

const TONE_BADGE: Record<'good' | 'warn' | 'bad' | 'accent', string> = {
  good: 'border-good/35 bg-goodbg text-good',
  warn: 'border-warn/35 bg-warnbg text-warn',
  bad: 'border-bad/35 bg-badbg text-bad',
  accent: 'border-accent/35 bg-accent-bg text-accent',
};

export interface ProblemConfidenceButtonProps {
  readonly itemId: string;
  readonly className?: string;
}

/**
 * Per-problem interview confidence triage (`Solid` | `Shaky` | `Revisit` | `Tricky edge`)
 * with an optional 1-line "gotcha cue" surfaced on Dashboard and Interview Cheat Sheet.
 */
export function ProblemConfidenceButton({ itemId, className }: ProblemConfidenceButtonProps) {
  const entry = useProblemConfidence(itemId);
  const [open, setOpen] = useState(false);
  const [gotchaDraft, setGotchaDraft] = useState(entry?.gotcha ?? '');
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setGotchaDraft(entry?.gotcha ?? '');
  }, [entry?.gotcha, itemId]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const meta = entry ? CONFIDENCE_META[entry.level] : null;

  const pickLevel = (level: ConfidenceLevel) => {
    setProblemConfidence(itemId, level, gotchaDraft);
  };

  const saveGotcha = () => {
    const level = entry?.level ?? 'shaky';
    setProblemConfidence(itemId, level, gotchaDraft);
    setOpen(false);
  };

  return (
    <div className={cn('relative shrink-0', className)} ref={rootRef}>
      <Tooltip
        label={meta ? `Interview confidence: ${meta.label}` : 'Tag interview confidence & gotcha'}
        side="bottom"
      >
        <button
          ref={triggerRef}
          tabIndex={0}
          type="button"
          data-testid="problem-confidence-trigger"
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          aria-label={meta ? `Confidence: ${meta.label}` : 'Tag interview confidence'}
          onClick={() => setOpen((prev) => !prev)}
          className={cn(
            'inline-flex h-7 items-center gap-1.5 rounded-md border px-2 text-xs font-medium transition-[color,border-color,background-color,transform] duration-150 active:scale-[0.98]',
            meta
              ? TONE_BADGE[meta.tone]
              : 'border-edge bg-panel2/70 text-ink2 hover:border-border-control-hover hover:text-ink',
          )}
        >
          {meta ? (
            <BookmarkCheckIcon className="size-3.5" aria-hidden="true" />
          ) : (
            <FlagIcon className="size-3.5" aria-hidden="true" />
          )}
          <span className="hidden sm:inline">{meta ? meta.shortLabel : 'Confidence'}</span>
        </button>
      </Tooltip>

      {open ? (
        <div
          id={panelId}
          role="dialog"
          aria-label="Interview confidence triage"
          className="absolute end-0 top-full z-[var(--z-dropdown)] mt-1.5 w-72 max-w-[calc(100vw-1.5rem)] rounded-lg border border-edge bg-panel p-3 shadow-floating"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-ink">How ready are you on this?</span>
            <button
              tabIndex={0}
              type="button"
              aria-label="Close confidence picker"
              onClick={() => setOpen(false)}
              className="grid size-6 place-items-center rounded text-ink3 hover:bg-panel2 hover:text-ink"
            >
              <XIcon className="size-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Confidence level">
            {CONFIDENCE_LEVELS.map((level) => {
              const item = CONFIDENCE_META[level];
              const active = entry?.level === level;
              return (
                <button
                  key={level}
                  tabIndex={0}
                  type="button"
                  aria-pressed={active}
                  onClick={() => pickLevel(level)}
                  className={cn(
                    'flex items-center justify-between gap-1 rounded-md border px-2 py-1.5 text-left text-xs font-medium transition-colors',
                    active
                      ? TONE_BADGE[item.tone]
                      : 'border-edge bg-bg text-ink2 hover:border-border-control-hover hover:text-ink',
                  )}
                >
                  <span>{item.shortLabel}</span>
                  {active ? <CheckIcon className="size-3.5 shrink-0" aria-hidden="true" /> : null}
                </button>
              );
            })}
          </div>

          {meta ? <p className="mt-2 text-xs text-ink3">{meta.hint}</p> : null}

          <label className="mt-2.5 block">
            <span className="mb-1 block text-xs font-medium text-ink2">
              1-line gotcha cue (optional)
            </span>
            <input
              type="text"
              maxLength={180}
              value={gotchaDraft}
              onChange={(event) => setGotchaDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  saveGotcha();
                }
              }}
              placeholder="e.g. Sort by start time; guard empty input"
              className="h-8 w-full rounded-md border border-edge bg-bg px-2.5 text-xs text-ink placeholder:text-ink3 focus-visible:outline-2 focus-visible:outline-accent"
            />
          </label>

          <div className="mt-2.5 flex items-center justify-between gap-2">
            {entry ? (
              <button
                tabIndex={0}
                type="button"
                onClick={() => {
                  clearProblemConfidence(itemId);
                  setGotchaDraft('');
                  setOpen(false);
                }}
                className="text-xs text-ink3 hover:text-bad"
              >
                Clear tag
              </button>
            ) : (
              <span />
            )}
            <button
              tabIndex={0}
              type="button"
              onClick={saveGotcha}
              className="rounded-md bg-primary-solid px-2.5 py-1 text-xs font-semibold text-primary-solid-foreground transition-[background-color,transform] duration-150 hover:bg-primary-solid-hover active:scale-[0.98]"
            >
              Save cue
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
