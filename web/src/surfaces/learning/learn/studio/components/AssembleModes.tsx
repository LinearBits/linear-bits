import { useCallback, useMemo } from 'react';
import { PuzzleIcon } from 'lucide-react';
import '@/styles/assemble-games.css';
import { ResizeHandle } from '@/components/shared/ResizablePanels';
import { useResizeSplit } from '@/lib/hooks/useResizeSplit';
import {
  ASSEMBLE_BLOCKS_DEFAULT,
  ASSEMBLE_BLOCKS_MAX,
  ASSEMBLE_BLOCKS_MIN,
} from '@/lib/editor/resizeSplit';
import { cn } from '@/lib/utils/cn';
import { DEFAULT_PROGRAMMING_LANGUAGE } from '@/lib/programmingLanguage';
import { useMediaQuery } from '@/lib/utils/useMediaQuery';
import { Label, useCanvasStatic } from '@/surfaces/collaboration/canvas';
import {
  useCodeStudioContent,
  useCodeStudioPhase,
} from '@/surfaces/learning/learn/studio/hooks/useCodeStudio';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { loadReassembleProgress, saveReassembleProgress } from '@/store/user-prefs';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import { ReassemblePane } from '@linearbits/code-puzzle/ReassemblePane';
import { setCodePuzzleHighlighter } from '@linearbits/code-puzzle/codeRenderer';
import { HighlightedCode } from '@/components/code/HighlightedCode';

setCodePuzzleHighlighter(HighlightedCode);
import { useAssembleLayoutPrefs } from '@/store/user-prefs/assembleLayoutPrefs';
import { BlanksMode, BlocksMode } from './assemble/shared';
import { SourceEmptyState } from './CodeStudioSourceNotice';
import { RushMode } from './assemble/RushMode';
import { useAssembleMode } from './assemble/assembleModeContext';
import {
  PracticeAccessContext,
  useCatalogItemAccess,
} from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { LockedDrillStage } from '@/surfaces/learning/learn/premium/lockedDrillStage';
import { codeVariantIdentity } from '@/domain/learn/codeVariants';

/**
 * Single-Parsons "Structure" drill (former standalone `reassemble` panel).
 *
 * Completes into the assemble context, not the studio phase's
 * `onReassembleComplete` — the same split RunPuzzleStage makes. That handler
 * persists the studio phase as Recall, clears saved progress, logs an attempt
 * and starts the recall stopwatch, so solving the puzzle on Build → Rebuild set
 * the hidden Implement pane's clock running and moved the Code panel's place.
 */
function ParsonsMode() {
  const runtime = useAppRuntime();
  const { canMark: canSave } = usePersonalizationAccess();
  const { active, code } = useCodeStudioContent();
  const variantKey = code ? codeVariantIdentity(code, active) : `variant-${active}`;
  const { pieces, reassembleKey } = useCodeStudioPhase();
  const { markSolved } = useAssembleMode();
  const { item } = useCanvasStatic();
  // Seeds a pane keyed by reassembleKey; re-reading storage on every render is wasted work.
  const saved = useMemo(
    () => loadReassembleProgress(item.id, variantKey, canSave, runtime),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-read when the pane remounts
    [item.id, variantKey, canSave, reassembleKey, runtime],
  );
  if (!pieces) return null;
  return (
    <ReassemblePane
      key={reassembleKey}
      pieces={pieces}
      lang={code?.lang ?? DEFAULT_PROGRAMMING_LANGUAGE}
      onComplete={markSolved}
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

/** Matches Tailwind `lg` — side-by-side Blocks | Rush with a drag handle. */
const ASSEMBLE_SIDE_BY_SIDE_QUERY = '(min-width: 1024px)';

export function AssembleModes() {
  const { reference } = useCodeStudioContent();
  const { pieces } = useCodeStudioPhase();
  const { mode } = useAssembleMode();
  const { item } = useCanvasStatic();
  // One gate for the whole family: Blocks, Rush, Blanks and Parsons are all
  // piece-assembly drills, and they only ever render through here.
  const access = useCatalogItemAccess(item.id);
  const sideBySide = useMediaQuery(ASSEMBLE_SIDE_BY_SIDE_QUERY);
  const [layout, setLayout] = useAssembleLayoutPrefs();
  const onSplitPctChange = useCallback(
    (blocksPct: number) => setLayout({ blocksPct }),
    [setLayout],
  );
  const { containerRef, splitPct, handleProps } = useResizeSplit({
    direction: 'horizontal',
    splitPct: layout.blocksPct,
    onSplitPctChange,
    minPct: ASSEMBLE_BLOCKS_MIN,
    maxPct: ASSEMBLE_BLOCKS_MAX,
    defaultPct: ASSEMBLE_BLOCKS_DEFAULT,
  });

  if (!pieces || !reference) {
    return (
      <div className="assemble-mode-empty grid min-h-0 flex-1 place-items-center p-4">
        <SourceEmptyState
          icon={<PuzzleIcon className="h-4 w-4" />}
          title="Nothing to assemble"
          hint="This problem has no source to break into pieces."
        />
      </div>
    );
  }

  // After the empty check, so a problem with nothing to assemble still says so
  // rather than pitching a drill that does not exist.
  if (access.state !== 'open') {
    return (
      <PracticeAccessContext.Provider value={access}>
        <LockedDrillStage
          drill="Assemble"
          shape="assemble"
          className="assemble-mode-locked flex"
          testId="assemble-locked"
        />
      </PracticeAccessContext.Provider>
    );
  }

  const modeSummaryLabel =
    mode === 'blocks' ? 'Blocks & Rush' : mode === 'blanks' ? 'Fill Blanks' : 'Parsons Order';

  return (
    <div className="study-assemble-shell assemble-mode-shell flex h-full min-h-0 flex-1 flex-col">
      <div
        data-testid="assemble-piece-summary"
        className="flex items-center justify-between border-b border-edge/60 bg-panel2/30 px-2.5 py-1 text-[length:var(--fs-tight,11px)] text-ink3"
      >
        <span>{modeSummaryLabel}</span>
        <span className="font-mono">{pieces.length} code blocks</span>
      </div>
      <div className="assemble-mode-workspace flex min-h-0 flex-1 flex-col overflow-hidden p-2">
        {mode === 'blocks' && (
          <div
            ref={containerRef}
            className={cn(
              'assemble-mode assemble-mode--blocks-rush flex min-h-0 flex-1 overflow-hidden',
              sideBySide
                ? 'flex-row resizable-panels resizable-panels--horizontal'
                : 'flex-col gap-3',
            )}
          >
            <div
              data-testid="assemble-blocks-col"
              className={cn(
                'assemble-blocks-rush-col assemble-blocks-rush-col--blocks flex min-h-0 min-w-0 flex-col gap-1.5 overflow-hidden',
                sideBySide ? 'shrink-0' : 'flex-1',
              )}
              style={sideBySide ? { width: `${splitPct}%` } : undefined}
            >
              <Label>Blocks</Label>
              <BlocksMode />
            </div>
            {sideBySide ? (
              <ResizeHandle
                direction="horizontal"
                handleProps={handleProps}
                label="Resize Blocks and Rush columns"
              />
            ) : null}
            <div
              data-testid="assemble-rush-col"
              className="assemble-blocks-rush-col assemble-blocks-rush-col--rush flex min-h-0 min-w-0 flex-1 flex-col gap-1.5 overflow-hidden"
            >
              <Label>Rush</Label>
              <RushMode />
            </div>
          </div>
        )}
        {mode === 'blanks' && (
          <div className="assemble-mode-workspace__blanks min-h-0 flex-1 overflow-auto">
            <BlanksMode />
          </div>
        )}
        {mode === 'parsons' && (
          <div className="assemble-mode-workspace__parsons min-h-0 flex-1 overflow-hidden">
            <ParsonsMode />
          </div>
        )}
      </div>
    </div>
  );
}
