import { useEffect, useRef } from 'react';
import type { Player } from '@/core';
import type { CanvasMode } from '@/core';
import { isEditableTarget, isInteractiveTarget } from '@/lib/utils/keyboard';

export interface WorkspaceKeyboardOptions {
  mode: CanvasMode;
  present: boolean;
  setPresent: (v: boolean) => void;
  player: Player;
  helpOpen: boolean;
  paletteOpen: boolean;
  setHelpOpen: (v: boolean | ((h: boolean) => boolean)) => void;
  setPaletteOpen: (v: boolean | ((p: boolean) => boolean)) => void;
  toggleFocusCanvas: () => void;
  /** When false, F cannot enter presentation (exit still works). Hub pages stay chrome-on. */
  canEnterPresent?: boolean;
  /** True when a host/instructor drives playback — see the snapshot field. */
  playbackReadOnly?: boolean;
  hasSiblingNav?: boolean;
  hasPrevProblemNav?: boolean;
  hasNextProblemNav?: boolean;
  onPrevProblem?: () => void;
  onNextProblem?: () => void;
  /** The surface handles its own single-key shortcuts; only the palette stays global. */
  boardOwnsKeys?: boolean;
}

export type WorkspaceKeyboardAction =
  | 'none'
  | 'toggle-palette'
  | 'close-palette'
  | 'close-help'
  | 'toggle-help'
  | 'toggle-focus-canvas'
  | 'toggle-present'
  | 'exit-presentation'
  | 'next-frame'
  | 'prev-frame'
  | 'toggle-play'
  | 'first-frame'
  | 'last-frame'
  | 'prev-problem'
  | 'next-problem';

export interface WorkspaceKeyboardSnapshot {
  key: string;
  metaKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  editableTarget?: boolean;
  modalTarget?: boolean;
  mode: CanvasMode;
  present: boolean;
  helpOpen: boolean;
  paletteOpen: boolean;
  /** Defaults true. Hub browse surfaces pass false so F is not a fullscreen trap. */
  canEnterPresent?: boolean;
  /**
   * True when someone else drives the frame player — a classroom instructor, or
   * an interview host with "Sync playback" on. The transport bars already render
   * read-only in that state, but the keyboard did not: Space and the arrows kept
   * scrubbing, so the lock was UI-only and a student could drive the room.
   */
  playbackReadOnly?: boolean;
  hasSiblingNav?: boolean;
  hasPrevProblemNav?: boolean;
  hasNextProblemNav?: boolean;
}

export function resolveWorkspaceKeyboardAction(
  input: WorkspaceKeyboardSnapshot,
): WorkspaceKeyboardAction {
  // Preserve only the shortcuts modal's own advertised exits.
  const helpOverlayExit = input.helpOpen && (input.key === 'Escape' || input.key === '?');
  if (input.modalTarget && !helpOverlayExit) return 'none';
  // ⌘K is owned by GlobalSearchHost (app-wide); workspace must not also toggle.
  // Every other chord belongs to the browser too: ⌘C / Ctrl+C is copy, ⌘F find,
  // ⌘[ and Alt+← history, and none of them may fire a single-key workspace
  // shortcut. Ctrl+Alt together is AltGr, which is how many layouts type [ ].
  const altGr = !!input.ctrlKey && !!input.altKey;
  if (input.metaKey || ((input.ctrlKey || input.altKey) && !altGr)) return 'none';
  if (input.editableTarget) return 'none';

  if (input.key === 'Escape') {
    if (input.paletteOpen) return 'close-palette';
    if (input.helpOpen) return 'close-help';
    if (input.present) return 'exit-presentation';
    return 'none';
  }

  if (input.paletteOpen) return 'none';
  if (input.helpOpen) return input.key === '?' ? 'close-help' : 'none';

  const transport = input.mode !== 'learn' && !input.playbackReadOnly;
  switch (input.key) {
    case 'ArrowRight':
      return transport ? 'next-frame' : 'none';
    case 'ArrowLeft':
      return transport ? 'prev-frame' : 'none';
    case ' ':
      return transport ? 'toggle-play' : 'none';
    case 'Home':
      return transport ? 'first-frame' : 'none';
    case 'End':
      return transport ? 'last-frame' : 'none';
    case 'f':
    case 'F':
      // Exit always; enter only on focused lesson/problem or canvas modes.
      if (input.present) return 'toggle-present';
      if (input.canEnterPresent === false) return 'none';
      return 'toggle-present';
    case 'c':
    case 'C':
      // Focus-canvas is for problem/canvas surfaces — not hub browse.
      if (input.canEnterPresent === false) return 'none';
      return 'toggle-focus-canvas';
    case '?':
      return 'toggle-help';
    case '[':
      return (input.hasPrevProblemNav ?? input.hasSiblingNav) ? 'prev-problem' : 'none';
    case ']':
      return (input.hasNextProblemNav ?? input.hasSiblingNav) ? 'next-problem' : 'none';
    default:
      return 'none';
  }
}

/** Global workspace keyboard shortcuts (transport, presentation, palette). */
export function useWorkspaceKeyboard(opts: WorkspaceKeyboardOptions): void {
  // Latest options live in a ref: `player` is a fresh object every render and
  // callers pass inline callbacks, so binding on them re-attached the global
  // listener on every render (including per animation frame).
  const optsRef = useRef(opts);
  optsRef.current = opts;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Focused transport chrome handles its own ←/→/Space/Home/End — don't double-fire.
      if (e.defaultPrevented) return;
      // Space on a focused button/link activates that control, not playback.
      if (e.key === ' ' && isInteractiveTarget(e.target)) return;
      const {
        mode,
        present,
        setPresent,
        player,
        helpOpen,
        paletteOpen,
        setHelpOpen,
        setPaletteOpen,
        toggleFocusCanvas,
        canEnterPresent = true,
        playbackReadOnly = false,
        hasSiblingNav,
        hasPrevProblemNav,
        hasNextProblemNav,
        onPrevProblem,
        onNextProblem,
      } = optsRef.current;
      const action = resolveWorkspaceKeyboardAction({
        key: e.key,
        metaKey: e.metaKey,
        ctrlKey: e.ctrlKey,
        altKey: e.altKey,
        editableTarget: isEditableTarget(e.target),
        modalTarget:
          e.target instanceof Element && e.target.closest('[aria-modal="true"]') !== null,
        mode,
        present,
        helpOpen,
        paletteOpen,
        canEnterPresent,
        playbackReadOnly,
        ...(hasSiblingNav !== undefined ? { hasSiblingNav } : {}),
        ...(hasPrevProblemNav !== undefined ? { hasPrevProblemNav } : {}),
        ...(hasNextProblemNav !== undefined ? { hasNextProblemNav } : {}),
      });
      if (action === 'none') return;
      // A board that owns its keys (the interview board) keeps only the palette here.
      if (
        optsRef.current.boardOwnsKeys &&
        action !== 'toggle-palette' &&
        action !== 'close-palette'
      )
        return;
      e.preventDefault();

      switch (action) {
        case 'toggle-palette':
          setPaletteOpen((p) => !p);
          break;
        case 'close-palette':
          setPaletteOpen(false);
          break;
        case 'close-help':
          setHelpOpen(false);
          break;
        case 'toggle-help':
          setHelpOpen((h) => !h);
          break;
        case 'toggle-focus-canvas':
          toggleFocusCanvas();
          break;
        case 'toggle-present':
          setPresent(!present);
          break;
        case 'exit-presentation':
          setPresent(false);
          break;
        case 'next-frame':
          player.next();
          break;
        case 'prev-frame':
          player.prev();
          break;
        case 'toggle-play':
          player.togglePlay();
          break;
        case 'first-frame':
          player.goTo(0);
          break;
        case 'last-frame':
          player.goTo(player.total - 1);
          break;
        case 'prev-problem':
          onPrevProblem?.();
          break;
        case 'next-problem':
          onNextProblem?.();
          break;
        default:
          unreachableKeyboardAction(action);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

function unreachableKeyboardAction(action: never): never {
  throw new Error(`Unhandled workspace keyboard action: ${action}`);
}
