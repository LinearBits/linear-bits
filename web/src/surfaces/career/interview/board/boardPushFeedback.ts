/**
 * What every "to board" button says after it pushes: how many cards the open
 * board added (the push events report it), or why none did. One wording for
 * the Tools view, the rail's panel and each tool's own buttons.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { ToolResults } from '../toolkit/toolkitResults';
import type { ToolkitToolId } from '../toolkit/toolkitCatalog';
import { pushNotesToBoard, type PushNoteDetail } from './boardPushEvents';
import { getRailSnapshot } from './railSnapshot';

const FEEDBACK_MS = 2400;

export function boardPushMessage(
  added: number,
  requested: number,
  runtime: AppRuntime = currentAppRuntime(),
): string {
  if (added > 0) return added === 1 ? 'Added 1 card' : `Added ${added} cards`;
  const rail = getRailSnapshot(runtime);
  if (rail.present && rail.canEdit === false) return 'This board is view only';
  return requested === 1 ? 'Open the board to add this' : 'Open the board to add these';
}

/** A tool's results as the cards the board places, tagged with the tool. */
export function toolResultNotes(tool: ToolkitToolId, results: ToolResults): PushNoteDetail[] {
  return results.cards.slice(0, 8).map((card) => ({
    title: card.title,
    body: card.body,
    color: card.color,
    tags: [...new Set([...card.tags, tool])],
  }));
}

export interface BoardPush {
  /** The last push's message while it shows, else null. */
  feedback: string | null;
  /** The last push landed cards (while its message shows). */
  landed: boolean;
  /** Place these cards on the open board as one step; returns how many landed. */
  push: (notes: readonly PushNoteDetail[]) => number;
  /** Show a message of your own in the same place (nothing to push, say). */
  say: (message: string) => void;
}

export function useBoardPush(): BoardPush {
  const runtime = useAppRuntime();
  const [state, setState] = useState<{ message: string; landed: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );
  const show = useCallback((message: string, landed: boolean) => {
    if (timer.current !== null) clearTimeout(timer.current);
    setState({ message, landed });
    timer.current = setTimeout(() => {
      timer.current = null;
      setState(null);
    }, FEEDBACK_MS);
  }, []);
  const say = useCallback((message: string) => show(message, false), [show]);
  const push = useCallback(
    (notes: readonly PushNoteDetail[]) => {
      const added = pushNotesToBoard(notes);
      show(boardPushMessage(added, notes.length, runtime), added > 0);
      return added;
    },
    [runtime, show],
  );
  return { feedback: state?.message ?? null, landed: !!state?.landed, push, say };
}
