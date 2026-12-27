import { useEffect, useId, useMemo, useRef, type KeyboardEvent } from 'react';
import { usePuzzleFit } from '@linearbits/code-puzzle/hooks/puzzleFitScale';
import { BoxesIcon, PuzzleIcon, TextCursorInputIcon } from 'lucide-react';
import { ReassemblePane } from '@linearbits/code-puzzle/ReassemblePane';
import { setCodePuzzleHighlighter } from '@linearbits/code-puzzle/codeRenderer';
import { HighlightedCode } from '@/components/code/HighlightedCode';

setCodePuzzleHighlighter(HighlightedCode);
import { cn } from '@/lib/utils/cn';
import { DEFAULT_PROGRAMMING_LANGUAGE } from '@/lib/programmingLanguage';
import { EmptyState, useCanvasStatic } from '@/surfaces/collaboration/canvas';
import { ErrorBoundary } from '@/shell/ErrorBoundary';
import {
  useCodeStudioContent,
  useCodeStudioPhase,
} from '@/surfaces/learning/learn/studio/hooks/useCodeStudio';
import { SolutionViewConsent } from './ReferencePeek';
import {
  BlanksMode,
  BlocksMode,
} from '@/surfaces/learning/learn/studio/components/assemble/shared';
import { RushMode } from '@/surfaces/learning/learn/studio/components/assemble/RushMode';
import { useAssembleMode } from '@/surfaces/learning/learn/studio/components/assemble/assembleModeContext';
import { SourceEmptyState } from '@/surfaces/learning/learn/studio/components/CodeStudioSourceNotice';
import { useIsPracticeBlocked } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { LockedDrillStage } from '@/surfaces/learning/learn/premium/lockedDrillStage';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { loadReassembleProgress, saveReassembleProgress } from '@/store/user-prefs';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import { PUZZLE_DRILLS, type RunPuzzleDrill } from './runPuzzleDrills';
import { codeVariantIdentity } from '@/surfaces/learning/learn/problems/codeVariants';

const DRILL_ICON: Record<RunPuzzleDrill, typeof BoxesIcon> = {
  blocks: BoxesIcon,
  blanks: TextCursorInputIcon,
  parsons: PuzzleIcon,
};

function PuzzlePaneHead({
  icon: Icon,
  title,
  note,
}: {
  icon: typeof BoxesIcon;
  title: string;
  note: string;
}) {
  return (
    <header className="tal-run__puzzle-pane-head">
      <Icon className="h-3 w-3" aria-hidden />
      <span>{title}</span>
      <span className="tal-run__puzzle-pane-note">{note}</span>
    </header>
  );
}

/**
 * Single-Parsons "Structure" drill.
 *
 * Deliberately uses a local `onComplete` rather than the studio phase context's
 * `onReassembleComplete`: that handler advances the persisted studio phase to
 * `recall`, clears saved progress and starts the recall stopwatch. Solving a
 * puzzle on the Run stage must not move the learner's place in the spine.
 */
function StructureDrill({ onSolved }: { onSolved: () => void }) {
  const runtime = useAppRuntime();
  const { canSave } = usePersonalizationAccess();
  const { active, code } = useCodeStudioContent();
  const variantKey = code ? codeVariantIdentity(code, active) : `variant-${active}`;
  const { pieces, reassembleKey } = useCodeStudioPhase();
  const { item } = useCanvasStatic();
  // The pane only reads its initial* props at mount (it is keyed on reassembleKey),
  // so storage is re-read exactly when a fresh pane could consume it.
  const saved = useMemo(() => {
    void reassembleKey;
    return loadReassembleProgress(item.id, variantKey, canSave, runtime);
  }, [item.id, variantKey, reassembleKey, canSave, runtime]);
  if (!pieces) return null;
  return (
    <ReassemblePane
      key={reassembleKey}
      className="tal-run__parsons"
      columns
      pieces={pieces}
      lang={code?.lang ?? DEFAULT_PROGRAMMING_LANGUAGE}
      onComplete={onSolved}
      onProgress={(placedIds, trayIds, mistakes) =>
        saveReassembleProgress(
          item.id,
          variantKey,
          { placedIds, trayIds, mistakes },
          canSave,
          runtime,
        )
      }
      {...(saved
        ? {
            initialPlacedIds: saved.placedIds,
            initialTrayIds: saved.trayIds,
            initialMistakes: saved.mistakes,
          }
        : {})}
    />
  );
}

/**
 * The assemble drills, mounted in the Run stage's code column.
 *
 * The column is the full-width half of the workspace, not the console sidebar.
 * Each drill is two columns once the pane is wide enough: Blocks beside Rush,
 * the blank skeleton beside its tray, and the structure solution beside its tray.
 */
export function RunPuzzleStage({
  drill,
  setDrill,
}: {
  drill: RunPuzzleDrill;
  setDrill: (drill: RunPuzzleDrill) => void;
}) {
  const { reference, solutionView } = useCodeStudioContent();
  const { pieces } = useCodeStudioPhase();
  const { item } = useCanvasStatic();
  const barRef = useRef<HTMLDivElement>(null);
  const puzzleRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const { mode, setMode, solved, markSolved } = useAssembleMode();
  // Assembling is practice. The Run stage refuses to open this workspace for a
  // locked viewer, but the stage is a mount of its own and answers for itself.
  const practiceBlocked = useIsPracticeBlocked()(item.id);
  usePuzzleFit(puzzleRef, `${drill}:${practiceBlocked}:${pieces?.length ?? 0}`);

  // The shared drills read their mode from the assemble context; the Run toolbar
  // drives the same choice, so keep the two in step.
  useEffect(() => {
    if (mode !== drill) setMode(drill);
  }, [drill, mode, setMode]);

  if (practiceBlocked) {
    return (
      <LockedDrillStage
        drill="Assemble puzzle"
        shape="assemble"
        className="tal-run__puzzle tal-run__puzzle--locked flex"
        noticeClassName="max-w-md"
      />
    );
  }

  if (!reference.trim() && solutionView?.needsConsent) {
    return (
      <div className="tal-run__puzzle tal-run__puzzle--empty grid min-h-0 flex-1 place-items-center p-6">
        <SolutionViewConsent gate={solutionView} title="Reference solution" />
      </div>
    );
  }

  if (!pieces || !reference) {
    return (
      <div className="tal-run__puzzle tal-run__puzzle--empty grid min-h-0 flex-1 place-items-center p-6">
        <SourceEmptyState
          icon={<PuzzleIcon className="h-4 w-4" />}
          title="Nothing to assemble"
          hint="This problem has no source to break into pieces."
        />
      </div>
    );
  }

  const activeDrill = PUZZLE_DRILLS.find((entry) => entry.id === drill) ?? PUZZLE_DRILLS[0]!;

  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const count = PUZZLE_DRILLS.length;
    const next =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? (index + 1) % count
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? (index - 1 + count) % count
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? count - 1
              : null;
    if (next == null || next === index) return;
    event.preventDefault();
    const id = PUZZLE_DRILLS[next]!.id;
    setDrill(id);
    queueMicrotask(() => {
      barRef.current?.querySelector<HTMLButtonElement>(`[data-drill="${id}"]`)?.focus();
    });
  };

  return (
    <div ref={puzzleRef} className="tal-run__puzzle flex min-h-0 flex-1 flex-col">
      <div
        ref={barRef}
        className="tal-run__puzzle-bar"
        role="tablist"
        aria-label="Assemble drill"
        aria-orientation="horizontal"
      >
        <div className="tal-run__puzzle-tabs">
          {PUZZLE_DRILLS.map((entry, index) => {
            const Icon = DRILL_ICON[entry.id];
            const active = drill === entry.id;
            return (
              <button
                key={entry.id}
                type="button"
                role="tab"
                id={`${panelId}-tab-${entry.id}`}
                data-drill={entry.id}
                aria-selected={active}
                aria-controls={`${panelId}-panel`}
                tabIndex={active ? 0 : -1}
                className={cn('tal-run__puzzle-tab', active && 'tal-run__puzzle-tab--active')}
                aria-label={`${entry.label} — ${entry.hint}`}
                onClick={() => setDrill(entry.id)}
                onKeyDown={(event) => onTabKey(event, index)}
              >
                <Icon className="h-3 w-3" aria-hidden />
                <span>{entry.label}</span>
              </button>
            );
          })}
        </div>
        <p className="tal-run__puzzle-hint">{activeDrill.hint}</p>
        <span className="tal-run__puzzle-state" role="status" data-solved={solved}>
          <span className="tal-run__puzzle-state-dot" aria-hidden />
          {solved ? 'Solved' : 'In progress'}
        </span>
      </div>

      <ErrorBoundary
        label={`run-puzzle-${drill}`}
        resetKey={drill}
        fallback={
          <div className="grid min-h-0 flex-1 place-items-center p-6">
            <EmptyState
              title="This puzzle hit a snag"
              hint="Switch back to Code, then try the puzzle again."
            />
          </div>
        }
      >
        <div
          id={`${panelId}-panel`}
          role="tabpanel"
          aria-labelledby={`${panelId}-tab-${drill}`}
          className="tal-run__puzzle-body"
        >
          {drill === 'blocks' ? (
            <div className="tal-run__puzzle-split">
              <section className="tal-run__puzzle-pane" aria-label="Blocks drill">
                <PuzzlePaneHead icon={BoxesIcon} title="Blocks" note="Source order" />
                <BlocksMode />
              </section>
              <section className="tal-run__puzzle-pane" aria-label="Rush drill">
                <RushMode />
              </section>
            </div>
          ) : drill === 'blanks' ? (
            <div className="tal-run__puzzle-single">
              <BlanksMode />
            </div>
          ) : (
            <div className="tal-run__puzzle-single tal-run__puzzle-single--parsons">
              <StructureDrill onSolved={markSolved} />
            </div>
          )}
        </div>
      </ErrorBoundary>
    </div>
  );
}
