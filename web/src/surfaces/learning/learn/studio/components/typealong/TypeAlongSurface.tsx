/**
 * ta-code region — the typing surface: the reference solution shown line by
 * line with syntax colour, per-section bands, an accent caret, and a combo /
 * progress meter. This is the one node that owns the keyboard: it dispatches
 * keys into the shared session store and fires the feel cues the store reports
 * (sound, shake, completion). A standalone canvas node keyed by session id.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckIcon,
  KeyboardIcon,
  RadarIcon,
  StepForwardIcon,
  TextCursorInputIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { selectEchoSection, useEchoSelection } from '@/store/patterns/echoSession';
import { echoReachForText } from '@/content/echoes';
import { progress as progressOf, skipSkippable } from '@linearbits/typealong/typeAlongEngine';
import { useTypeAlongSound } from '@/lib/typealong/useTypeAlongSound';
import {
  beginPick,
  getSession,
  linesTracked,
  patchPrefs,
  startSessionAtLine,
  useTypeAlongPrefs,
  useTypeAlongSession,
  type KeyOutcome,
  type TaSession,
} from '@/store/typealong/typeAlongSession';
import type { TypeAlongPrefs } from '@/store/typealong/typeAlongStats';
import {
  ComboMeter,
  SECTION_META,
  typeAlongCodeBody,
  useTypeAlongDerived,
  withInlineCode,
} from './typeAlongView';
import { useTypeAlongKeyDispatch, useTypeAlongTextDispatch } from './useTypeAlongKeyDispatch';
import { TypeAlongInputSink } from './TypeAlongInputSink';
import { useTypeAlongLinePicker } from './useTypeAlongLinePicker';
import { TypeAlongPracticePanel, TypeAlongRunScope } from './TypeAlongPractice';
import { registerSurfaceScroll } from './typeAlongScroll';
import { TypeAlongSummary } from './TypeAlongSummary';
import { TypeAlongSectionProgress } from './TypeAlongSectionProgress';
import { TypeAlongMinimap } from './TypeAlongMinimap';
import { TypeAlongPacer } from './TypeAlongPacer';
import { motionStill, soundEnabled } from './taFeatures';
import { typeAlongAutofocusKey, useTypeAlongEditorChrome } from './useTypeAlongEditorChrome';
import { fingerHintFor, keyLabel, topWeakKeys } from './weakKeys';
import { completionPercent } from '@/lib/utils/completionPercent';
import { countLabel } from '@/lib/utils/plural';
import { TypeAlongMemoryNote } from './TypeAlongMemoryNote';
import { TypeAlongComplexity } from './TypeAlongComplexity';
import { TypeAlongCopyButton } from './TypeAlongCopyButton';
import { useMemoryRoomNotes } from './useMemoryRoomNotes';
import type { MemoryRoomNote } from './memoryRoomNotes';
import { useProCodeInsights } from '@/surfaces/learning/learn/premium/useProCodeInsights';

export function TypeAlongSurface({
  sessionId,
  onNext,
  nextLabel,
  showSummary = true,
  fitContent = false,
  embed = false,
  className,
  memoryNotesOverride,
  lineNumbers,
}: {
  sessionId: string;
  onNext?: (() => void) | undefined;
  nextLabel?: string | undefined;
  /** Render the completion card inline when the run finishes (default true). */
  showSummary?: boolean;
  /** Canvas node: soft-cap height to the solution instead of fill-scroll. */
  fitContent?: boolean;
  /**
   * Compact snippet embed — no combo/pacer/scrims; code stays visible.
   * Used by {@link TypeAlongSnippet} in lessons and read panels.
   */
  embed?: boolean;
  className?: string;
  memoryNotesOverride?: ReadonlyMap<number, MemoryRoomNote>;
  lineNumbers?: boolean | undefined;
}) {
  const session = useTypeAlongSession(sessionId);
  const prefs = useTypeAlongPrefs();
  const codeInsightsAllowed = useProCodeInsights().allowed;
  if (!session) return null;
  return (
    <SurfaceInner
      session={session}
      prefs={prefs}
      codeInsightsAllowed={codeInsightsAllowed}
      sessionId={sessionId}
      onNext={onNext}
      nextLabel={nextLabel}
      showSummary={showSummary}
      fitContent={fitContent}
      embed={embed}
      className={className}
      memoryNotesOverride={memoryNotesOverride}
      lineNumbers={lineNumbers}
    />
  );
}

function SurfaceInner({
  session,
  prefs,
  codeInsightsAllowed,
  sessionId,
  onNext,
  nextLabel,
  showSummary,
  fitContent,
  embed,
  className,
  memoryNotesOverride,
  lineNumbers,
}: {
  session: TaSession;
  prefs: TypeAlongPrefs;
  codeInsightsAllowed: boolean;
  sessionId: string;
  onNext?: (() => void) | undefined;
  nextLabel?: string | undefined;
  showSummary: boolean;
  fitContent: boolean;
  embed: boolean;
  className?: string | undefined;
  memoryNotesOverride?: ReadonlyMap<number, MemoryRoomNote> | undefined;
  lineNumbers?: boolean | undefined;
}) {
  const sound = useTypeAlongSound(soundEnabled(prefs), prefs.soundPack);
  const derived = useTypeAlongDerived(session, prefs);
  const echoSelection = useEchoSelection(sessionId);
  const { lines, sections, activeSectionIndex, activeLineIndex, activeExplain } = derived;
  // Embeds always keep the source visible — ignore global Blind for display.
  const hidePending = embed ? false : derived.hidePending;
  const state = session.state;
  const summary = session.summary;
  const started = session.runAcc.startedAt != null;
  const lang = session.inputs.lang;
  const defaultMemoryNotes = useMemoryRoomNotes(
    session.inputs.curriculumItemId ?? session.inputs.itemId,
    state.source,
    prefs.sectionNotes && memoryNotesOverride === undefined,
  );
  const memoryNotes = memoryNotesOverride === undefined ? defaultMemoryNotes : memoryNotesOverride;
  const showMemoryNotes = prefs.sectionNotes && !!memoryNotes?.size;
  // Section notes wait for the first note-table load so a covered item does
  // not flash its section bands before the memory cues replace them.
  const showSectionNotes =
    prefs.sectionNotes &&
    memoryNotes !== null &&
    !showMemoryNotes &&
    memoryNotesOverride === undefined;

  const surfaceRef = useRef<HTMLDivElement>(null);
  const linesRef = useRef<HTMLDivElement>(null);
  const [focused, setFocused] = useState(false);
  const [sectionFlash, setSectionFlash] = useState(0);
  const [announce, setAnnounce] = useState('');
  // Visual-cue pulse (cueMode === 'visual'): a brief non-motion glow on the code.
  const [pulse, setPulse] = useState<{ kind: 'miss' | 'combo'; id: number } | null>(null);
  const pulseIdRef = useRef(0);
  // Next-key hint state: whisper (after a pause) + safety-net reveal (3 misses).
  const [whisper, setWhisper] = useState(false);
  const [netReveal, setNetReveal] = useState(false);
  const missRef = useRef<{ cursor: number; count: number }>({ cursor: -1, count: 0 });

  const still = motionStill(prefs);
  const range = session.range;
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
    // A passive embed wakes once the learner asks for a place to start.
    autoActivate: !embed || started || session.runAcc.resets > 0 || range !== null || picking,
    onAutofocus: () => {
      setNetReveal(false);
      setWhisper(false);
      missRef.current = { cursor: -1, count: 0 };
    },
  });

  // Announce a transient cue into the aria-live region. Alternates a trailing
  // zero-width space (silent to screen readers) so two identical cues in a row
  // still mutate the DOM node and are re-announced (a plain equal setState bails
  // out and stays silent).
  const announceCue = useCallback((msg: string) => {
    const zwsp = String.fromCharCode(0x200b);
    setAnnounce((prev) => (prev.endsWith(zwsp) ? msg : msg + zwsp));
  }, []);

  // Clear a pending section-complete flash once the run finishes — the pop can
  // unmount mid-animation, so its onAnimationEnd reset may never fire.
  useEffect(() => {
    if (state.done) setSectionFlash(0);
  }, [state.done]);

  // Let sibling nodes (the section Map) scroll a section into view here.
  useEffect(
    () =>
      registerSurfaceScroll(sessionId, (si) => {
        surfaceRef.current?.querySelector(`[data-sec="${si}"]`)?.scrollIntoView({
          block: 'center',
          behavior: still ? 'auto' : 'smooth',
        });
        surfaceRef.current?.focus();
      }),
    [sessionId, still],
  );

  // Next-key whisper: after a short pause with no keystroke, glow the next key.
  // Any activity (caret move or mistake) resets the idle timer.
  useEffect(() => {
    setWhisper(false);
    if (prefs.nextKeyHint === 'off' || !started || state.done) return;
    const id = window.setTimeout(() => setWhisper(true), 1400);
    return () => window.clearTimeout(id);
  }, [state.cursor, state.errorTick, prefs.nextKeyHint, started, state.done]);

  // Non-sound feedback channels (cueMode): a visual glow, or a spoken cue via
  // the aria-live region — so muted or keyboard-only learners still get feel.
  const onMistake = useCallback(() => {
    // Safety net: count consecutive misses at the same caret position.
    const cur = getSession(sessionId)?.state.cursor ?? -1;
    missRef.current =
      missRef.current.cursor === cur
        ? { cursor: cur, count: missRef.current.count + 1 }
        : { cursor: cur, count: 1 };
    if (prefs.safetyNet && missRef.current.count >= 3) setNetReveal(true);
    if (prefs.cueMode === 'visual') setPulse({ kind: 'miss', id: ++pulseIdRef.current });
    else if (prefs.cueMode === 'announce') announceCue('Mistake');
  }, [sessionId, prefs.safetyNet, prefs.cueMode, announceCue]);
  const onAdvance = useCallback(
    (outcome: KeyOutcome) => {
      // A stepped unit can complete without the caret crossing a line; the shared
      // dispatch only plays the line cue for a line change.
      if (outcome.unitAdvanced && !outcome.lineChanged) sound.lineDone();
      if (outcome.unitAdvanced) setSectionFlash((f) => f + 1);
      // The caret advanced — clear the safety-net tally + reveal.
      missRef.current = { cursor: -1, count: 0 };
      setNetReveal(false);
      if (!outcome.unitAdvanced) return;
      if (prefs.cueMode === 'visual') setPulse({ kind: 'combo', id: ++pulseIdRef.current });
      else if (prefs.cueMode === 'announce') announceCue('Section complete');
    },
    [sound, prefs.cueMode, announceCue],
  );
  // Sound cues are no-ops unless cueMode === 'sound' with a pack (soundEnabled).
  const keyOptions = {
    sessionId,
    prefs,
    sound,
    onNext,
    announce: setAnnounce,
    onMistake,
    onAdvance,
  };
  const handleKeyDown = useTypeAlongKeyDispatch(keyOptions);
  const handleText = useTypeAlongTextDispatch(keyOptions);
  const picker = useTypeAlongLinePicker(sessionId, surfaceRef, focus);

  // The learner's weak keys — refreshed after each completed run (or reset). A
  // stable Set reference keeps TypeLine's memo intact across keystrokes.
  const weakSet = useMemo(() => {
    // Referencing side-channel triggers so the linter allows them in deps.
    void summary;
    void session.statsVersion;
    return prefs.weakKeys && session.inputs.savePersonalization !== false
      ? new Set(topWeakKeys(6))
      : null;
  }, [prefs.weakKeys, summary, session.statsVersion, session.inputs.savePersonalization]);

  // At-rest "N problems share this" reach per section (eager sidecar, no big index).
  const sectionReach = useMemo(
    () =>
      codeInsightsAllowed
        ? sections.map((sec) =>
            echoReachForText(
              lines
                .slice(sec.startLine, sec.endLine + 1)
                .map((l) => l.text)
                .join('\n'),
            ),
          )
        : [],
    [codeInsightsAllowed, sections, lines],
  );
  /** Pin this block in the echoes overlay (and open it if collapsed). */
  const showSectionEchoes = useCallback(
    (si: number) => {
      if (!codeInsightsAllowed) return;
      selectEchoSection(sessionId, si);
      if (!embed && !prefs.zen && !prefs.guideOpen) patchPrefs({ guideOpen: true });
    },
    [codeInsightsAllowed, sessionId, embed, prefs.zen, prefs.guideOpen],
  );
  const { showSectionBands, codeBody } = typeAlongCodeBody(
    {
      lines,
      sections,
      state,
      activeLineIndex,
      activeSectionIndex,
      showLineNo: lineNumbers ?? prefs.lineNumbers,
      hidePending,
      weak: weakSet,
      // Stepped sections are rebuilt text: their lines are not the reference's.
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
      // Embeds have no echoes overlay to show a picked block in, so a click
      // only focuses the code and never paints a pinned band.
      const canPick = codeInsightsAllowed && !embed;
      const secPicked = canPick && echoSelection.section === si;
      const Icon = SECTION_META[sec.kind].icon;
      const reach = sectionReach[si] ?? 0;
      return (
        <div
          key={si}
          data-sec={si}
          data-kind={sec.kind}
          className={cn(
            'tal-sec',
            secActive && 'tal-sec--active',
            secDone && 'tal-sec--done',
            secPicked && 'tal-sec--picked',
          )}
          onClick={canPick ? () => showSectionEchoes(si) : undefined}
        >
          {codeInsightsAllowed && reach > 1 && (
            <button
              tabIndex={0}
              type="button"
              className="tal-sec__echo nodrag"
              aria-label={`This block appears in ${reach} problems. Show the echoes.`}
              aria-pressed={secPicked}
              onClick={(e) => {
                e.stopPropagation();
                showSectionEchoes(si);
                focus();
              }}
            >
              <RadarIcon className="h-3 w-3" />
              <span className="tal-sec__echo-n">{reach}</span>
            </button>
          )}
          {codeInsightsAllowed && showSectionNotes && embed && (
            <div className="tal-sec__note">
              <span className="tal-sec__badge" aria-hidden>
                <Icon className="h-3 w-3" />
              </span>
              <span className="tal-sec__title">{sec.title}</span>
              {secActive && !hidePending && (
                <span className="tal-sec__summary">{withInlineCode(sec.summary)}</span>
              )}
            </div>
          )}
          {canPick && showSectionNotes && (
            <button
              tabIndex={0}
              type="button"
              className="tal-sec__note nodrag"
              aria-pressed={secPicked}
              aria-label={`Show echoes for ${sec.title}`}
              onClick={(e) => {
                e.stopPropagation();
                showSectionEchoes(si);
                focus();
              }}
            >
              <span className="tal-sec__badge" aria-hidden>
                <Icon className="h-3 w-3" />
              </span>
              <span className="tal-sec__title">{sec.title}</span>
              {secActive && !hidePending && (
                <span className="tal-sec__summary">{withInlineCode(sec.summary)}</span>
              )}
            </button>
          )}
          {secLines}
        </div>
      );
    },
  );
  const showMinimap =
    codeInsightsAllowed && prefs.minimap && showSectionBands && !fitContent && !embed;

  const pct = completionPercent(progressOf(state), 1);
  const activeSection = sections[activeSectionIndex];
  const resumeLine = session.practice?.resumeLine ?? null;

  const hintKind = netReveal ? 'net' : whisper ? 'whisper' : null;
  const expectedCh =
    state.source[skipSkippable(state.source, state.cursor, state.commentMask)] ?? '';
  const showHintBar =
    !state.done && !!expectedCh && (netReveal || (whisper && prefs.nextKeyHint === 'glow+note'));
  return (
    <div
      className={cn(
        embed
          ? cn(
              'tal-root tal-root--embed flex flex-col',
              fitContent ? 'tal-root--fit' : 'min-h-0 flex-1 overflow-hidden',
            )
          : fitContent
            ? 'tal-root tal-root--fit flex flex-col'
            : 'tal-root flex min-h-0 flex-1 flex-col overflow-hidden',
        prefs.zen && 'tal-root--zen',
        showMinimap && 'tal-root--minimap',
        className,
      )}
      data-caret={prefs.caretStyle}
      {...(prefs.focusSpotlight && !embed ? { 'data-spotlight': prefs.focusSpotlight } : {})}
      {...(prefs.readingMode !== 'default' ? { 'data-reading': prefs.readingMode } : {})}
      {...(prefs.contrastBoost ? { 'data-contrast': '1' } : {})}
      {...(prefs.sectionFx && !embed ? { 'data-sectionfx': '1' } : {})}
      {...(still ? { 'data-still': '1' } : {})}
      {...(hintKind ? { 'data-hint': hintKind } : {})}
      {...(picking ? { 'data-picking': '1' } : {})}
    >
      <span className="sr-only" role="status" aria-live="polite">
        {announce}
      </span>

      {!embed && <ComboMeter combo={state.combo} calm={prefs.calmHud === 'calm'} />}

      {embed ? (
        <>
          <div
            className="tal-meter tal-meter--embed h-0.5 w-full bg-panel2"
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
          {codeInsightsAllowed && prefs.explain && activeExplain && !state.done && (
            <p className="tal-embed-explain">{activeExplain.summary}</p>
          )}
        </>
      ) : showSectionBands ? (
        <TypeAlongSectionProgress sessionId={sessionId} />
      ) : (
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
      )}

      {!embed && <TypeAlongPacer sessionId={sessionId} />}

      {session.practiceOpen && (
        <TypeAlongPracticePanel
          sessionId={sessionId}
          section={tracked && activeSection ? activeSection : null}
          onStarted={focus}
        />
      )}
      <TypeAlongRunScope sessionId={sessionId} onStarted={focus} />

      <div
        ref={surfaceRef}
        tabIndex={0}
        role="textbox"
        aria-multiline="true"
        aria-label={`Type the code — ${pct}% done, ${countLabel(state.mistakes, 'mistake')}`}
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
          'tal-surface nowheel nodrag relative cursor-text overflow-auto font-mono outline-none',
          embed ? 'px-2.5 pb-2 pt-1.5' : 'px-2.5 pb-2 pt-1',
          fitContent ? 'max-h-[calc(85vh-10rem)]' : 'min-h-0 flex-1',
        )}
      >
        <TypeAlongInputSink surfaceRef={surfaceRef} onText={handleText} />
        {!embed ? (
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
        ) : (
          <TypeAlongCopyButton
            code={session.inputs.reference || state.source}
            hidden={hidePending && !state.done}
          />
        )}
        <div ref={linesRef} className={cn('tal-lines', showSectionBands && 'tal-lines--sectioned')}>
          {codeBody}
        </div>

        {pulse && (
          <div
            key={pulse.id}
            className={cn('tal-pulse', `tal-pulse--${pulse.kind}`)}
            onAnimationEnd={() => setPulse(null)}
            aria-hidden
          />
        )}

        {showHintBar && (
          <div
            className={cn('tal-hintbar', netReveal && 'tal-hintbar--net')}
            role="status"
            aria-live="polite"
          >
            <kbd className="tal-hintbar__key">{keyLabel(expectedCh)}</kbd>
            <span className="tal-hintbar__note">
              {netReveal ? fingerHintFor(expectedCh) : 'here’s the next key — no rush'}
            </span>
          </div>
        )}

        {sectionFlash > 0 && !state.done && !embed && (
          <div
            key={sectionFlash}
            className="tal-section-pop pointer-events-none absolute inset-x-0 top-6 grid place-items-center"
            onAnimationEnd={() => setSectionFlash(0)}
          >
            <span className="inline-flex items-center gap-1.5 rounded-full border border-good/40 bg-good-bg/90 px-3 py-1 text-sm font-semibold text-good shadow-lg">
              <CheckIcon className="h-3.5 w-3.5" /> Section complete
            </span>
          </div>
        )}

        {!embed && !focused && !state.done && !started && !picking && (
          <div className="tal-scrim absolute inset-0 grid place-items-center bg-panel/50 backdrop-blur-[1.5px]">
            <div className="tal-start" role="note">
              <span className="tal-start__key" aria-hidden>
                <KeyboardIcon className="h-4 w-4" />
              </span>
              <span className="tal-start__title">Start typing</span>
              <span className="tal-start__meta">
                {lang && <span className="tal-start__lang">{lang}</span>}
                <span>{lines.length} lines</span>
                {sections.length > 1 && <span>· {sections.length} sections</span>}
              </span>
              <span className="tal-start__hint">
                whitespace optional · <kbd>(</kbd> jumps a name
              </span>
              {tracked && (
                <span className="tal-start__actions">
                  {resumeLine != null && resumeLine > 0 && !range && (
                    <button
                      tabIndex={0}
                      type="button"
                      className="tal-start__btn tal-start__btn--primary"
                      // Keep focus off the button: focusing the surface's subtree
                      // drops this card before the click lands.
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => {
                        e.stopPropagation();
                        startSessionAtLine(sessionId, resumeLine);
                        focus();
                      }}
                    >
                      <StepForwardIcon className="h-3 w-3" aria-hidden /> Resume at line{' '}
                      {resumeLine + 1}
                    </button>
                  )}
                  <button
                    tabIndex={0}
                    type="button"
                    className="tal-start__btn"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.stopPropagation();
                      beginPick(sessionId);
                      focus();
                    }}
                  >
                    <TextCursorInputIcon className="h-3 w-3" aria-hidden /> Start at a line…
                  </button>
                </span>
              )}
            </div>
          </div>
        )}

        {!embed && !focused && !state.done && started && !picking && (
          <div className="tal-scrim absolute inset-0 grid place-items-center bg-panel/30 backdrop-blur-[1px]">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-edge/80 bg-panel/95 px-2.5 py-1 text-[length:var(--fs-2xs)] font-semibold text-ink shadow-sm">
              <KeyboardIcon className="h-3 w-3" /> Click to resume
            </div>
          </div>
        )}
      </div>

      {/* Docked below the scroll surface so the card stays visible at the bottom. */}
      {showSummary && summary && (
        <div className="tal-done-dock shrink-0 px-2.5 pb-2 pt-1.5">
          <TypeAlongSummary sessionId={sessionId} onNext={onNext} nextLabel={nextLabel} />
        </div>
      )}

      {showMinimap && <TypeAlongMinimap sessionId={sessionId} />}
    </div>
  );
}
