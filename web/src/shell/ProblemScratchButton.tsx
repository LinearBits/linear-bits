import { chordHint } from '@/lib/utils/keyboard';
import { NotebookPenIcon, ShapesIcon } from 'lucide-react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { openQuickScratch } from '@/store/learn/quickScratchStore';
import { preloadQuickScratchDrawer } from '@/surfaces/learning/learn/scratch/drawer/preloadQuickScratch';
import { cn } from '@/lib/utils/cn';
import { Tooltip } from '@linearbits/design/components';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useProgrammingLanguage } from '@/store/user-prefs';

export interface ProblemScratchButtonProps {
  itemId: string;
  itemTitle?: string;
  variant?: 'masthead' | 'header' | 'public' | 'compact' | 'rail' | 'crumb';
  className?: string;
  iconOnly?: boolean;
}

export function ProblemScratchButton({
  itemId,
  itemTitle,
  variant = 'masthead',
  className,
  iconOnly = false,
}: ProblemScratchButtonProps) {
  const runtime = useAppRuntime();
  const scratchEnabled = useFeatureFlag('scratch');
  const [codeLang] = useProgrammingLanguage();
  // Scratch pads save in this browser on every plan (and with the account's
  // learning on Pro), so the pad always opens; nothing here is plan-held.
  if (!scratchEnabled) return null;

  const handleClick = () => {
    openQuickScratch(
      {
        problemId: itemId,
        problemTitle: itemTitle,
        initialType: 'code',
        codeLang,
      },
      runtime,
    );
  };

  const label = 'Scratchpad';
  const title = `Open Scratchpad for ${itemTitle || itemId} (${chordHint('⌘⇧S')})`;

  if (variant === 'crumb') {
    return (
      <button
        tabIndex={0}
        type="button"
        onPointerEnter={preloadQuickScratchDrawer}
        onFocus={preloadQuickScratchDrawer}
        onClick={(event) => {
          event.stopPropagation();
          handleClick();
        }}
        title={title}
        aria-label={title}
        className={cn('problem-brief-guided__toggle overview-book-crumb-bar__scratch', className)}
      >
        <NotebookPenIcon aria-hidden="true" />
        <span className="overview-book-crumb-bar__label">Scratch</span>
      </button>
    );
  }

  if (variant === 'header' || iconOnly) {
    return (
      <button
        tabIndex={0}
        type="button"
        onPointerEnter={preloadQuickScratchDrawer}
        onFocus={preloadQuickScratchDrawer}
        onClick={handleClick}
        title={title}
        aria-label={title}
        className={cn(
          'problem-scratch-action flex h-8 w-8 items-center justify-center rounded-lg border border-edge/60 bg-panel/70 text-ink2 transition-colors hover:border-accent/60 hover:bg-accent/15 hover:text-ink',
          className,
        )}
      >
        <NotebookPenIcon aria-hidden="true" className="h-4 w-4" />
      </button>
    );
  }

  if (variant === 'rail') {
    return (
      <Tooltip label={title} side="left">
        <button
          tabIndex={0}
          type="button"
          onPointerEnter={preloadQuickScratchDrawer}
          onFocus={preloadQuickScratchDrawer}
          onClick={handleClick}
          aria-label={title}
          className={cn(
            'tal-run__popover-trigger flex items-center justify-center text-ink3 hover:text-ink',
            className,
          )}
        >
          <ShapesIcon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
          <span className="tal-run__dock-label" aria-hidden="true">
            {label}
          </span>
        </button>
      </Tooltip>
    );
  }

  if (variant === 'public') {
    return (
      <button
        tabIndex={0}
        type="button"
        onPointerEnter={preloadQuickScratchDrawer}
        onFocus={preloadQuickScratchDrawer}
        onClick={handleClick}
        title={title}
        className={cn(
          'public-problem-scratch-btn flex items-center gap-1.5 rounded-lg border border-edge/70 bg-panel px-3 py-1.5 text-xs font-semibold text-ink2 shadow-sm transition-all hover:border-accent hover:bg-accent/10 hover:text-ink',
          className,
        )}
      >
        <NotebookPenIcon aria-hidden="true" className="h-3.5 w-3.5 text-accent" />
        <span>{label}</span>
      </button>
    );
  }

  // Masthead variant
  return (
    <button
      tabIndex={0}
      type="button"
      onPointerEnter={preloadQuickScratchDrawer}
      onFocus={preloadQuickScratchDrawer}
      onClick={handleClick}
      title={title}
      aria-label={title}
      className={cn(
        'problem-book-masthead__scratch flex items-center gap-1.5 rounded-md border border-edge/60 bg-panel/60 px-2 py-1 text-xs font-medium text-ink2 transition-all hover:border-accent/60 hover:bg-accent/10 hover:text-ink',
        className,
      )}
    >
      <NotebookPenIcon aria-hidden="true" className="h-3.5 w-3.5 text-accent" />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
