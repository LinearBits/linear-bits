import { useEffect, useRef } from 'react';
import type { usePlanningPoker } from '../usePlanningPoker';

type PokerVm = ReturnType<typeof usePlanningPoker>;

export function usePlanningPokerKeys({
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
}: {
  active: boolean;
  keyboard: boolean;
  vm: PokerVm;
  nextStoryId: string | null;
  showShortcuts: boolean;
  setShowShortcuts: (next: boolean) => void;
  showBacklog: boolean;
  setShowBacklog: (next: boolean) => void;
  hasBacklogRail: boolean;
  setBacklogCollapsed: (updater: (value: boolean) => boolean) => void;
  setZenMode: (updater: (value: boolean) => boolean) => void;
  toggleAudio: () => void;
  castVote: (face: string) => void;
}) {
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
}
