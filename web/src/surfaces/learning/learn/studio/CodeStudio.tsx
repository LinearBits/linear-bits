import {
  lazy,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Item } from '@/content/types';
import type { EditorView } from '@codemirror/view';
import { Check, Copy, RotateCcw } from 'lucide-react';
import { nodeIconGlyph, PanelHeaderMenu, useCanvasStatic } from '@/surfaces/collaboration/canvas';
import { ReassemblePane } from '@linearbits/code-puzzle/ReassemblePane';
import { setCodePuzzleHighlighter } from '@linearbits/code-puzzle/codeRenderer';
import { HighlightedCode } from '@/components/code/HighlightedCode';

setCodePuzzleHighlighter(HighlightedCode);
import { problemContentIdForItem } from '@/content/catalog';
import { matchScore, resolveCodePieces } from '@/lib/code';
import { DEFAULT_PROGRAMMING_LANGUAGE } from '@/lib/programmingLanguage';
import {
  nextPhase,
  phaseSequence,
  saveReassembleProgress,
  type CodeStudioPhase,
  type PhaseAvailability,
  useEditorPrefs,
} from '@/store/user-prefs';
import { problemSourceLookupId } from '@/lib/run/problemSourceAvailability';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import { useProblemStreak } from '@/store/persistence';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { useWorkspaceAppearance, useWorkspaceNavigation } from '@/store/workspace';
import {
  codeVariantIdentity,
  useCodeVariantSelection,
  useProblemCodeVariants,
} from '@/surfaces/learning/panels/shared/codeVariants';
import { invalidateRunRecallAttempt } from '@/store/study/runRecallAttempt';
import {
  CodeStudioClockContext,
  CodeStudioContentContext,
  CodeStudioDraftContext,
  CodeStudioEditorContext,
  CodeStudioPhaseContext,
  SharedCodeStudioItemContext,
  type CodeStudioSourceState,
} from './hooks/codeStudioContextStore';
import {
  useCodeStudioContent,
  useCodeStudioDraft,
  useCodeStudioEditor,
  useCodeStudioPhase,
} from './hooks/useCodeStudio';
import { useCodeStudioTimer } from './hooks/useCodeStudioTimer';
import { useCodeStudioRecallShortcuts } from './hooks/useCodeStudioRecallShortcuts';
import { useRecallDraftHandler } from './hooks/useRecallDraftHandler';
import { useCodeStudioMachine } from './hooks/useCodeStudioMachine';
import { useProblemSourceStatus } from './hooks/useProblemSourceStatus';
import { solutionComplexity } from './solutionComplexity';
import { CodeStudioSourceNotice } from './components/CodeStudioSourceNotice';
import { StruggleHintOffer } from './components/StruggleHintOffer';
import {
  PracticeAccessContext,
  useCatalogItemAccess,
} from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { LockedDrillStage } from '@/surfaces/learning/learn/premium/lockedDrillStage';

export { CodeStudioToolbar } from './components/CodeStudioHeader';

const RecallEditorShell = lazy(() =>
  import('./components/RecallEditorShell').then((module) => ({
    default: module.RecallEditorShell,
  })),
);

const PHASE_LABEL: Record<CodeStudioPhase, string> = {
  reassemble: 'Structure',
  recall: 'Recall',
};

function ProblemSourceRedirect({ itemId, itemTitle }: { itemId: string; itemTitle: string }) {
  const { reportProblemSourceUnavailable } = useWorkspaceNavigation();
  useEffect(() => {
    reportProblemSourceUnavailable(itemId, itemTitle);
  }, [itemId, itemTitle, reportProblemSourceUnavailable]);
  return null;
}

interface CodeStudioProviderProps {
  children: ReactNode;
  phaseLock?: CodeStudioPhase;
  /**
   * The problem page stays mounted while practice code resolves. A missing
   * solution then shows inside the code panel, not in place of the two columns.
   * The panes that need the solution read `sourceState` off the content context
   * and show the loading or retry notice themselves.
   */
  keepPage?: boolean;
}

export function CodeStudioProvider({
  children,
  phaseLock,
  keepPage = false,
}: CodeStudioProviderProps) {
  const { item } = useCanvasStatic();
  const sharedItemId = useContext(SharedCodeStudioItemContext);
  // A shared provider above already owns this problem's page-level studio. A
  // second one here kept its own variant pick (and its own fetches, probes,
  // timer and listeners), so the two surfaces disagreed about the method.
  if (keepPage && !phaseLock && sharedItemId === item.id) return <>{children}</>;
  return (
    <CodeStudioState item={item} keepPage={keepPage} {...(phaseLock ? { phaseLock } : {})}>
      {children}
    </CodeStudioState>
  );
}

/**
 * One page-level CodeStudio state for every surface below that shows `item`
 * (see {@link SharedCodeStudioItemContext}). Their own `keepPage` providers
 * read this one instead of starting another.
 */
export function SharedCodeStudioProvider({ item, children }: { item: Item; children: ReactNode }) {
  return (
    <CodeStudioState item={item} keepPage>
      <SharedCodeStudioItemContext.Provider value={item.id}>
        {children}
      </SharedCodeStudioItemContext.Provider>
    </CodeStudioState>
  );
}

function CodeStudioState({
  item,
  children,
  phaseLock,
  keepPage = false,
}: CodeStudioProviderProps & { item: Item }) {
  const sourceId = problemSourceLookupId(item);
  const [sourceProbe, setSourceProbe] = useState(0);
  const sourceStatus = useProblemSourceStatus(sourceId, sourceProbe);
  const access = useCatalogItemAccess(item.id);
  const { theme } = useWorkspaceAppearance();
  const streak = useProblemStreak(item.id);
  const {
    variants,
    problem,
    proSolutionLanguages,
    resolved: variantsResolved,
    retry: retryVariants,
    selectionKey,
    selectionReady,
  } = useProblemCodeVariants(problemContentIdForItem(item), undefined, sourceId, item.id);
  const { active, setActive } = useCodeVariantSelection(
    variants,
    item.id,
    selectionKey,
    selectionReady,
  );
  const retrySource = useCallback(() => {
    setSourceProbe((n) => n + 1);
    retryVariants();
  }, [retryVariants]);
  // Empty variants on a verified problem are a fetch miss or a read-tier
  // paywall (solutions stripped), so only an OPEN problem calls it a failure.
  // The gate below and the panes under `keepPage` read this one answer.
  const sourceState: CodeStudioSourceState =
    // A probe that never confirmed still shows code that loaded on its own.
    sourceStatus === 'failed'
      ? variantsResolved && variants.length > 0
        ? 'ready'
        : 'failed'
      : sourceStatus === 'unknown' ||
          (sourceStatus === 'available' && !variantsResolved) ||
          (variants.length === 0 && access.state === 'resolving')
        ? 'loading'
        : variants.length === 0 && access.state === 'open'
          ? 'failed'
          : 'ready';
  const [blind, setBlind] = useState(false);
  const [peek, setPeek] = useState(false);
  const { canSave: canSaveDefaults } = usePersonalizationAccess();
  const [editorPrefs, setEditorPrefs] = useEditorPrefs(canSaveDefaults);
  const draftViewRef = useRef<EditorView | null>(null);
  const formatBothRef = useRef<(() => void) | null>(null);
  const foldBothRef = useRef<{ collapse: () => void; expand: () => void } | null>(null);
  const { timerRunning, setTimerRunning, setTimerSec, timerStore } = useCodeStudioTimer(
    item.id,
    active,
  );

  const code = variants[Math.min(active, Math.max(variants.length - 1, 0))];
  const reference = code?.text ?? '';
  const methodKey = code ? codeVariantIdentity(code, active) : `variant-${active}`;
  const pieces = useMemo(() => resolveCodePieces(reference), [reference]);
  const hasReassemble = pieces !== null && pieces.length > 0;
  const av = useMemo<PhaseAvailability>(() => ({ hasPieces: hasReassemble }), [hasReassemble]);
  const phaseSeq = useMemo(() => phaseSequence(av), [av]);

  // Keyed by the variant's identity (`language:method`), like Run Studio, not by
  // the list index, which shifts whenever solutions are added or dropped.
  const draftKey = STORAGE_KEYS.DRAFT(item.id, methodKey);

  const {
    phase,
    draft,
    persistDraft,
    phaseTransition,
    reassembleKey,
    goToPhase,
    advance,
    resetReassemble,
    onReassembleComplete,
    savedReassembleProgress,
    struggle,
    noteHintLevel,
  } = useCodeStudioMachine({
    itemId: item.id,
    active,
    av,
    draftKey,
    variantKey: methodKey,
    skillIds: item.skillIds,
    contentVersion: item.contentVersion,
    setTimerRunning,
    setTimerSec,
    ...(phaseLock ? { phaseLock } : {}),
  });

  const [score, setScore] = useState(0);
  // Not gated on the phase: RecallPane hosts (Build → Implement, the Understand
  // recall column) edit this draft while the provider still sits on Structure.
  useEffect(() => {
    if (!reference) {
      setScore(0);
      return;
    }
    const idle = window.setTimeout(() => {
      setScore(matchScore(reference, draft, editorPrefs.recallIgnoreWhitespace));
    }, 120);
    return () => window.clearTimeout(idle);
  }, [draft, editorPrefs.recallIgnoreWhitespace, reference]);
  const { time: timeLabel, space: spaceLabel } = useMemo(
    () => solutionComplexity(code, problem),
    [code, problem],
  );

  useCodeStudioRecallShortcuts({
    vim: editorPrefs.vim,
    persistDraft,
    setBlind,
    fontSize: editorPrefs.fontSize,
    setEditorPrefs,
    draftViewRef,
  });

  useEffect(() => {
    if (!reference) return;
    if (phase === 'reassemble') {
      invalidateRunRecallAttempt(item.id, methodKey, 'guided-assist');
    } else if (!blind || peek) {
      invalidateRunRecallAttempt(item.id, methodKey, 'code-studio-reference');
    }
  }, [blind, item.id, methodKey, peek, phase, reference]);

  const { copied, copy } = useCopyFeedback();
  const copyRef = useCallback(async () => {
    invalidateRunRecallAttempt(item.id, methodKey, 'code-studio-copy');
    await copy(reference);
  }, [copy, item.id, methodKey, reference]);

  const contentValue = useMemo(
    () => ({
      variants,
      proSolutionLanguages,
      active,
      setActive,
      code,
      reference,
      sourceState,
      retrySource,
      hasReassemble,
      timeLabel,
      spaceLabel,
      streak,
      theme: (theme === 'dark' ? 'dark' : 'light') as 'dark' | 'light',
    }),
    [
      variants,
      proSolutionLanguages,
      active,
      setActive,
      code,
      reference,
      sourceState,
      retrySource,
      hasReassemble,
      timeLabel,
      spaceLabel,
      streak,
      theme,
    ],
  );

  const phaseValue = useMemo(
    () => ({
      phase,
      phaseSeq,
      nextLabel: PHASE_LABEL[nextPhase(phase, av)],
      goToPhase,
      advance,
      pieces,
      hasReassemble,
      phaseTransition,
      resetReassemble,
      reassembleKey,
      onReassembleComplete,
      savedReassembleProgress,
      phaseLocked: !!phaseLock,
      struggle,
      noteHintLevel,
    }),
    [
      phase,
      phaseSeq,
      av,
      goToPhase,
      advance,
      pieces,
      hasReassemble,
      phaseTransition,
      resetReassemble,
      reassembleKey,
      onReassembleComplete,
      savedReassembleProgress,
      phaseLock,
      struggle,
      noteHintLevel,
    ],
  );

  const draftValue = useMemo(
    () => ({
      draft,
      persistDraft,
      blind,
      setBlind,
      peek,
      setPeek,
      timerRunning,
      setTimerRunning,
      score,
    }),
    [draft, persistDraft, blind, peek, timerRunning, setTimerRunning, score],
  );

  const editorValue = useMemo(
    () => ({
      editorPrefs,
      setEditorPrefs,
      copied,
      copyRef,
      draftViewRef,
      formatBothRef,
      foldBothRef,
    }),
    [editorPrefs, setEditorPrefs, copied, copyRef],
  );

  const page = (
    <CodeStudioContentContext.Provider value={contentValue}>
      <CodeStudioPhaseContext.Provider value={phaseValue}>
        <CodeStudioDraftContext.Provider value={draftValue}>
          <CodeStudioEditorContext.Provider value={editorValue}>
            <CodeStudioClockContext.Provider value={timerStore}>
              {children}
            </CodeStudioClockContext.Provider>
          </CodeStudioEditorContext.Provider>
        </CodeStudioDraftContext.Provider>
      </CodeStudioPhaseContext.Provider>
    </CodeStudioContentContext.Provider>
  );

  // Bounce only when the generated table confirmed this problem has no source.
  // Loading and a failed code fetch do not: the studio withholds its children
  // behind a notice, or with `keepPage` leaves the two columns up and lets each
  // pane show that notice where its solution would be.
  if (sourceStatus === 'unavailable') {
    return <ProblemSourceRedirect itemId={item.id} itemTitle={item.title} />;
  }

  if (!keepPage && sourceState !== 'ready') {
    return <CodeStudioSourceNotice state={sourceState} onRetry={retrySource} />;
  }

  return page;
}

export function CodeStudioBody() {
  const { canSave: canSaveDefaults } = usePersonalizationAccess();
  const { reference, code, theme, active, sourceState, retrySource } = useCodeStudioContent();
  const variantKey = code ? codeVariantIdentity(code, active) : `variant-${active}`;
  const {
    draft,
    blind,
    setBlind,
    peek,
    setPeek,
    persistDraft,
    score,
    timerRunning,
    setTimerRunning,
  } = useCodeStudioDraft();
  const { editorPrefs, setEditorPrefs, draftViewRef, formatBothRef, foldBothRef, copied, copyRef } =
    useCodeStudioEditor();
  const onDraftChange = useRecallDraftHandler();
  const {
    phase,
    phaseTransition,
    pieces,
    reassembleKey,
    onReassembleComplete,
    savedReassembleProgress,
    phaseLocked,
    hasReassemble,
    resetReassemble,
    struggle,
    noteHintLevel,
  } = useCodeStudioPhase();
  const { item } = useCanvasStatic();
  const { themePreset } = useWorkspaceAppearance();
  // Every phase of this body is a drill — structure puzzle and recall — so
  // the gate covers the whole body and therefore every host of it (code panel
  // node, workbench panel).
  const access = useCatalogItemAccess(item.id);

  const recallExtras =
    phase === 'recall'
      ? [
          {
            label: copied ? 'Copied reference' : 'Copy reference',
            icon: copied ? <Check className={nodeIconGlyph} /> : <Copy className={nodeIconGlyph} />,
            onClick: () => void copyRef(),
          },
          ...(!phaseLocked && hasReassemble
            ? [
                {
                  label: 'Restart structure phase',
                  icon: <RotateCcw className={nodeIconGlyph} />,
                  onClick: resetReassemble,
                },
              ]
            : []),
        ]
      : [];

  return (
    <div
      key={phase}
      className={cn(
        'code-studio-body code-studio-phase nowheel relative flex min-h-0 flex-1 flex-col overflow-clip',
        phase === 'recall' ? 'p-0' : 'px-3 pb-2 pt-1.5',
        phaseTransition ? 'code-studio-phase-exit' : 'code-studio-phase-enter',
      )}
    >
      {access.state !== 'open' ? (
        <PracticeAccessContext.Provider value={access}>
          <LockedDrillStage
            drill={PHASE_LABEL[phase]}
            shape={phase === 'reassemble' ? 'assemble' : 'editor'}
            className="code-studio-locked flex"
            testId="code-studio-locked"
          />
        </PracticeAccessContext.Provider>
      ) : sourceState === 'loading' || sourceState === 'failed' ? (
        // Only reachable under `keepPage`: the provider otherwise never mounts
        // this body without a source. An empty editor would read as "no solution".
        <CodeStudioSourceNotice state={sourceState} onRetry={retrySource} />
      ) : (
        <>
          <StruggleHintOffer struggle={struggle} item={item} onHintLevel={noteHintLevel} />
          {phase === 'reassemble' && pieces && (
            <ReassemblePane
              key={reassembleKey}
              pieces={pieces}
              lang={code?.lang ?? DEFAULT_PROGRAMMING_LANGUAGE}
              onComplete={onReassembleComplete}
              onProgress={(placedIds, trayIds, mistakes) =>
                saveReassembleProgress(
                  item.id,
                  variantKey,
                  { placedIds, trayIds, mistakes },
                  canSaveDefaults,
                )
              }
              {...(savedReassembleProgress
                ? {
                    initialPlacedIds: savedReassembleProgress.placedIds,
                    initialTrayIds: savedReassembleProgress.trayIds,
                    initialMistakes: savedReassembleProgress.mistakes,
                  }
                : {})}
            />
          )}
          {phase === 'recall' && (
            <Suspense fallback={<div role="status">Loading code editor…</div>}>
              <RecallEditorShell
                reference={reference}
                draft={draft}
                lang={code?.lang ?? DEFAULT_PROGRAMMING_LANGUAGE}
                dark={theme === 'dark'}
                themeKey={themePreset}
                editorPrefs={editorPrefs}
                setEditorPrefs={setEditorPrefs}
                blind={blind}
                setBlind={setBlind}
                peek={peek}
                setPeek={setPeek}
                persistDraft={persistDraft}
                timerRunning={timerRunning}
                setTimerRunning={setTimerRunning}
                scorePct={score}
                onDraftChange={onDraftChange}
                compact={editorPrefs.recallCompact}
                draftViewRef={draftViewRef}
                formatBothRef={formatBothRef}
                foldBothRef={foldBothRef}
                autoFocusDraft
                {...(recallExtras.length > 0
                  ? {
                      toolbarTrailing: (
                        <PanelHeaderMenu title="More actions" items={recallExtras} />
                      ),
                    }
                  : {})}
              />
            </Suspense>
          )}
        </>
      )}
    </div>
  );
}

const PHASE_HINT: Record<CodeStudioPhase, string> = {
  reassemble: 'Drag the blocks into source order',
  recall: 'Rebuild it from memory',
};

const complexityPillClass = cn(
  'code-studio-footer__pill rounded-md border border-edge bg-panel2 px-2 py-0.5 font-mono text-ink',
  chromeText.sm,
);

/** Phase hint + complexity strip for Structure. Stage advance lives in footer nav. */
export function CodeStudioFooter() {
  const { streak, timeLabel, spaceLabel } = useCodeStudioContent();
  const { phase } = useCodeStudioPhase();

  if (phase === 'recall') return null;

  return (
    <div className="code-studio-footer nodrag flex shrink-0 flex-wrap items-center gap-2 border-t border-edge/60 px-2 py-1.5">
      <span className={cn('code-studio-footer__hint text-ink3', chromeText.sm)}>
        {PHASE_HINT[phase]}
      </span>
      {streak > 0 && (
        <span
          className={cn(
            'code-studio-footer__pill code-studio-footer__pill--good rounded-md bg-goodbg px-2 py-0.5 text-good',
            chromeText.sm,
          )}
        >
          streak {streak}
        </span>
      )}
      <span className="flex-1" />
      {timeLabel && <span className={complexityPillClass}>Time {timeLabel}</span>}
      {spaceLabel && <span className={complexityPillClass}>Space {spaceLabel}</span>}
      {!timeLabel && !spaceLabel && (
        <span className={cn('code-studio-footer__empty text-ink3', chromeText.sm)}>
          Complexity unavailable for this method
        </span>
      )}
    </div>
  );
}
