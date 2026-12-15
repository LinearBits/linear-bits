import { useCallback, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { isTypeable } from '@linearbits/typealong/typeAlongEngine';
import type { TypeAlongSound } from '@/lib/typealong/useTypeAlongSound';
import {
  dispatchKey,
  getSession,
  now,
  patchPrefs,
  type KeyOutcome,
} from '@/store/typealong/typeAlongSession';
import type { TypeAlongPrefs } from '@/store/typealong/typeAlongStats';
import { isEditableTarget, isInteractiveTarget } from '@/lib/utils/keyboard';
import { countLabel } from '@/lib/utils/plural';

interface TypeAlongKeyDispatchOptions {
  sessionId: string;
  prefs: Pick<TypeAlongPrefs, 'zen'>;
  sound: TypeAlongSound;
  onNext?: (() => void) | undefined;
  /** Receives the completion sentence for the surface's aria-live region. */
  announce: (message: string) => void;
  /** After a rejected key (`sound.error` has played). */
  onMistake?: ((outcome: KeyOutcome) => void) | undefined;
  /** After an accepted key (`sound.click`, and `sound.lineDone` on a line change, have played). */
  onAdvance?: ((outcome: KeyOutcome) => void) | undefined;
}

/** How long after the last glyph an Enter is still the run's own, not "Continue". */
export const ENTER_NEXT_GRACE_MS = 600;

/**
 * macOS Option composes glyphs with `altKey` set and no AltGraph state — `{ [ ] } | @ ~`
 * on German/French/Nordic layouts. A printable ASCII key that is not the physical
 * key's own letter or digit is such a glyph; Alt+F on Windows/Linux (`f` on `KeyF`)
 * stays a chord.
 */
function isOptionGlyph(e: ReactKeyboardEvent<HTMLDivElement>): boolean {
  if (e.key.length !== 1 || !isTypeable(e.key)) return false;
  const code = e.code ?? '';
  const plain = code.startsWith('Key')
    ? code.slice(3).toLowerCase()
    : code.startsWith('Digit')
      ? code.slice(5)
      : null;
  return plain === null || e.key.toLowerCase() !== plain;
}

/** Feed one glyph into the session and fire the feel cues its outcome reports. */
function useTypeAlongFeed({
  sessionId,
  sound,
  announce,
  onMistake,
  onAdvance,
}: TypeAlongKeyDispatchOptions): (key: string) => void {
  return useCallback(
    (key: string) => {
      const outcome = dispatchKey(sessionId, key);
      if (!outcome || !outcome.changed) return;

      if (outcome.mistake) {
        sound.error();
        onMistake?.(outcome);
      } else {
        sound.click();
        if (outcome.lineChanged) sound.lineDone();
        onAdvance?.(outcome);
      }

      if (outcome.justCompleted) {
        const done = getSession(sessionId)?.summary;
        if (done) {
          announce(
            `Solution complete. ${done.wpm} words per minute, ${done.accuracy} percent accuracy, ${countLabel(done.mistakes, 'mistake')}.`,
          );
          sound.finish();
        }
      }
    },
    [sessionId, sound, announce, onMistake, onAdvance],
  );
}

/**
 * The keydown handler every typing surface shares: Escape leaves zen, modifier
 * chords pass through, Enter on a scored run advances, and any other key is
 * normalised and dispatched into the session store with the feel cues the
 * outcome reports (sound, completion announcement).
 */
export function useTypeAlongKeyDispatch(
  options: TypeAlongKeyDispatchOptions,
): (e: ReactKeyboardEvent<HTMLDivElement>) => void {
  const { sessionId, prefs, onNext } = options;
  const zen = prefs.zen;
  const feed = useTypeAlongFeed(options);
  return useCallback(
    (e: ReactKeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'Escape' && zen) {
        e.preventDefault();
        patchPrefs({ zen: false });
        return;
      }
      // Enter and Space on a control inside the surface (Copy, a section's
      // echoes button) activate that control; every other key still types.
      if (
        (e.key === 'Enter' || e.key === ' ') &&
        isInteractiveTarget(e.target) &&
        !isEditableTarget(e.target)
      ) {
        return;
      }
      // A dead key or IME is composing: the glyph arrives through the input sink.
      if (e.nativeEvent?.isComposing || e.keyCode === 229) return;
      if (e.metaKey || e.ctrlKey) return;
      if (e.altKey && !e.getModifierState?.('AltGraph') && !isOptionGlyph(e)) return;

      const current = getSession(sessionId);
      if (!current) return;
      if (current.state.done) {
        // A held or habitual Enter right after the last glyph must not skip
        // past the summary and its records.
        const settled = current.endedAt == null || now() - current.endedAt >= ENTER_NEXT_GRACE_MS;
        if (e.key === 'Enter' && current.summary && !e.repeat && settled) {
          e.preventDefault();
          onNext?.();
        }
        return;
      }

      let key: string | null = null;
      if (e.key === 'Enter') key = '\n';
      else if (e.key === 'Backspace') return;
      else if (e.key.length === 1) key = e.key;
      if (key === null) return;
      e.preventDefault();
      feed(key);
    },
    [sessionId, zen, onNext, feed],
  );
}

/**
 * Text that reached a surface's hidden input (soft keyboards, dead keys, IME
 * composition) rather than a keydown: each glyph is fed like a typed key.
 */
export function useTypeAlongTextDispatch(
  options: TypeAlongKeyDispatchOptions,
): (text: string) => void {
  const { sessionId } = options;
  const feed = useTypeAlongFeed(options);
  return useCallback(
    (text: string) => {
      for (const ch of text.replace(/\r\n?/g, '\n')) {
        if (getSession(sessionId)?.state.done) return;
        feed(ch);
      }
    },
    [sessionId, feed],
  );
}
