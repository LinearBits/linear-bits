/**
 * The board end of "Add to board": while this board is open and editable it
 * takes requests from the rest of the tab directly, and on mount it places
 * whatever waited in the inbox (a request made before the board opened).
 * A request the board refuses (full, or a comment-only guest) goes back to
 * the inbox instead of being lost. Also the drop reader for in-app links
 * dragged onto the stage.
 */
import { useEffect, useRef } from 'react';
import {
  addToIdeaBoard,
  IDEA_BOARD_INBOX_EVENT,
  registerIdeaBoardReceiver,
  takeIdeaBoardInbox,
  type IdeaBoardEntityRef,
} from '@/lib/navigation/ideaBoardInbox';
import {
  clearPendingCanvasAddition,
  peekPendingCanvasAddition,
  PENDING_CANVAS_ADDITION_EVENT,
  type PendingCanvasAddition,
} from '@/store/canvas/pendingProblemDrop';
import type { IdeaNotePreset } from './ideaBoardDocument';
import { BOARD_FULL_NOTICE } from './boardCapNotices';
import { presetForEntityRef, presetFromAppUrl } from './appEntities/appEntityRegistry';

/** An in-app link dropped on the board (a link dragged from another tab or the address bar). */
export function appPresetFromDrop(data: DataTransfer): IdeaNotePreset | null {
  const uris = data.getData('text/uri-list');
  const first = uris
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line && !line.startsWith('#'));
  return presetFromAppUrl(first ?? '') ?? presetFromAppUrl(data.getData('text/plain'));
}

/**
 * The older "pin to the canvas" hand-off (problem page buttons, the replay
 * dialog, the memory-room viewer) as a board ref; null for kinds the board
 * has no card for.
 */
export function entityRefFromPendingAddition(
  addition: PendingCanvasAddition | null,
): IdeaBoardEntityRef | null {
  if (!addition) return null;
  const title = addition.title?.trim() ? addition.title.trim().slice(0, 100) : undefined;
  if (addition.kind === 'problem') return { kind: 'problem', id: addition.id };
  if (addition.kind === 'animation') return { kind: 'animation', id: addition.id, title };
  if (addition.kind === 'scene') return { kind: 'app', type: 'scene', id: addition.id, title };
  if (addition.kind === 'article') return { kind: 'app', type: 'article', id: addition.id, title };
  return null;
}

export function useIdeaBoardInbox({
  enabled,
  place,
  notify,
  full,
}: {
  /** The board is active and the viewer may add cards. */
  enabled: boolean;
  /** Add the card (centred in view) and return its id. */
  place: (preset: IdeaNotePreset) => string | undefined;
  notify: (message: string) => void;
  /** The board is at its card cap: a refusal then says so, not "a board you can edit". */
  full?: () => boolean;
}): void {
  const placeRef = useRef(place);
  placeRef.current = place;
  const fullRef = useRef(full);
  fullRef.current = full;
  const notifyRef = useRef(notify);
  notifyRef.current = notify;

  useEffect(() => {
    if (!enabled) return;
    // True while refused requests go back to the inbox: that write fires the
    // inbox event and asks this board's receiver again, which must not loop.
    let requeuing = false;
    const place = (preset: IdeaNotePreset | null): boolean =>
      !!preset && !requeuing && !!placeRef.current(preset);
    // A direct request says what landed at once.
    const accept = (preset: IdeaNotePreset | null): boolean => {
      const placed = place(preset);
      if (placed) notifyRef.current(`Added “${preset?.title ?? 'card'}” to the board`);
      return placed;
    };
    // A drain says it once, for everything it placed and everything still waiting.
    const drain = () => {
      if (requeuing) return;
      let added = 0;
      let lastTitle: string | undefined;
      const refused: IdeaBoardEntityRef[] = [];
      for (const ref of takeIdeaBoardInbox()) {
        const preset = presetForEntityRef(ref);
        if (place(preset)) {
          added += 1;
          lastTitle = preset?.title;
        } else if (preset) refused.push(ref);
      }
      const pending = peekPendingCanvasAddition();
      const pinned = entityRefFromPendingAddition(pending);
      const pinnedPreset = pinned ? presetForEntityRef(pinned) : null;
      // The pinned hand-off is cleared once it is on the board (or has no card
      // kind). One this inbox has no card for at all (a problem bundle) is the
      // board surface's to take, so it stays put for that handler.
      let pinnedWaits = false;
      if (pinnedPreset) {
        if (place(pinnedPreset)) {
          added += 1;
          lastTitle = pinnedPreset.title;
        } else pinnedWaits = true;
      }
      if (pinned && !pinnedWaits) clearPendingCanvasAddition();
      if (refused.length) {
        requeuing = true;
        try {
          for (const ref of refused) addToIdeaBoard(ref, { open: false });
        } finally {
          requeuing = false;
        }
      }
      const waiting = refused.length + (pinnedWaits ? 1 : 0);
      const placed =
        added === 1
          ? `Added “${lastTitle ?? 'card'}” to the board`
          : added > 1
            ? `Added ${added} cards from the app`
            : '';
      const held = !waiting
        ? ''
        : fullRef.current?.()
          ? `${BOARD_FULL_NOTICE}. ${waiting === 1 ? 'One card waits' : `${waiting} cards wait`} in the inbox.`
          : placed
            ? waiting === 1
              ? 'One more waits for a board you can edit.'
              : `${waiting} more wait for a board you can edit.`
            : waiting === 1
              ? 'Could not add a card to this board. It waits for a board you can edit.'
              : `Could not add ${waiting} cards to this board. They wait for a board you can edit.`;
      const message = placed && held ? `${placed}. ${held}` : placed || held;
      if (message) notifyRef.current(message);
    };
    // Let the board measure its viewport first. A timer, not a frame: the board
    // is often opening in a background tab, where frames never fire.
    const timer = window.setTimeout(drain, 60);
    const unregister = registerIdeaBoardReceiver((ref) => accept(presetForEntityRef(ref)));
    window.addEventListener(IDEA_BOARD_INBOX_EVENT, drain);
    window.addEventListener(PENDING_CANVAS_ADDITION_EVENT, drain);
    return () => {
      window.clearTimeout(timer);
      unregister();
      window.removeEventListener(IDEA_BOARD_INBOX_EVENT, drain);
      window.removeEventListener(PENDING_CANVAS_ADDITION_EVENT, drain);
    };
  }, [enabled]);
}
