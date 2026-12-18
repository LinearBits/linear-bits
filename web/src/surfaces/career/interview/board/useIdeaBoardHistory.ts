import { useCallback, useEffect, useRef, useState } from 'react';
import * as Y from 'yjs';
import { ideaBoardMaps, type IdeaVisibility } from './ideaBoardDocument';
import type { LayerMove } from './ideaBoardPrivateLayer';
import { ideaPagesMap } from './ideaBoardPages';
import { relayerItems, restoreLayerMove } from './ideaBoardDocumentLayers';

type HistoryEntry = 'shared' | 'local' | { undo: () => void; redo: () => void };

export function useIdeaBoardHistory({
  doc,
  local,
  ready,
  editable,
}: {
  doc: Y.Doc | null;
  local: Y.Doc;
  ready: boolean;
  editable: boolean;
}) {
  const [history, setHistory] = useState({ canUndo: false, canRedo: false });
  const managers = useRef<{ shared: Y.UndoManager; local: Y.UndoManager } | null>(null);
  const undoOrder = useRef<HistoryEntry[]>([]);
  const redoOrder = useRef<HistoryEntry[]>([]);
  const replaying = useRef(false);

  const syncHistory = useCallback(
    () =>
      setHistory({
        canUndo: undoOrder.current.length > 0,
        canRedo: redoOrder.current.length > 0,
      }),
    [],
  );

  // Local history: only this client's edits (default transaction origin)
  // undo, so Cmd+Z never rewinds a teammate's move. Drags commit once at
  // pointer-up, so one undo restores the pre-drag spot. The shared document
  // and the local layer each have a manager; one ordered list replays them
  // (and layer moves) in the order they happened.
  useEffect(() => {
    undoOrder.current = [];
    redoOrder.current = [];
    if (!doc || !ready) {
      managers.current = null;
      syncHistory();
      return;
    }
    const scope = (target: Y.Doc) => {
      const maps = ideaBoardMaps(target);
      return [maps.notes, maps.sections, maps.links, ideaPagesMap(target)];
    };
    const shared = new Y.UndoManager(scope(doc), { captureTimeout: 300 });
    const own = new Y.UndoManager(scope(local), { captureTimeout: 300 });
    const pair = { shared, local: own };
    managers.current = pair;
    const watch =
      (which: 'shared' | 'local', other: Y.UndoManager) => (event: { type: string }) => {
        if (replaying.current || event.type !== 'undo') return;
        undoOrder.current.push(which);
        redoOrder.current = [];
        other.clear(false, true);
        syncHistory();
      };
    shared.on('stack-item-added', watch('shared', own));
    own.on('stack-item-added', watch('local', shared));
    syncHistory();
    return () => {
      shared.destroy();
      own.destroy();
      if (managers.current === pair) managers.current = null;
    };
  }, [doc, ready, local, syncHistory]);

  /**
   * Fold the history steps recorded since `from` (one per document) into one,
   * so a change that touched the shared board and the local layer undoes at once.
   */
  const joinSteps = (from: number) => {
    const steps = undoOrder.current.slice(from);
    if (steps.length < 2 || steps.some((step) => typeof step !== 'string')) return;
    const docs = steps as ('shared' | 'local')[];
    undoOrder.current.splice(from, steps.length, {
      undo: () => [...docs].reverse().forEach((which) => managers.current?.[which].undo()),
      redo: () => docs.forEach((which) => managers.current?.[which].redo()),
    });
    syncHistory();
  };

  const pushEntry = (entry: HistoryEntry) => {
    undoOrder.current.push(entry);
    redoOrder.current = [];
    managers.current?.shared.clear(false, true);
    managers.current?.local.clear(false, true);
    syncHistory();
  };

  const recordWithLayerMoves = (from: number, moves: { move: LayerMove; to: IdeaVisibility }[]) => {
    if (!moves.length) return;
    const steps = undoOrder.current.slice(from);
    const docs = steps.filter((step): step is 'shared' | 'local' => typeof step === 'string');
    let currentMoves = moves;
    const entry: HistoryEntry = {
      undo: () => {
        for (const which of [...docs].reverse()) managers.current?.[which].undo();
        for (const { move } of [...currentMoves].reverse()) restoreLayerMove(doc, local, move);
      },
      redo: () => {
        currentMoves = currentMoves.map(({ move, to }) => ({
          move:
            relayerItems(doc, local, { notes: move.notes, sections: move.sections }, to) ?? move,
          to,
        }));
        for (const which of docs) managers.current?.[which].redo();
      },
    };
    if (steps.length > 0) {
      undoOrder.current.splice(from, steps.length, entry);
      syncHistory();
    } else {
      pushEntry(entry);
    }
  };

  function replay(from: HistoryEntry[], to: HistoryEntry[], direction: 'undo' | 'redo') {
    if (!editable) return;
    replaying.current = true;
    try {
      for (let entry = from.pop(); entry; entry = from.pop()) {
        const manager = typeof entry === 'string' ? managers.current?.[entry] : undefined;
        if (typeof entry !== 'string' || !manager) {
          if (typeof entry !== 'string') entry[direction]();
          to.push(entry);
          break;
        }
        const stack = direction === 'undo' ? manager.undoStack : manager.redoStack;
        const before = stack.length;
        const done = manager[direction]();
        // Yjs passes over steps a peer made moot (their cards deleted) and
        // replays an earlier one: those steps' entries go too, up to the first
        // joined entry (which may hold one of them).
        for (
          let extra = before - stack.length - 1, at = from.length - 1;
          extra > 0 && at >= 0;
          at--
        ) {
          const step = from[at];
          if (typeof step !== 'string') break;
          if (step !== entry) continue;
          from.splice(at, 1);
          extra--;
        }
        if (done) {
          to.push(entry);
          break;
        }
        // Nothing left to change for this step: the click goes to the one before it.
      }
    } finally {
      replaying.current = false;
    }
    syncHistory();
  }

  return {
    history,
    stepCount: () => undoOrder.current.length,
    joinSteps,
    pushEntry,
    recordWithLayerMoves,
    checkpoint: () => {
      managers.current?.shared.stopCapturing();
      managers.current?.local.stopCapturing();
    },
    clearHistory: () => {
      managers.current?.shared.clear();
      managers.current?.local.clear();
      undoOrder.current = [];
      redoOrder.current = [];
      syncHistory();
    },
    undo: () => replay(undoOrder.current, redoOrder.current, 'undo'),
    redo: () => replay(redoOrder.current, undoOrder.current, 'redo'),
  };
}
