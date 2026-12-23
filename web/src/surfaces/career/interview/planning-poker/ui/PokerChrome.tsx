import type { KeyboardEvent as ReactKeyboardEvent, ReactNode, RefObject } from 'react';
import { createPortal } from 'react-dom';
import {
  Code2Icon,
  KeyboardIcon,
  LayoutListIcon,
  Maximize2Icon,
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
import { usePokerStrings } from '../strings';
import { PokerTimer } from './PokerTimer';
import { SessionControl } from './SessionControl';
import { trapSheetTab } from './pokerFocusTrap';

export function PokerHeader({
  embedded,
  hasBacklogRail,
  hasSideDetails,
  backlogCollapsed,
  zenMode,
  audioOn,
  solo,
  isHost,
  revealed,
  votedCount,
  seatedCount,
  progressTotal,
  activeStoryTitle,
  timerEndsAt,
  timerDurationMs,
  initialCode,
  active,
  sessionControl,
  backlogTriggerRef,
  onOpenBacklog,
  onToggleBacklogCollapsed,
  onImportDsaProblem,
  onExportSticky,
  onToggleAudio,
  onToggleZen,
  onShowShortcuts,
}: {
  embedded: boolean;
  hasBacklogRail: boolean;
  hasSideDetails: boolean;
  backlogCollapsed: boolean;
  zenMode: boolean;
  audioOn: boolean;
  solo: boolean;
  isHost: boolean;
  revealed: boolean;
  votedCount: number;
  seatedCount: number;
  progressTotal: number;
  activeStoryTitle: string | undefined;
  timerEndsAt: number | null | undefined;
  timerDurationMs: number;
  initialCode: string;
  active: boolean;
  sessionControl: boolean;
  backlogTriggerRef: RefObject<HTMLButtonElement | null>;
  onOpenBacklog: () => void;
  onToggleBacklogCollapsed: () => void;
  onImportDsaProblem: () => void;
  onExportSticky: () => void;
  onToggleAudio: () => void;
  onToggleZen: () => void;
  onShowShortcuts: () => void;
}) {
  const t = usePokerStrings();
  return (
    <header className="z-10 flex min-h-12 items-center gap-2 border-b border-white/50 px-2.5 py-1.5 dark:border-white/10 sm:px-3">
      {!hasBacklogRail && !zenMode ? (
        <button
          tabIndex={0}
          ref={backlogTriggerRef}
          type="button"
          onClick={onOpenBacklog}
          aria-label={t.poker.backlog}
          className="relative grid h-10 w-10 shrink-0 place-items-center rounded-2xl border border-white/60 bg-white/70 text-slate-600 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/70 dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
        >
          <LayoutListIcon className="h-4 w-4" />
          {progressTotal > 0 ? (
            <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-cyan-600 px-1 text-[0.6rem] font-black text-white">
              {progressTotal}
            </span>
          ) : null}
        </button>
      ) : null}

      <div className="min-w-0 flex-1">
        {embedded && !activeStoryTitle ? null : (
          <span className="block text-[length:var(--fs-2xs)] font-black uppercase tracking-[0.18em] text-cyan-600/80 dark:text-cyan-200/70">
            {activeStoryTitle ? t.poker.currentStory : t.poker.title}
          </span>
        )}
        <span className="block truncate text-[0.95rem] font-black leading-tight tracking-tight text-slate-950 dark:text-white sm:text-base">
          {activeStoryTitle ?? (isHost ? t.poker.noActiveStory : t.poker.waitingHost)}
        </span>
      </div>

      {timerEndsAt && !revealed ? (
        <PokerTimer endsAt={timerEndsAt} durationMs={timerDurationMs} label={t.poker.timeUp} />
      ) : null}

      {solo ? (
        embedded ? null : (
          <span className="hidden rounded-full bg-slate-950/5 px-2.5 py-1 text-xs font-black uppercase tracking-[0.12em] text-slate-500 dark:bg-white/10 dark:text-slate-400 sm:inline-flex">
            {t.poker.soloBadge}
          </span>
        )
      ) : (
        <span className="hidden items-center gap-1 rounded-full bg-slate-950/5 px-2.5 py-1 text-xs font-black text-slate-600 dark:bg-white/10 dark:text-slate-300 sm:inline-flex">
          <UsersIcon className="h-3.5 w-3.5" />
          {!revealed ? t.poker.waitingVotes(votedCount, seatedCount) : seatedCount}
        </span>
      )}

      <div className="flex items-center gap-1">
        <button
          tabIndex={0}
          type="button"
          onClick={onImportDsaProblem}
          title="Import current interview challenge into story backlog"
          aria-label="Import Challenge"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/60 bg-white/70 text-slate-500 shadow-sm transition hover:border-cyan-300/60 hover:text-cyan-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:text-cyan-200"
        >
          <Code2Icon className="h-4 w-4" />
        </button>
        <button
          tabIndex={!activeStoryTitle ? -1 : 0}
          type="button"
          onClick={onExportSticky}
          disabled={!activeStoryTitle}
          title="Put the story you are estimating on the board as a card (and copy it)"
          aria-label="Add the story to the board"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/60 bg-white/70 text-slate-500 shadow-sm transition hover:border-cyan-300/60 hover:text-cyan-700 disabled:opacity-40 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:text-cyan-200"
        >
          <StickyNoteIcon className="h-4 w-4" />
        </button>
        <button
          tabIndex={0}
          type="button"
          onClick={onToggleAudio}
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
          onClick={onToggleZen}
          title={zenMode ? 'Exit Zen Mode (Z)' : 'Enter Zen Focus Mode (Z)'}
          aria-label={zenMode ? 'Exit Zen Mode' : 'Zen Focus Mode'}
          className={cn(
            'grid h-9 w-9 shrink-0 place-items-center rounded-xl border shadow-sm transition',
            zenMode
              ? 'border-cyan-400 bg-cyan-50 text-cyan-700 dark:border-cyan-300 dark:bg-cyan-500/20 dark:text-cyan-200'
              : 'border-white/60 bg-white/70 text-slate-500 hover:border-cyan-300/60 hover:text-cyan-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:text-cyan-200',
          )}
        >
          {zenMode ? <Minimize2Icon className="h-4 w-4" /> : <Maximize2Icon className="h-4 w-4" />}
        </button>
      </div>

      {hasSideDetails && !zenMode ? (
        <div className="flex items-center gap-1">
          {hasBacklogRail ? (
            <button
              tabIndex={0}
              type="button"
              onClick={onToggleBacklogCollapsed}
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
            onClick={onShowShortcuts}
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
  );
}

export function PokerZenHud({
  revealed,
  isSpectator,
  isHost,
  cards,
  myVote,
  votedCount,
  onVote,
  onClearVote,
  onReset,
  onReveal,
  onExitZen,
}: {
  revealed: boolean;
  isSpectator: boolean;
  isHost: boolean;
  cards: readonly string[];
  myVote: string | null;
  votedCount: number;
  onVote: (face: string) => void;
  onClearVote: () => void;
  onReset: () => void;
  onReveal: () => void;
  onExitZen: () => void;
}) {
  return (
    <div className="absolute bottom-6 left-1/2 z-40 -translate-x-1/2 flex max-w-[90vw] flex-wrap items-center gap-2 rounded-2xl border border-white/60 bg-white/90 p-2 shadow-2xl backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/90">
      <span className="font-mono text-xs font-black text-cyan-700 dark:text-cyan-300 ps-1">
        Focus
      </span>
      {!revealed && !isSpectator ? (
        <div className="flex items-center gap-1 border-s border-slate-200 ps-2 dark:border-white/10">
          {cards.slice(0, 7).map((face) => (
            <button
              tabIndex={0}
              key={face}
              type="button"
              onClick={() => (myVote === face ? onClearVote() : onVote(face))}
              className={cn(
                'h-8 min-w-8 rounded-lg font-mono text-xs font-black transition',
                myVote === face
                  ? 'bg-cyan-500 text-white shadow-md'
                  : 'bg-white/80 text-slate-700 hover:bg-cyan-50 dark:bg-white/10 dark:text-slate-200',
              )}
            >
              {face}
            </button>
          ))}
        </div>
      ) : null}
      {isHost ? (
        <button
          tabIndex={0}
          type="button"
          onClick={revealed ? onReset : onReveal}
          disabled={!revealed && votedCount === 0}
          className="rounded-xl bg-cyan-600 px-3 py-1.5 text-xs font-black text-white hover:bg-cyan-500 disabled:opacity-50"
        >
          {revealed ? 'Revote' : 'Reveal'}
        </button>
      ) : null}
      <button
        tabIndex={0}
        type="button"
        onClick={onExitZen}
        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
        title="Exit Zen Mode (Z)"
      >
        <Minimize2Icon className="h-4 w-4" />
      </button>
    </div>
  );
}

export function PokerBacklogDrawer({
  backlogDrawerRef,
  backlogCloseRef,
  onClose,
  children,
}: {
  backlogDrawerRef: RefObject<HTMLElement | null>;
  backlogCloseRef: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  children: ReactNode;
}) {
  const t = usePokerStrings();
  const trapBacklogFocus = (event: ReactKeyboardEvent<HTMLElement>) =>
    trapSheetTab(event, backlogDrawerRef.current);

  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="fixed inset-0 z-[60] flex">
      <div
        className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm"
        onClick={onClose}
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
            onClick={onClose}
            aria-label={t.header.close}
            className="grid h-11 w-11 place-items-center rounded-2xl border border-white/60 bg-white/70 text-slate-500 dark:border-white/10 dark:bg-white/5"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 overflow-hidden">{children}</div>
      </aside>
    </div>,
    document.body,
  );
}
