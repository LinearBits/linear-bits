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
import { copyText } from '@/platform/clipboard';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { trapSheetTab } from './pokerFocusTrap';
import {
  BellIcon,
  Code2Icon,
  EyeIcon,
  KeyboardIcon,
  LayoutListIcon,
  Maximize2Icon,
  MessagesSquareIcon,
  Minimize2Icon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  StickyNoteIcon,
  UsersIcon,
  Volume2Icon,
  VolumeXIcon,
  XIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { useMediaQuery } from '@/lib/utils/useMediaQuery';
import { Confetti, isAudioEnabled, playCue, setAudioEnabled } from '../chrome';
import { ChatDock } from '../roomChat';
import { QuickReactionBar, ReactionLayer } from '../reactions';
import { usePokerStrings } from '../strings';
import {
  buildRetrospectiveSummary,
  buildSessionCsv,
  buildSessionSummary,
  buildSlackSummary,
  nextIncompleteStoryId,
} from '../logic';
import { usePlanningPoker } from '../usePlanningPoker';
import { pushNoteToBoard } from '../../board/boardPushEvents';
import { useToolEmbedded } from '../../toolkit/toolEmbedding';
import { boardPushMessage } from '../../board/boardPushFeedback';
import { PokerAtom } from './PokerAtom';
import { HandPanel } from './HandPanel';
import { ResultsPanel } from './ResultsPanel';
import { StoryPanel, type StoryPanelDraftState } from './StoryPanel';
import { StoryNotesCard } from './StoryNotesCard';
import { FacilitatorBar } from './FacilitatorBar';
import { PokerTimer } from './PokerTimer';
import { RevealCountdown } from './RevealCountdown';
import { ShortcutsSheet } from './ShortcutsSheet';
import { SessionControl } from './SessionControl';
import { downloadBlob } from '@/lib/utils/downloadBlob';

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

  const trapBacklogFocus = (event: ReactKeyboardEvent<HTMLElement>) =>
    trapSheetTab(event, backlogDrawerRef.current);

  // Keyboard shortcuts — skipped while typing in a field or mid-flourish.
  useEffect(() => {
    if (active) return;
    setShowBacklog(false);
    setShowShortcuts(false);
  }, [active]);

  // The key handler reads this render's state through a ref: the window
  // listener is added once while keys are on, not again on every room frame.
  const onKeyRef = useRef<(e: KeyboardEvent) => void>(() => undefined);
  onKeyRef.current = (e: KeyboardEvent) => {
    if (showShortcuts) {
      if (e.key === 'Escape' || e.key === '?' || (e.key === '/' && e.shiftKey)) {
        e.preventDefault();
        setShowShortcuts(false);
      }
      return;
    }
    const el = e.target as HTMLElement | null;
    const isTextEntry =
      !!el &&
      (el.isContentEditable ||
        el.tagName === 'INPUT' ||
        el.tagName === 'TEXTAREA' ||
        el.tagName === 'SELECT');
    if (isTextEntry) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    const backlogShortcut = e.key === 'b' || e.key === 'B';
    if (showBacklog && !hasBacklogRail && backlogShortcut) {
      e.preventDefault();
      setShowBacklog(false);
      return;
    }
    if (el?.closest('[role="dialog"]')) return;
    if (e.key === '?' || (e.key === '/' && e.shiftKey)) {
      e.preventDefault();
      setShowShortcuts(true);
      return;
    }
    if (backlogShortcut) {
      e.preventDefault();
      if (hasBacklogRail) setBacklogCollapsed((value) => !value);
      else setShowBacklog(true);
      return;
    }
    if (e.key === 'z' || e.key === 'Z') {
      e.preventDefault();
      setZenMode((v) => !v);
      return;
    }
    if (e.key === 'm' || e.key === 'M') {
      e.preventDefault();
      toggleAudio();
      return;
    }
    if (
      el?.closest('button, a, [role="button"], [role="link"], [role="menuitem"], [role="option"]')
    ) {
      return;
    }
    if (vm.countingDown) return;

    const isRevealed = vm.phase === 'revealed';

    // Vote with number keys (1–9, 0); pressing the same key again clears it.
    if (!isRevealed && !vm.isSpectator) {
      let idx = -1;
      if (e.key >= '1' && e.key <= '9') idx = Number(e.key) - 1;
      else if (e.key === '0') idx = 9;
      if (idx >= 0 && idx < vm.cards.length) {
        e.preventDefault();
        const face = vm.cards[idx]!;
        if (vm.myVote === face) vm.clearVote();
        else castVote(face);
        return;
      }
    }
    if ((e.key === 'c' || e.key === 'C' || e.key === 'Backspace') && !isRevealed) {
      e.preventDefault();
      vm.clearVote();
      return;
    }

    if (!vm.isHost) return;
    if (e.key === ' ' || e.code === 'Space' || e.key === 'Enter') {
      e.preventDefault();
      if (isRevealed) vm.reset();
      else if (vm.votedCount > 0) vm.reveal();
      return;
    }
    if ((e.key === 'r' || e.key === 'R') && isRevealed) {
      e.preventDefault();
      vm.reset();
      return;
    }
    if ((e.key === 'n' || e.key === 'N') && nextStoryId) {
      e.preventDefault();
      vm.selectStory(nextStoryId);
      return;
    }
    if (e.key === 't' || e.key === 'T') {
      e.preventDefault();
      if (vm.timerEndsAt) vm.cancelTimer();
      else vm.startTimer(60);
    }
  };
  useEffect(() => {
    if (!active || !keyboard) return;
    const onKey = (e: KeyboardEvent) => onKeyRef.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, keyboard]);

  const exportSummary = useCallback(
    () => copyText(buildSessionSummary(vm.stories, t.poker)),
    [vm.stories, t],
  );

  const csvStrings = useMemo(
    () => ({
      colStory: t.poker.csvStory,
      colEstimate: t.poker.csvEstimate,
      colNotes: t.poker.csvNotes,
    }),
    [t],
  );

  const exportCsv = useCallback(
    () => copyText(buildSessionCsv(vm.stories, csvStrings)),
    [vm.stories, csvStrings],
  );

  const downloadCsv = useCallback(() => {
    const csv = buildSessionCsv(vm.stories, csvStrings);
    downloadBlob('planning-poker.csv', new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  }, [vm.stories, csvStrings]);

  const exportSlack = useCallback(() => copyText(buildSlackSummary(vm.stories)), [vm.stories]);

  const exportRetro = useCallback(
    () => copyText(buildRetrospectiveSummary(vm.stories)),
    [vm.stories],
  );

  const exportStickyToWhiteboard = useCallback(() => {
    const story = vm.activeStory;
    if (!story) return;
    const text = `📌 ${story.title}${story.estimate ? ` (${story.estimate} pts)` : ''}${story.priority ? ` [${story.priority}]` : ''}`;
    // The board (when one is open and editable) adds the card; the clipboard
    // copy covers a poker room with no board to receive it.
    const added = pushNoteToBoard({
      title: story.title,
      body: [
        story.estimate ? `Estimate: ${story.estimate} pts` : 'Not estimated yet',
        story.priority ? `Priority: ${story.priority}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
      tags: ['poker', ...(story.priority ? [String(story.priority)] : [])],
    });
    void copyText(text);
    showToast(
      added > 0
        ? `Added “${story.title}” to the board (and copied it)`
        : `Copied “${story.title}” · ${boardPushMessage(0, 1)}`,
      2500,
    );
  }, [vm.activeStory, showToast]);

  const importDsaProblem = useCallback(() => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    const itemParam = sp.get('item');
    if (itemParam) {
      const formattedTitle = itemParam
        .split('-')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
      vm.addStory(`Implement ${formattedTitle} [P1]`);
      showToast(`Imported ${formattedTitle} to backlog!`, 2500);
      return;
    }
    vm.addStory('Implement Two Sum (Sorted Array) [P1]');
    showToast('Imported DSA problem to backlog!', 2500);
  }, [vm, showToast]);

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
        <header className="z-10 flex min-h-12 items-center gap-2 border-b border-white/50 px-2.5 py-1.5 dark:border-white/10 sm:px-3">
          {!hasBacklogRail && !zenMode ? (
            <button
              tabIndex={0}
              ref={backlogTriggerRef}
              type="button"
              onClick={() => setShowBacklog(true)}
              aria-label={t.poker.backlog}
              className="relative grid h-10 w-10 shrink-0 place-items-center rounded-2xl border border-white/60 bg-white/70 text-slate-600 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/70 dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
            >
              <LayoutListIcon className="h-4 w-4" />
              {vm.progress.total > 0 ? (
                <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-cyan-600 px-1 text-[0.6rem] font-black text-white">
                  {vm.progress.total}
                </span>
              ) : null}
            </button>
          ) : null}

          <div className="min-w-0 flex-1">
            {embedded && !vm.activeStory ? null : (
              <span className="block text-[length:var(--fs-2xs)] font-black uppercase tracking-[0.18em] text-cyan-600/80 dark:text-cyan-200/70">
                {vm.activeStory ? t.poker.currentStory : t.poker.title}
              </span>
            )}
            <span className="block truncate text-[0.95rem] font-black leading-tight tracking-tight text-slate-950 dark:text-white sm:text-base">
              {vm.activeStory?.title ?? (vm.isHost ? t.poker.noActiveStory : t.poker.waitingHost)}
            </span>
          </div>

          {vm.timerEndsAt && !revealed ? (
            <PokerTimer
              endsAt={vm.timerEndsAt}
              durationMs={vm.timerDurationMs}
              label={t.poker.timeUp}
            />
          ) : null}

          {vm.solo ? (
            embedded ? null : (
              <span className="hidden rounded-full bg-slate-950/5 px-2.5 py-1 text-xs font-black uppercase tracking-[0.12em] text-slate-500 dark:bg-white/10 dark:text-slate-400 sm:inline-flex">
                {t.poker.soloBadge}
              </span>
            )
          ) : (
            <span className="hidden items-center gap-1 rounded-full bg-slate-950/5 px-2.5 py-1 text-xs font-black text-slate-600 dark:bg-white/10 dark:text-slate-300 sm:inline-flex">
              <UsersIcon className="h-3.5 w-3.5" />
              {!revealed ? t.poker.waitingVotes(vm.votedCount, vm.seatedCount) : vm.seatedCount}
            </span>
          )}

          {/* Quick Tools & Toggles */}
          <div className="flex items-center gap-1">
            <button
              tabIndex={0}
              type="button"
              onClick={importDsaProblem}
              title="Import current interview challenge into story backlog"
              aria-label="Import Challenge"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/60 bg-white/70 text-slate-500 shadow-sm transition hover:border-cyan-300/60 hover:text-cyan-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:text-cyan-200"
            >
              <Code2Icon className="h-4 w-4" />
            </button>
            <button
              tabIndex={!vm.activeStory ? -1 : 0}
              type="button"
              onClick={exportStickyToWhiteboard}
              disabled={!vm.activeStory}
              title="Put the story you are estimating on the board as a card (and copy it)"
              aria-label="Add the story to the board"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/60 bg-white/70 text-slate-500 shadow-sm transition hover:border-cyan-300/60 hover:text-cyan-700 disabled:opacity-40 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:text-cyan-200"
            >
              <StickyNoteIcon className="h-4 w-4" />
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={toggleAudio}
              title={audioOn ? 'Mute soundscape (M)' : 'Enable soundscape (M)'}
              aria-label={audioOn ? 'Mute Audio' : 'Unmute Audio'}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/60 bg-white/70 text-slate-500 shadow-sm transition hover:border-cyan-300/60 hover:text-cyan-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:text-cyan-200"
            >
              {audioOn ? (
                <Volume2Icon className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
              ) : (
                <VolumeXIcon className="h-4 w-4" />
              )}
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={() => setZenMode((v) => !v)}
              title={zenMode ? 'Exit Zen Mode (Z)' : 'Enter Zen Focus Mode (Z)'}
              aria-label={zenMode ? 'Exit Zen Mode' : 'Zen Focus Mode'}
              className={cn(
                'grid h-9 w-9 shrink-0 place-items-center rounded-xl border shadow-sm transition',
                zenMode
                  ? 'border-cyan-400 bg-cyan-50 text-cyan-700 dark:border-cyan-300 dark:bg-cyan-500/20 dark:text-cyan-200'
                  : 'border-white/60 bg-white/70 text-slate-500 hover:border-cyan-300/60 hover:text-cyan-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:text-cyan-200',
              )}
            >
              {zenMode ? (
                <Minimize2Icon className="h-4 w-4" />
              ) : (
                <Maximize2Icon className="h-4 w-4" />
              )}
            </button>
          </div>

          {hasSideDetails && !zenMode ? (
            <div className="flex items-center gap-1">
              {hasBacklogRail ? (
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => setBacklogCollapsed((value) => !value)}
                  aria-label={backlogCollapsed ? t.poker.showBacklog : t.poker.hideBacklog}
                  title={backlogCollapsed ? t.poker.showBacklog : t.poker.hideBacklog}
                  aria-keyshortcuts="B"
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/60 bg-white/70 text-slate-500 shadow-sm transition hover:border-cyan-300/60 hover:text-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/70 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:text-cyan-200"
                >
                  {backlogCollapsed ? (
                    <PanelLeftOpenIcon className="h-4 w-4 rtl:-scale-x-100" />
                  ) : (
                    <PanelLeftCloseIcon className="h-4 w-4 rtl:-scale-x-100" />
                  )}
                </button>
              ) : null}
              <button
                tabIndex={0}
                type="button"
                onClick={() => setShowShortcuts(true)}
                aria-label={t.poker.shortcutsTitle}
                title={t.poker.shortcutsHint}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/60 bg-white/70 text-slate-500 shadow-sm transition hover:border-cyan-300/60 hover:text-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/70 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:text-cyan-200"
              >
                <KeyboardIcon className="h-4 w-4" />
              </button>
            </div>
          ) : null}

          {sessionControl ? <SessionControl initialCode={initialCode} active={active} /> : null}
        </header>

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
              <div className="absolute bottom-6 left-1/2 z-40 -translate-x-1/2 flex max-w-[90vw] flex-wrap items-center gap-2 rounded-2xl border border-white/60 bg-white/90 p-2 shadow-2xl backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/90">
                <span className="font-mono text-xs font-black text-cyan-700 dark:text-cyan-300 ps-1">
                  Focus
                </span>
                {!revealed && !vm.isSpectator ? (
                  <div className="flex items-center gap-1 border-s border-slate-200 ps-2 dark:border-white/10">
                    {vm.cards.slice(0, 7).map((face) => (
                      <button
                        tabIndex={0}
                        key={face}
                        type="button"
                        onClick={() => (vm.myVote === face ? vm.clearVote() : castVote(face))}
                        className={cn(
                          'h-8 min-w-8 rounded-lg font-mono text-xs font-black transition',
                          vm.myVote === face
                            ? 'bg-cyan-500 text-white shadow-md'
                            : 'bg-white/80 text-slate-700 hover:bg-cyan-50 dark:bg-white/10 dark:text-slate-200',
                        )}
                      >
                        {face}
                      </button>
                    ))}
                  </div>
                ) : null}
                {vm.isHost ? (
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={revealed ? vm.reset : vm.reveal}
                    disabled={!revealed && vm.votedCount === 0}
                    className="rounded-xl bg-cyan-600 px-3 py-1.5 text-xs font-black text-white hover:bg-cyan-500 disabled:opacity-50"
                  >
                    {revealed ? 'Revote' : 'Reveal'}
                  </button>
                ) : null}
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => setZenMode(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
                  title="Exit Zen Mode (Z)"
                >
                  <Minimize2Icon className="h-4 w-4" />
                </button>
              </div>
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
      {!hasBacklogRail && showBacklog && typeof document !== 'undefined'
        ? createPortal(
            <div className="fixed inset-0 z-[60] flex">
              <div
                className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm"
                onClick={() => setShowBacklog(false)}
                aria-hidden
              />
              <aside
                ref={backlogDrawerRef}
                role="dialog"
                aria-modal="true"
                aria-label={t.poker.backlog}
                onKeyDown={trapBacklogFocus}
                className="relative ms-auto flex h-full w-[85%] max-w-sm flex-col gap-3 border-s border-white/10 bg-white/95 p-3 shadow-2xl [padding-bottom:max(0.75rem,env(safe-area-inset-bottom))] dark:bg-slate-950/95"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-black text-slate-950 dark:text-white">
                    {t.poker.backlog}
                  </span>
                  <button
                    tabIndex={0}
                    ref={backlogCloseRef}
                    type="button"
                    onClick={() => setShowBacklog(false)}
                    aria-label={t.header.close}
                    className="grid h-11 w-11 place-items-center rounded-2xl border border-white/60 bg-white/70 text-slate-500 dark:border-white/10 dark:bg-white/5"
                  >
                    <XIcon className="h-4 w-4" />
                  </button>
                </div>
                <div className="flex min-h-0 flex-1 overflow-hidden">{backlog}</div>
              </aside>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

/** Tone classes for the live "waiting on" nudge (amber while pending, green once in). */
function nudgeClass(everyoneIn: boolean): string {
  return everyoneIn
    ? 'flex items-center gap-2 rounded-2xl border border-emerald-300/50 bg-emerald-50/90 px-3 py-2 text-xs font-black text-emerald-700 shadow-sm gn-fadein dark:border-emerald-300/25 dark:bg-emerald-400/10 dark:text-emerald-200'
    : 'flex items-center gap-2 rounded-2xl border border-amber-300/50 bg-amber-50/90 px-3 py-2 text-xs font-black text-amber-800 shadow-sm gn-fadein dark:border-amber-300/25 dark:bg-amber-500/15 dark:text-amber-200';
}
