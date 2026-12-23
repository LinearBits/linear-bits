/**
 * Planning Poker — the full estimation workspace.
 *
 * Opens straight into a solo session (no lobby): the header's `SessionControl`
 * popover starts / joins / shares a live room. The stage is the `PokerAtom`
 * canvas — the story as a nucleus, participants as orbiting electrons that
 * regroup into one shell per estimate on reveal — and it renders the atom and
 * nothing else. Every other detail lives on the sides: the backlog rail on the
 * left, and a details rail (your hand, facilitator controls, reveal analytics,
 * spectators, chat) on the right; on mobile the rails become a drawer and a
 * stacked column under the atom.
 *
 * Power-user niceties layer on top without cluttering the surface: keyboard
 * shortcuts (with a `?` cheat sheet), a synchronized 3·2·1 reveal flourish, a
 * live "waiting on" nudge, and an ARIA live region so screen readers hear each
 * phase change.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BellIcon, EyeIcon, MessagesSquareIcon } from 'lucide-react';
import { useMediaQuery } from '@/lib/utils/useMediaQuery';
import { Confetti, isAudioEnabled, playCue, setAudioEnabled } from '../chrome';
import { ChatDock } from '../roomChat';
import { QuickReactionBar, ReactionLayer } from '../reactions';
import { usePokerStrings } from '../strings';
import { nextIncompleteStoryId } from '../logic';
import { usePlanningPoker } from '../usePlanningPoker';
import { useToolEmbedded } from '../../toolkit/toolEmbedding';
import { PokerAtom } from './PokerAtom';
import { HandPanel } from './HandPanel';
import { ResultsPanel } from './ResultsPanel';
import { StoryPanel, type StoryPanelDraftState } from './StoryPanel';
import { StoryNotesCard } from './StoryNotesCard';
import { FacilitatorBar } from './FacilitatorBar';
import { PokerBacklogDrawer, PokerHeader, PokerZenHud } from './PokerChrome';
import { RevealCountdown } from './RevealCountdown';
import { ShortcutsSheet } from './ShortcutsSheet';
import { usePlanningPokerKeys } from './usePlanningPokerKeys';
import { usePlanningPokerExports } from './usePlanningPokerExports';

const DETAILS_RAIL_QUERY = '(min-width: 900px)';
const BACKLOG_RAIL_QUERY = '(min-width: 1180px)';

/** The table's own width (a board card), when it should lay out by that instead of the window. */
function useOwnWidth(enabled: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState<number | null>(null);
  useEffect(() => {
    const node = ref.current;
    if (!enabled || !node || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(entry.contentRect.width);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [enabled]);
  return { ref, width: enabled ? width : null };
}

export function PlanningPokerTool({
  initialCode = '',
  active = true,
  keyboard = true,
  fitContainer = false,
  sessionControl = true,
}: {
  initialCode?: string;
  active?: boolean;
  /** Window key shortcuts (votes, reveal) — a board card enables them only while focused. */
  keyboard?: boolean;
  /** Lay the rails out by the table's own width (a board card), not the window's. */
  fitContainer?: boolean;
  sessionControl?: boolean;
}) {
  const vm = usePlanningPoker();
  const t = usePokerStrings();
  const own = useOwnWidth(fitContainer);
  // In the board's tool panel, the panel names the tool and says solo or live.
  const embedded = useToolEmbedded();
  const wideWindow = useMediaQuery(DETAILS_RAIL_QUERY);
  const widestWindow = useMediaQuery(BACKLOG_RAIL_QUERY);
  const hasSideDetails = own.width === null ? wideWindow : own.width >= 900;
  const hasBacklogRail = own.width === null ? widestWindow : own.width >= 1180;

  const [showBacklog, setShowBacklog] = useState(false);
  const [backlogCollapsed, setBacklogCollapsed] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [audioOn, setAudioOn] = useState(() => isAudioEnabled());
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [fireConfetti, setFireConfetti] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [announce, setAnnounce] = useState('');
  const [backlogDraftState, setBacklogDraftState] = useState<StoryPanelDraftState>({
    draft: '',
    editingId: null,
    editText: '',
  });
  const backlogTriggerRef = useRef<HTMLButtonElement>(null);
  const backlogCloseRef = useRef<HTMLButtonElement>(null);
  const backlogDrawerRef = useRef<HTMLElement>(null);

  const revealed = vm.phase === 'revealed';
  const alone = vm.seatedCount <= 1;

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((message: string, ms: number) => {
    if (toastTimerRef.current != null) window.clearTimeout(toastTimerRef.current);
    setToastMsg(message);
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setToastMsg(null);
    }, ms);
  }, []);
  useEffect(
    () => () => {
      if (toastTimerRef.current != null) window.clearTimeout(toastTimerRef.current);
    },
    [],
  );

  // The hook already played the matching cue when the frame arrived.
  useEffect(() => {
    if (vm.nudgeToast) showToast(vm.nudgeToast, 3500);
  }, [vm.nudgeToast, showToast]);

  const toggleAudio = useCallback(() => {
    const next = !audioOn;
    setAudioEnabled(next);
    setAudioOn(next);
    if (next) playCue('pick');
  }, [audioOn]);

  // Celebrate a unanimous reveal, or play the upbeat reveal chime.
  const prevReveal = useRef(false);
  useEffect(() => {
    if (revealed && !prevReveal.current) {
      const nowConsensus = !!vm.stats?.consensus && vm.stats.count > 1;
      if (nowConsensus) {
        setFireConfetti(true);
        playCue('win');
        window.setTimeout(() => setFireConfetti(false), 1700);
      } else {
        playCue('reveal');
      }
    }
    prevReveal.current = revealed;
  }, [revealed, vm.stats]);

  // Announce phase changes for screen readers.
  useEffect(() => {
    if (revealed) {
      const s = vm.stats;
      setAnnounce(
        s?.consensus
          ? t.poker.consensus
          : s?.suggested
            ? `${t.poker.results}: ${s.suggested}`
            : t.poker.results,
      );
    } else {
      setAnnounce('');
    }
  }, [revealed, vm.round, vm.stats, t]);

  const activeStoryId = vm.activeStory?.id ?? null;
  const nextStoryId = useMemo(
    () => nextIncompleteStoryId(vm.stories, activeStoryId),
    [vm.stories, activeStoryId],
  );

  const castVoteAction = vm.castVote;
  const castVote = useCallback(
    (face: string) => {
      navigator.vibrate?.(12);
      castVoteAction(face);
    },
    [castVoteAction],
  );

  const updateBacklogDraftState = useCallback((patch: Partial<StoryPanelDraftState>) => {
    setBacklogDraftState((current) => ({ ...current, ...patch }));
  }, []);

  useEffect(() => {
    if (!showBacklog || hasBacklogRail) return;
    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const backlogTrigger = backlogTriggerRef.current;
    const focusFrame = requestAnimationFrame(() => backlogCloseRef.current?.focus());
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setShowBacklog(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      cancelAnimationFrame(focusFrame);
      window.removeEventListener('keydown', closeOnEscape);
      requestAnimationFrame(() => {
        const target = backlogTrigger?.isConnected
          ? backlogTrigger
          : previouslyFocused?.isConnected
            ? previouslyFocused
            : null;
        target?.focus();
      });
    };
  }, [showBacklog, hasBacklogRail]);

  useEffect(() => {
    if (hasBacklogRail) setShowBacklog(false);
  }, [hasBacklogRail]);

  // Keyboard shortcuts — skipped while typing in a field or mid-flourish.
  useEffect(() => {
    if (active) return;
    setShowBacklog(false);
    setShowShortcuts(false);
  }, [active]);

  usePlanningPokerKeys({
    active,
    keyboard,
    vm,
    nextStoryId,
    showShortcuts,
    setShowShortcuts,
    showBacklog,
    setShowBacklog,
    hasBacklogRail,
    setBacklogCollapsed,
    setZenMode,
    toggleAudio,
    castVote,
  });

  const {
    exportSummary,
    exportCsv,
    downloadCsv,
    exportSlack,
    exportRetro,
    exportStickyToWhiteboard,
    importDsaProblem,
  } = usePlanningPokerExports({ vm, t, showToast });

  // On a split reveal, name the outliers and ask who should move.
  const discussInfo = useMemo(() => {
    if (!revealed || !vm.stats || vm.stats.consensus) return null;
    const loP = vm.participants.find((p) => vm.stats!.lowVoters.includes(p.id));
    const hiP = vm.participants.find((p) => vm.stats!.highVoters.includes(p.id));
    if (!loP?.vote || !hiP?.vote || loP.id === hiP.id) return null;
    return t.poker.discussSplit(loP.name, loP.vote, hiP.name, hiP.vote);
  }, [revealed, vm.stats, vm.participants, t]);

  // Live "waiting on" nudge — who still hasn't voted, once someone has.
  const waitingInfo = useMemo(() => {
    if (revealed || vm.countingDown || vm.solo || vm.seatedCount <= 1 || vm.votedCount === 0) {
      return null;
    }
    const pending = vm.participants.filter((p) => !p.voted);
    if (!pending.length) return { everyoneIn: true, text: t.poker.everyoneIn };
    const names = pending
      .slice(0, 3)
      .map((p) => p.name)
      .join(', ');
    const extra = pending.length > 3 ? ` ${t.poker.plusMore(pending.length - 3)}` : '';
    return { everyoneIn: false, text: `${t.poker.waitingOn}: ${names}${extra}` };
  }, [revealed, vm.countingDown, vm.solo, vm.seatedCount, vm.votedCount, vm.participants, t]);

  const facilitatorBar = vm.isHost ? (
    <FacilitatorBar
      revealed={revealed}
      canReveal={vm.votedCount > 0}
      countingDown={vm.countingDown}
      hasTimer={vm.timerEndsAt != null}
      autoReveal={vm.autoReveal}
      revealFlair={vm.revealFlair}
      hasNextStory={nextStoryId != null}
      canNudge={vm.seatedCount > 1 && vm.votedCount < vm.seatedCount}
      onNudge={vm.nudgeRemaining}
      onReveal={vm.reveal}
      onReset={vm.reset}
      onNextStory={() => nextStoryId && vm.selectStory(nextStoryId)}
      onStartTimer={(s) => vm.startTimer(s)}
      onCancelTimer={vm.cancelTimer}
      onToggleAutoReveal={() => vm.setAutoReveal(!vm.autoReveal)}
      onToggleRevealFlair={() => vm.setRevealFlair(!vm.revealFlair)}
    />
  ) : null;

  const backlog = (
    <StoryPanel
      stories={vm.stories}
      activeStoryId={vm.activeStory?.id ?? null}
      isHost={vm.isHost}
      progress={vm.progress}
      onAdd={vm.addStory}
      onAddMany={vm.addStories}
      onRemove={vm.removeStory}
      onRename={vm.renameStory}
      onSelect={(id) => {
        vm.selectStory(id);
        setShowBacklog(false);
      }}
      onClearEstimate={(id) => vm.setEstimate(id, null)}
      onSetPriority={vm.setStoryPriority}
      onReorder={vm.reorderStory}
      onDuplicate={vm.duplicateStory}
      onExport={exportSummary}
      onExportCsv={exportCsv}
      onExportSlack={exportSlack}
      onExportRetro={exportRetro}
      onDownloadCsv={downloadCsv}
      draftState={backlogDraftState}
      onDraftStateChange={updateBacklogDraftState}
    />
  );

  // Everything that is not the atom — stacked in the details rail (desktop)
  // or under the canvas (mobile).
  const details = (
    <div className="flex min-h-full flex-col gap-2.5">
      {/* Embedded and solo, the panel's own strip already offers going live. */}
      {alone && !revealed && !(embedded && vm.solo) ? (
        <p className="rounded-2xl border border-cyan-300/30 bg-cyan-50/85 px-3 py-2 text-xs font-bold text-cyan-800 shadow-sm dark:border-cyan-300/15 dark:bg-cyan-950/70 dark:text-cyan-100">
          {vm.solo ? t.poker.soloHint : t.poker.emptyTeam}
        </p>
      ) : null}

      {waitingInfo ? (
        <div className={nudgeClass(waitingInfo.everyoneIn)}>
          <span className="relative flex h-2 w-2 shrink-0">
            {!waitingInfo.everyoneIn ? (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-current opacity-60 motion-reduce:animate-none" />
            ) : null}
            <span className="relative inline-flex h-2 w-2 rounded-full bg-current" />
          </span>
          <span className="truncate">{waitingInfo.text}</span>
        </div>
      ) : null}

      <HandPanel
        cards={vm.cards}
        deckId={vm.deckId}
        customCards={vm.customCards}
        myVote={vm.myVote}
        revealed={revealed}
        countingDown={vm.countingDown}
        isSpectator={vm.isSpectator}
        isHost={vm.isHost}
        stats={vm.stats}
        myConfidence={vm.myConfidence}
        onSetConfidence={vm.setMyConfidence}
        myNote={vm.myNote}
        onSetNote={vm.setMyNote}
        onPick={castVote}
        onClear={vm.clearVote}
        onSetDeck={vm.setDeck}
      />

      {!revealed ? facilitatorBar : null}

      {discussInfo ? (
        <div className="flex items-center gap-2 rounded-2xl border border-amber-300/50 bg-amber-50/90 px-3 py-2 shadow-sm gn-fadein dark:border-amber-300/25 dark:bg-amber-500/15">
          <MessagesSquareIcon className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
          <span className="text-xs font-bold text-amber-900 dark:text-amber-100">
            {discussInfo}
          </span>
        </div>
      ) : null}

      {revealed && vm.stats ? (
        <ResultsPanel
          stats={vm.stats}
          numericDeck={vm.numericDeck}
          isHost={vm.isHost}
          finalEstimate={vm.activeStory?.estimate ?? null}
          onAccept={vm.acceptEstimate}
          nextStoryId={nextStoryId}
          onAcceptAndNext={vm.acceptAndNext}
          onRevoteOutliers={vm.revoteOutliers}
        />
      ) : null}

      {revealed ? facilitatorBar : null}

      <StoryNotesCard story={vm.activeStory} isHost={vm.isHost} onSetNotes={vm.setStoryNotes} />

      {vm.spectators.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 px-1">
          <EyeIcon className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
          {vm.spectators.map((s) => (
            <span
              key={s.id}
              className="rounded-full bg-white/70 px-2 py-0.5 text-[length:var(--fs-2xs)] font-bold text-slate-600 shadow-sm dark:bg-slate-950/60 dark:text-slate-300"
            >
              {s.name}
            </span>
          ))}
        </div>
      ) : null}

      {!vm.solo ? (
        <div className="mt-auto flex w-full items-end gap-2 pt-1">
          <div className="min-w-0 flex-1">
            <ChatDock />
          </div>
          <QuickReactionBar />
        </div>
      ) : null}
    </div>
  );

  const canvas = (
    <>
      <PokerAtom vm={vm} />
      <ReactionLayer />
      {vm.revealAt != null && vm.countingDown && vm.revealFlair !== false ? (
        <RevealCountdown revealAt={vm.revealAt} />
      ) : null}
    </>
  );

  return (
    <div ref={own.ref} className="poker relative flex min-h-0 w-full flex-1 overflow-hidden">
      {/* Screen-reader announcements */}
      <div className="sr-only" role="status" aria-live="polite">
        {announce}
      </div>

      {toastMsg ? (
        <div className="absolute top-14 left-1/2 z-50 -translate-x-1/2 flex items-center gap-2 rounded-2xl border border-cyan-300/80 bg-white/95 px-4 py-2 text-xs font-black text-slate-800 shadow-2xl backdrop-blur-xl animate-bounce dark:border-cyan-500/30 dark:bg-slate-950/95 dark:text-white">
          <BellIcon className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
          <span>{toastMsg}</span>
        </div>
      ) : null}

      {/* Backlog rail (desktop) */}
      {hasBacklogRail && !backlogCollapsed && !zenMode ? (
        <aside className="flex w-[16.5rem] shrink-0 flex-col border-e border-white/50 bg-white/45 p-2.5 backdrop-blur dark:border-white/10 dark:bg-slate-950/40">
          {backlog}
        </aside>
      ) : null}

      {/* Stage */}
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
        <Confetti fire={fireConfetti} />

        {/* Header */}
        <PokerHeader
          embedded={embedded}
          hasBacklogRail={hasBacklogRail}
          hasSideDetails={hasSideDetails}
          backlogCollapsed={backlogCollapsed}
          zenMode={zenMode}
          audioOn={audioOn}
          solo={vm.solo}
          isHost={vm.isHost}
          revealed={revealed}
          votedCount={vm.votedCount}
          seatedCount={vm.seatedCount}
          progressTotal={vm.progress.total}
          activeStoryTitle={vm.activeStory?.title}
          timerEndsAt={vm.timerEndsAt}
          timerDurationMs={vm.timerDurationMs ?? 0}
          initialCode={initialCode}
          active={active}
          sessionControl={sessionControl}
          backlogTriggerRef={backlogTriggerRef}
          onOpenBacklog={() => setShowBacklog(true)}
          onToggleBacklogCollapsed={() => setBacklogCollapsed((value) => !value)}
          onImportDsaProblem={importDsaProblem}
          onExportSticky={exportStickyToWhiteboard}
          onToggleAudio={toggleAudio}
          onToggleZen={() => setZenMode((v) => !v)}
          onShowShortcuts={() => setShowShortcuts(true)}
        />

        {/* Canvas + details */}
        <div
          className={
            hasSideDetails && !zenMode
              ? 'flex min-h-0 flex-1'
              : 'ws-scroll min-h-0 flex-1 overflow-y-auto'
          }
        >
          <div
            className={
              hasSideDetails && !zenMode
                ? 'relative min-h-0 min-w-0 flex-1'
                : // In the narrow panel the hand stays within reach below the table.
                  embedded
                  ? 'relative min-h-[220px] flex-1'
                  : 'relative min-h-[300px] flex-1'
            }
          >
            {canvas}

            {/* Floating Zen Mode HUD */}
            {zenMode ? (
              <PokerZenHud
                revealed={revealed}
                isSpectator={vm.isSpectator}
                isHost={vm.isHost}
                cards={vm.cards}
                myVote={vm.myVote}
                votedCount={vm.votedCount}
                onVote={castVote}
                onClearVote={vm.clearVote}
                onReset={vm.reset}
                onReveal={vm.reveal}
                onExitZen={() => setZenMode(false)}
              />
            ) : null}
          </div>
          {!zenMode ? (
            <aside
              className={
                hasSideDetails
                  ? 'ws-scroll w-[20rem] shrink-0 overflow-y-auto border-s border-white/50 bg-white/40 p-2.5 backdrop-blur dark:border-white/10 dark:bg-slate-950/35 xl:w-[21rem]'
                  : 'p-2.5 [padding-bottom:max(0.75rem,env(safe-area-inset-bottom))]'
              }
            >
              {details}
            </aside>
          ) : null}
        </div>
      </div>

      {/* Keyboard shortcuts cheat sheet */}
      {showShortcuts ? (
        <ShortcutsSheet isHost={vm.isHost} onClose={() => setShowShortcuts(false)} />
      ) : null}

      {/* Backlog drawer (mobile) */}
      {!hasBacklogRail && showBacklog ? (
        <PokerBacklogDrawer
          backlogDrawerRef={backlogDrawerRef}
          backlogCloseRef={backlogCloseRef}
          onClose={() => setShowBacklog(false)}
        >
          {backlog}
        </PokerBacklogDrawer>
      ) : null}
    </div>
  );
}

/** Tone classes for the live "waiting on" nudge (amber while pending, green once in). */
function nudgeClass(everyoneIn: boolean): string {
  return everyoneIn
    ? 'flex items-center gap-2 rounded-2xl border border-emerald-300/50 bg-emerald-50/90 px-3 py-2 text-xs font-black text-emerald-700 shadow-sm gn-fadein dark:border-emerald-300/25 dark:bg-emerald-400/10 dark:text-emerald-200'
    : 'flex items-center gap-2 rounded-2xl border border-amber-300/50 bg-amber-50/90 px-3 py-2 text-xs font-black text-amber-800 shadow-sm gn-fadein dark:border-amber-300/25 dark:bg-amber-500/15 dark:text-amber-200';
}
