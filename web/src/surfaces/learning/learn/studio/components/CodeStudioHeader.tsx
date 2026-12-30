import { chordHint } from '@/lib/utils/keyboard';
import { Fragment } from 'react';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  KeyboardIcon,
  RotateCcwIcon,
  SkipForwardIcon,
  WrapTextIcon,
} from 'lucide-react';
import { nodeIconGlyph, PanelHeaderAction, PanelHeaderMenu } from '@/surfaces/collaboration/canvas';
import type { CodeStudioPhase } from '@/store/user-prefs';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { HeaderLangTabs } from '@/surfaces/learning/learn/problems/codeVariants';
import {
  useCodeStudioContent,
  useCodeStudioEditor,
  useCodeStudioPhase,
} from '@/surfaces/learning/learn/studio/hooks/useCodeStudio';
import { ProblemGameDojoChip } from '@/surfaces/learning/learn/problems/ProblemRecallDojo';
import { useProblemRecallDojo } from '@/surfaces/learning/learn/problems/ProblemRecallDojoContext';

const PHASE_LABEL: Record<CodeStudioPhase, string> = {
  reassemble: 'Structure',
  recall: 'Recall',
};

const STEP_GLYPH = ['①', '②', '③'];

function PhaseStepper({
  seq,
  phase,
  onJump,
}: {
  seq: CodeStudioPhase[];
  phase: CodeStudioPhase;
  onJump: (p: CodeStudioPhase) => void;
}) {
  if (seq.length < 2) return null;
  const curIdx = seq.indexOf(phase);
  return (
    <div
      role="group"
      aria-label="Study phases"
      className={cn(
        'code-studio-phase-stepper nodrag flex h-7 shrink-0 items-center gap-0.5 rounded-[var(--radius)] border border-border-default bg-surface-75 px-0.5 font-medium',
        chromeText.sm,
      )}
    >
      {seq.map((p, idx) => {
        const done = idx < curIdx;
        const active = idx === curIdx;
        return (
          <Fragment key={p}>
            {idx > 0 && (
              <span className="code-studio-phase-separator text-ink3" aria-hidden>
                →
              </span>
            )}
            <button
              tabIndex={0}
              type="button"
              aria-label={`Go to ${PHASE_LABEL[p]}`}
              aria-current={active ? 'step' : undefined}
              onKeyDown={(event) => {
                const key = event.key;
                if (event.altKey || event.metaKey || event.ctrlKey || event.nativeEvent.isComposing)
                  return;
                const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
                const delta = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0;
                const target =
                  key === 'Home'
                    ? 0
                    : key === 'End'
                      ? seq.length - 1
                      : delta
                        ? (idx + (rtl ? -delta : delta) + seq.length) % seq.length
                        : null;
                if (target === null) return;
                event.preventDefault();
                event.stopPropagation();
                event.currentTarget.parentElement?.querySelectorAll('button')[target]?.focus();
              }}
              onClick={(e) => {
                e.stopPropagation();
                onJump(p);
                // Release so the Recall attempt editor can take keyboard focus.
                e.currentTarget.blur();
              }}
              className={cn(
                'code-studio-phase-step flex h-6 items-center gap-1 rounded-[calc(var(--radius)-2px)] border-b-2 px-1.5 transition-colors',
                active
                  ? 'code-studio-phase-step--active border-brand bg-surface-100 text-ink'
                  : done
                    ? 'code-studio-phase-step--done border-transparent text-good hover:bg-surface-100'
                    : 'code-studio-phase-step--todo border-transparent text-ink3 hover:bg-surface-100 hover:text-ink2',
              )}
            >
              <span aria-hidden className="code-studio-phase-glyph font-mono">
                {done ? '✓' : (STEP_GLYPH[idx] ?? String(idx + 1))}
              </span>
              {PHASE_LABEL[p]}
            </button>
          </Fragment>
        );
      })}
    </div>
  );
}

function ToolbarDivider() {
  return (
    <span
      className="code-studio-toolbar-divider mx-0.5 h-4 w-px shrink-0 bg-border-default"
      aria-hidden
    />
  );
}

/** Inline header controls — icon-only with tooltips. */
export function CodeStudioToolbar() {
  const { variants, proSolutionLanguages, active, setActive } = useCodeStudioContent();
  const { game } = useProblemRecallDojo();
  const { editorPrefs, setEditorPrefs } = useCodeStudioEditor();
  const {
    phase,
    phaseSeq,
    goToPhase,
    advance,
    nextLabel,
    hasReassemble,
    resetReassemble,
    phaseLocked,
  } = useCodeStudioPhase();
  const dojoTools = game.hasGame ? (
    <>
      <ToolbarDivider />
      <ProblemGameDojoChip iconOnly className="shrink-0" />
    </>
  ) : null;

  if (phaseLocked) {
    return (
      <>
        <HeaderLangTabs
          variants={variants}
          active={active}
          onPick={setActive}
          proSolutionLanguages={proSolutionLanguages ?? []}
        />
        {dojoTools}
        {phase !== 'recall' && hasReassemble && (
          <>
            <ToolbarDivider />
            <PanelHeaderAction variant="ghost" title="Restart structure" onClick={resetReassemble}>
              <RotateCcwIcon className={nodeIconGlyph} />
            </PanelHeaderAction>
          </>
        )}
      </>
    );
  }

  const structureOverflow = [
    {
      label: `${editorPrefs.vim ? 'Disable' : 'Enable'} Vim (${chordHint('⌘⌥V')})`,
      icon: <KeyboardIcon className={nodeIconGlyph} />,
      onClick: () => setEditorPrefs({ vim: !editorPrefs.vim }),
    },
    {
      label: editorPrefs.wrap ? 'Disable soft-wrap' : 'Enable soft-wrap',
      icon: <WrapTextIcon className={nodeIconGlyph} />,
      onClick: () => setEditorPrefs({ wrap: !editorPrefs.wrap }),
    },
  ];

  const showStepper = phaseSeq.length > 1;
  const methodCount = variants.length;

  return (
    <>
      <PhaseStepper seq={phaseSeq} phase={phase} onJump={goToPhase} />
      {showStepper && <ToolbarDivider />}
      <HeaderLangTabs
        variants={variants}
        active={active}
        onPick={setActive}
        proSolutionLanguages={proSolutionLanguages ?? []}
      />
      {methodCount > 1 ? (
        <div
          className="hidden shrink-0 items-center gap-0.5 sm:inline-flex"
          role="group"
          aria-label="Solution variants"
        >
          <PanelHeaderAction
            variant="ghost"
            title="Previous solution variant"
            onClick={() => setActive((active + methodCount - 1) % methodCount)}
          >
            <ChevronLeftIcon className={cn(nodeIconGlyph, 'rtl:rotate-180')} aria-hidden />
          </PanelHeaderAction>
          <span
            data-testid="code-studio-method-count"
            role="status"
            aria-label={`Solution variant ${active + 1} of ${methodCount}`}
            className={cn('rounded bg-panel2 px-1.5 py-0.5 font-mono text-ink3', chromeText.xs)}
          >
            {active + 1}/{methodCount}
          </span>
          <PanelHeaderAction
            variant="ghost"
            title="Next solution variant"
            onClick={() => setActive((active + 1) % methodCount)}
          >
            <ChevronRightIcon className={cn(nodeIconGlyph, 'rtl:rotate-180')} aria-hidden />
          </PanelHeaderAction>
        </div>
      ) : null}
      {dojoTools}
      {phase !== 'recall' && (
        <>
          <ToolbarDivider />
          <PanelHeaderAction
            variant="ghost"
            title={`Skip to ${nextLabel}`}
            onClick={() => {
              advance();
              // Release so Recall attempt autofocus isn't fighting the skip control.
              (document.activeElement as HTMLElement | null)?.blur?.();
            }}
          >
            <SkipForwardIcon className={nodeIconGlyph} />
          </PanelHeaderAction>
          {hasReassemble && (
            <PanelHeaderAction variant="ghost" title="Restart structure" onClick={resetReassemble}>
              <RotateCcwIcon className={nodeIconGlyph} />
            </PanelHeaderAction>
          )}
          <PanelHeaderMenu title="More actions" items={structureOverflow} />
        </>
      )}
    </>
  );
}
