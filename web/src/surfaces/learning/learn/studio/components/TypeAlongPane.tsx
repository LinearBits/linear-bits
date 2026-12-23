import { useId, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils/cn';
import { EyeOffIcon, KeyboardIcon } from 'lucide-react';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import { chromeText } from '@/shell/chromeUi';
import { useCanvasStatic } from '@/surfaces/collaboration/canvas';
import { TypeAlongExplainBody } from './typealong/TypeAlongExplainBody';
import { useCodeStudioContent } from '../hooks/useCodeStudio';
import { countMeaningful } from '@linearbits/typealong/typeAlongEngine';
import { runProgressTotals } from '@linearbits/typealong/typeAlongUnitProgress';
import { loadBest, type TypeAlongBest } from '@/store/typealong/typeAlongStats';
import {
  linesTracked,
  typeAlongStatsKey,
  useTypeAlongPrefs,
  useTypeAlongSession,
  type TaSessionInputs,
} from '@/store/typealong/typeAlongSession';
import { useTypeAlongSound } from '@/lib/typealong/useTypeAlongSound';
import { motionStill, soundEnabled } from './typealong/taFeatures';
import {
  typeAlongAutofocusKey,
  useTypeAlongEditorChrome,
} from './typealong/useTypeAlongEditorChrome';
import {
  useTypeAlongDerived,
  ComboMeter,
  SECTION_META,
  typeAlongCodeBody,
  withInlineCode,
} from './typealong/typeAlongView';
import { TypeAlongCompactBar, TypeAlongPaneRail } from './TypeAlongPaneRail';
import { TypeAlongSummary } from './typealong/TypeAlongSummary';
import { useTypeAlongPaneSession } from './typealong/useTypeAlongPaneSession';
import { useTypeAlongLinePicker } from './typealong/useTypeAlongLinePicker';
import { TypeAlongPracticePanel, TypeAlongRunScope } from './typealong/TypeAlongPractice';
import { OwnedTypeAlongSession } from './typealong/useOwnedTypeAlongSession';
import { TypeAlongLanguageDock } from './typealong/TypeAlongLanguageDock';
import { TypeAlongComplexity } from './typealong/TypeAlongComplexity';
import { TypeAlongCopyButton } from './typealong/TypeAlongCopyButton';
import { TypeAlongInputSink } from './typealong/TypeAlongInputSink';
import { TypeAlongMemoryNote } from './typealong/TypeAlongMemoryNote';
import { useMemoryRoomNotes } from './typealong/useMemoryRoomNotes';
import { LiveWpm, TypeAlongLocked, TypeAlongNoSource } from './typealong/TypeAlongGateViews';
import { useCatalogItemAccess } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { countLabel } from '@/lib/utils/plural';
import { codeVariantIdentity } from '@/domain/learn/codeVariants';
import { completionPercent } from '@/lib/utils/completionPercent';
import { useProCodeInsights } from '@/surfaces/learning/learn/premium/useProCodeInsights';
import { SolutionViewConsent } from '@/surfaces/learning/learn/premium/SolutionViewConsent';

interface TypeAlongPaneProps {
  className?: string;
  onNext?: (() => void) | undefined;
  nextLabel?: string | undefined;
  /** Canvas node: size to the solution (soft-capped); embed keeps fill-scroll. */
  fitContent?: boolean;
  /**
   * Practice → Type only: click inside maximizes the workspace mosaic panel;
   * click outside (or leaving Type) restores the bento grid.
   */
  enableStudioMaximize?: boolean;
  /** Practice panel is mosaic-maximized — show controls as a second column. */
  studioMaximized?: boolean;
  /**
   * Shared type-along session id. Defaults to a stable per-instance id so the
   * pane owns its own run; sibling canvas nodes pass an explicit id to read and
   * drive the same session.
   */
  sessionId?: string;
  /**
   * When true, live progress / wpm / accuracy / misses live in the panel node
   * header instead of the compact bar / rail head (Practice + typing nodes).
   */
  hideChromeStats?: boolean;
}

/**
 * Practice gate for the typing drill. It has to sit out here, above
 * {@link TypeAlongPaneLive}: that component owns the shared session and
 * `useTypeAlongPaneSession` installs the keyboard capture on mount, so a
 * viewer who may not practise must never render it at all.
 *
 * Item-keyed rather than context-keyed, because the pane is also mounted from
 * hosts that sit outside a CatalogItemGate (saved boards, canvas deep links).
 */
export function TypeAlongPane(props: TypeAlongPaneProps) {
  const { item } = useCanvasStatic();
  const access = useCatalogItemAccess(item.id);
  const { reference, solutionView } = useCodeStudioContent();
  if (access.state !== 'open') {
    return <TypeAlongLocked access={access} className={props.className} />;
  }
  if (!reference.trim() && solutionView?.needsConsent) {
    return (
      <div className={cn('grid min-h-0 flex-1 place-items-center p-6', props.className)}>
        <SolutionViewConsent gate={solutionView} title="Reference solution" />
      </div>
    );
  }
  return <TypeAlongPaneLive {...props} />;
}

function TypeAlongPaneLive(props: TypeAlongPaneProps) {
  const content = useCodeStudioContent();
  const canvas = useCanvasStatic();
  const { reference, code, active, timeLabel, spaceLabel } = content;
  const { item } = canvas;
  const { canSave: canSavePersonalization } = usePersonalizationAccess();
  const generatedId = useId();
  const sessionId = props.sessionId ?? generatedId;

  const variantKey = code ? codeVariantIdentity(code, active) : undefined;
  const inputs = useMemo<TaSessionInputs>(
    () => ({
      reference,
      lang: code?.lang,
      itemId: item.id,
      langIdx: active,
      variantKey,
      tags: item.tags,
      timeLabel,
      spaceLabel,
      difficulty: item.difficulty,
      savePersonalization: canSavePersonalization,
    }),
    [
      reference,
      code?.lang,
      item.id,
      active,
      variantKey,
      item.tags,
      timeLabel,
      spaceLabel,
      item.difficulty,
      canSavePersonalization,
    ],
  );

  return (
    <OwnedTypeAlongSession sessionId={sessionId} inputs={inputs}>
      <TypeAlongPaneLiveReady
        {...props}
        ownedSessionId={sessionId}
        content={content}
        canvas={canvas}
      />
    </OwnedTypeAlongSession>
  );
}

function TypeAlongPaneLiveReady({
  className,
  onNext,
  nextLabel,
  fitContent = false,
  enableStudioMaximize = false,
  studioMaximized = false,
  ownedSessionId: sessionId,
  hideChromeStats = false,
  content,
  canvas,
}: TypeAlongPaneProps & {
  ownedSessionId: string;
  content: ReturnType<typeof useCodeStudioContent>;
  canvas: ReturnType<typeof useCanvasStatic>;
}) {
  const { reference, code } = content;
  const { item } = canvas;
  const itemId = item.id;
  const session = useTypeAlongSession(sessionId)!;
  const prefs = useTypeAlongPrefs();
  const codeInsights = useProCodeInsights();
  const sound = useTypeAlongSound(soundEnabled(prefs), prefs.soundPack);

  const state = session.state;
  const summary = session.summary;
  const runAcc = session.runAcc;
  const endedAt = session.endedAt;
  const peek = session.peek;

  const [focused, setFocused] = useState(false);

  const surfaceRef = useRef<HTMLDivElement>(null);
  const linesRef = useRef<HTMLDivElement>(null);
  const still = motionStill(prefs);
  const picking = session.pick !== null;
  const tracked = linesTracked(session);
  const { focus } = useTypeAlongEditorChrome({
    surfaceRef,
    linesRef,
    cursor: state.cursor,
    errorTick: state.errorTick,
    done: state.done,
    still,
    autofocusKey: typeAlongAutofocusKey(session),
  });
  const picker = useTypeAlongLinePicker(sessionId, surfaceRef, focus);

  const guidancePrefs = useMemo(
    () => (codeInsights.allowed ? prefs : { ...prefs, explain: false, sectionNotes: false }),
    [codeInsights.allowed, prefs],
  );
  const {
    announce,
    railWidth,
    onRailResizeDown,
    onRailResizeMove,
    onRailResizeUp,
    onStudioMaximizePointerDown,
    persistPrefs,
    setPeek,
    restart,
    handleKeyDown,
    handleText,
    now,
  } = useTypeAlongPaneSession({
    sessionId,
    enableStudioMaximize,
    onNext,
    prefs,
    sound,
    surfaceRef,
  });

  const statsVersion = session.statsVersion;
  // The session records the best under typeAlongStatsKey (the variant identity),
  // so read it back under the same key rather than the list index.
  const statsKey = typeAlongStatsKey(session.inputs);
  // `summary` re-reads the best once a finished run has recorded a new one.
  const best = useMemo<TypeAlongBest | null>(() => {
    void statsVersion;
    void summary;
    return session.inputs.savePersonalization === false ? null : loadBest(itemId, statsKey);
  }, [itemId, statsKey, statsVersion, summary, session.inputs.savePersonalization]);

  // The shared view model: line layout, the logical sections painted on the
  // code and listed in the "Map" tab, the caret's line/section, and the live
  // explanation (suppressed in blind mode unless peeking).
  const {
    lines,
    sections,
    activeLineIndex,
    activeSectionIndex,
    activeSection,
    activeExplain,
    hidePending,
    showExplain,
  } = useTypeAlongDerived(session, guidancePrefs);
  const memoryNotes = useMemoryRoomNotes(
    session.inputs.curriculumItemId ?? itemId,
    state.source,
    prefs.sectionNotes || showExplain,
  );
  const activeLineNote = showExplain ? memoryNotes?.get(activeLineIndex) : undefined;
  const showMemoryNotes = prefs.sectionNotes && !!memoryNotes?.size;
  const showSectionNotes = prefs.sectionNotes && memoryNotes !== null && !showMemoryNotes;

  if (!reference.trim()) return <TypeAlongNoSource className={className} />;

  // Whole-run figures: a stepped flow folds each finished section into runAcc
  // and restarts `state`, so the current unit alone would reset at every section.
  // After scoring, runAcc already holds every unit, so it is not added twice.
  const { done: progressDone, total: totalMeaningful } = runProgressTotals(session);
  const pct = totalMeaningful === 0 ? 100 : completionPercent(progressDone, totalMeaningful);
  const strokes = summary ? runAcc.strokes : runAcc.strokes + state.strokes;
  const misses = summary ? runAcc.mistakes : runAcc.mistakes + state.mistakes;
  const acc = strokes + misses === 0 ? 100 : completionPercent(strokes, strokes + misses);
  const typedSoFar = summary
    ? runAcc.typedChars
    : runAcc.typedChars +
      Math.max(
        0,
        countMeaningful(state.source, state.cursor, state.commentMask, state.start) - state.jumped,
      );
  const liveClock = {
    typedSoFar,
    startedAt: runAcc.startedAt,
    endedAt,
    frozen: summary != null,
    now,
  };
  const liveWpmNode = <LiveWpm {...liveClock} variant="value" />;
  const vsBestNode = best ? <LiveWpm {...liveClock} variant="delta" best={best.wpm} /> : null;
  const fullMode = studioMaximized && !fitContent;

  const tipItems = (
    <>
      <span>whitespace, comments & special chars are optional</span>
      <span className="inline-flex items-center gap-1">
        <kbd className="rounded border border-edge bg-panel2 px-1">(</kbd> jumps a function name
      </span>
      {prefs.blind && (
        <span className="inline-flex items-center gap-1">
          <EyeOffIcon className="h-3 w-3" /> blind mode — recall from memory
        </span>
      )}
    </>
  );

  // Group the code into section bands with a live annotation header, or fall
  // back to a flat list when there's only one section.
  const { showSectionBands, codeBody } = typeAlongCodeBody(
    {
      lines,
      sections,
      state,
      activeLineIndex,
      activeSectionIndex,
      showLineNo: prefs.lineNumbers,
      hidePending,
      lineTypeable: tracked ? session.lineTypeable : null,
      lineReps: tracked ? session.practice?.lineReps : null,
      pick: session.pick,
      renderLineNote: showMemoryNotes
        ? (lineIndex) => {
            const note = memoryNotes?.get(lineIndex);
            return note && (!hidePending || state.done || lineIndex < activeLineIndex) ? (
              <TypeAlongMemoryNote note={note} />
            ) : null;
          }
        : undefined,
    },
    ({ section: sec, index: si, active: secActive, done: secDone, lines: secLines }) => {
      const Icon = SECTION_META[sec.kind].icon;
      return (
        <div
          key={si}
          data-sec={si}
          data-kind={sec.kind}
          className={cn('tal-sec', secActive && 'tal-sec--active', secDone && 'tal-sec--done')}
        >
          {codeInsights.allowed && showSectionNotes && (
            <div className="tal-sec__note" aria-hidden>
              <span className="tal-sec__badge">
                <Icon className="h-3 w-3" />
              </span>
              <span className="tal-sec__title">{sec.title}</span>
              {secActive && !hidePending && (
                <span className="tal-sec__summary">{withInlineCode(sec.summary)}</span>
              )}
            </div>
          )}
          {secLines}
        </div>
      );
    },
  );

  /** Scroll a section into view in the code surface (from a Map card click). */
  const jumpToSection = (si: number) => {
    surfaceRef.current
      ?.querySelector(`[data-sec="${si}"]`)
      ?.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' });
    surfaceRef.current?.focus();
  };

  return (
    <div
      className={cn(
        fitContent
          ? 'tal-root tal-root--fit flex flex-col'
          : 'tal-root flex min-h-0 flex-1 flex-col overflow-hidden',
        fullMode && 'tal-root--full',
        prefs.zen && 'tal-root--zen',
        className,
      )}
      data-caret={prefs.caretStyle}
      {...(prefs.focusSpotlight ? { 'data-spotlight': prefs.focusSpotlight } : {})}
      {...(prefs.readingMode !== 'default' ? { 'data-reading': prefs.readingMode } : {})}
      {...(prefs.contrastBoost ? { 'data-contrast': '1' } : {})}
      {...(prefs.sectionFx ? { 'data-sectionfx': '1' } : {})}
      {...(still ? { 'data-still': '1' } : {})}
      {...(picking ? { 'data-picking': '1' } : {})}
      onPointerDownCapture={onStudioMaximizePointerDown}
    >
      {/* Compact bar: stats + toggles. Skipped entirely when the panel header
          already hosts the densified HUD (hideChromeStats). */}
      {!fullMode && !hideChromeStats && (
        <TypeAlongCompactBar
          sessionId={sessionId}
          lang={code?.lang}
          pct={pct}
          liveWpmNode={liveWpmNode}
          vsBestNode={vsBestNode}
          combo={state.combo}
          acc={acc}
          misses={misses}
          best={best}
          showVsBest={runAcc.startedAt != null && !summary}
          prefs={prefs}
          codeInsightsAllowed={codeInsights.allowed}
          codeInsightsPlanName={codeInsights.planName}
          onRequestCodeInsights={codeInsights.requestAccess}
          peek={peek}
          onPrefs={persistPrefs}
          onPeek={setPeek}
          onRestart={restart}
        />
      )}

      {/* Screen-reader progress announcements. */}
      <span className="sr-only" role="status" aria-live="polite">
        {announce}
      </span>

      <div className={cn(fullMode ? 'tal-full-layout' : 'contents')}>
        <div className={cn(fullMode ? 'tal-main' : 'contents')}>
          {/* Combo streak meter */}
          <ComboMeter combo={state.combo} />

          {/* Progress meter */}
          <div
            className="tal-meter h-0.5 w-full bg-panel2"
            role="progressbar"
            aria-label="Progress"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full bg-accent transition-[width] duration-150"
              style={{ width: `${pct}%` }}
            />
          </div>

          {session.practiceOpen && (
            <TypeAlongPracticePanel
              sessionId={sessionId}
              section={tracked ? activeSection : null}
              onStarted={focus}
            />
          )}
          <TypeAlongRunScope sessionId={sessionId} onStarted={focus} />

          {/* Typing surface */}
          <div
            className={cn(
              'tal-code-stage relative',
              fitContent ? '' : 'flex min-h-0 min-w-0 flex-1 flex-col',
            )}
          >
            <div
              ref={surfaceRef}
              tabIndex={0}
              role="textbox"
              aria-multiline="true"
              aria-label={`Type the code — ${pct}% done, ${countLabel(misses, 'mistake')}`}
              onKeyDown={(e) => {
                if (!picker.onKeyDown(e)) handleKeyDown(e);
              }}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onClick={focus}
              onClickCapture={picker.onClickCapture}
              onPointerDown={picker.onPointerDown}
              onPointerMove={picker.onPointerMove}
              onPointerUp={picker.onPointerUp}
              className={cn(
                'tal-surface nowheel nodrag relative cursor-text overflow-auto px-4 pb-3 pt-2 font-mono outline-none',
                fitContent ? 'max-h-[calc(85vh-10rem)]' : 'min-h-0 flex-1',
              )}
            >
              <TypeAlongInputSink surfaceRef={surfaceRef} onText={handleText} />
              <div className="tal-surface__top-meta">
                <TypeAlongComplexity
                  time={session.inputs.timeLabel}
                  space={session.inputs.spaceLabel}
                />
                <TypeAlongCopyButton
                  code={session.inputs.reference || state.source}
                  hidden={hidePending && !state.done}
                />
              </div>
              <div
                ref={linesRef}
                className={cn('tal-lines', showSectionBands && 'tal-lines--sectioned')}
              >
                {codeBody}
              </div>

              {/* Click-to-focus scrim */}
              {!focused && !state.done && !picking && (
                <div className="tal-scrim absolute inset-0 grid place-items-center bg-panel/40 backdrop-blur-[1px]">
                  <div className="flex items-center gap-2 rounded-full border border-edge bg-panel px-3 py-1.5 text-xs text-ink shadow-sm">
                    <KeyboardIcon className="h-3.5 w-3.5" /> Click here, then start typing
                  </div>
                </div>
              )}
            </div>
            <TypeAlongLanguageDock />
          </div>

          {/* Docked below the scroll surface so the card stays visible at the bottom. */}
          {summary && (
            <div className="tal-done-dock shrink-0 px-4 pb-3 pt-2">
              <TypeAlongSummary sessionId={sessionId} onNext={onNext} nextLabel={nextLabel} />
            </div>
          )}

          {/* Compact: explain strip under the code (reserved height). */}
          {!fullMode && showExplain && (
            <div className="tal-xp border-t border-edge px-3 py-2">
              <TypeAlongExplainBody
                activeExplain={activeExplain}
                activeLineIndex={activeLineIndex}
                lineNote={activeLineNote}
              />
            </div>
          )}

          {/* Compact: legend (hidden in zen). */}
          {!fullMode && !prefs.zen && (
            <div
              className={cn(
                chromeText.tight,
                'tal-legend flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-edge px-3 py-1.5 text-ink3',
              )}
            >
              {tipItems}
            </div>
          )}
        </div>

        {/* Full mode: a resizable second column — live stats, a tabbed guide
            (Map / Explain / Concepts), and the mode + tip controls. */}
        {fullMode && (
          <TypeAlongPaneRail
            sessionId={sessionId}
            itemId={itemId}
            railWidth={railWidth}
            hideChromeStats={hideChromeStats}
            pct={pct}
            liveWpmNode={liveWpmNode}
            vsBestNode={vsBestNode}
            acc={acc}
            misses={misses}
            combo={state.combo}
            best={best}
            showVsBest={runAcc.startedAt != null && !summary}
            prefs={prefs}
            codeInsightsAllowed={codeInsights.allowed}
            codeInsightsPlanName={codeInsights.planName}
            onRequestCodeInsights={codeInsights.requestAccess}
            peek={peek}
            activeSection={activeSection}
            activeSectionIndex={activeSectionIndex}
            sectionCount={sections.length}
            hidePending={hidePending}
            activeExplain={activeExplain}
            activeLineIndex={activeLineIndex}
            lineNote={activeLineNote}
            tipItems={tipItems}
            onRailResizeDown={onRailResizeDown}
            onRailResizeMove={onRailResizeMove}
            onRailResizeUp={onRailResizeUp}
            onPrefs={persistPrefs}
            onPeek={setPeek}
            onRestart={restart}
            onJumpToSection={jumpToSection}
          />
        )}
      </div>
    </div>
  );
}
