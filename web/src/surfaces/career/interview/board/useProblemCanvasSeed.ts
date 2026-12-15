/**
 * Lays a study canvas out the first time it opens, and again after a reset:
 * the problem page as cards (`problemCanvasBlueprint`). Waits for the account
 * copy to be read, so a canvas made on another device is never laid out
 * twice, and stays out of rooms (the room is seeded from the canvas itself).
 */
import { useEffect, useRef, useState } from 'react';
import type * as Y from 'yjs';
import { useLiveCatalog } from '@/content/catalogStore';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { problemHasDoodles } from './ideaDoodleRegistry';
import { applyBoardBlueprint, blueprintBounds } from './ideaBoardPresets';
import {
  markProblemCanvasSeeded,
  observeProblemCanvasState,
  problemCanvasState,
} from './problemCanvasDoc';
import { SIMILARITY_PAGE, isFamilyStudyCanvas } from './problemCanvasFamilyIds';
import { DEFAULT_PAGE_ID, readIdeaPages, renameIdeaPage } from './ideaBoardPages';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

export interface ProblemCanvasSeedTarget {
  itemId: string;
  doc: Y.Doc;
  /** The account copy has been read (see useProblemCanvasSync). */
  ready: boolean;
}

export function useProblemCanvasSeed({
  canvas,
  board,
  enabled,
  onSeeded,
  notify,
}: {
  canvas: ProblemCanvasSeedTarget | null | undefined;
  board: IdeaBoardApi;
  /** The board on screen is the canvas itself (not a room or a debrief), and active. */
  enabled: boolean;
  onSeeded: (sectionIds: string[]) => void;
  notify: (message: string) => void;
}): void {
  const catalog = useLiveCatalog();
  const doodlesOn = useFeatureFlag('scribble_explainers');
  const boardRef = useRef(board);
  boardRef.current = board;
  const callbacks = useRef({ onSeeded, notify });
  callbacks.current = { onSeeded, notify };
  const seeding = useRef(false);
  const item = canvas ? catalog.getItem(canvas.itemId) : undefined;
  const doc = canvas?.doc ?? null;
  const canvasItemId = canvas?.itemId;
  const ready = !!canvas?.ready;
  // A reset (here, in another tab or on another device) clears `seededAt`: lay out again.
  const [stateVersion, setStateVersion] = useState(0);
  useEffect(
    () => (doc ? observeProblemCanvasState(doc, () => setStateVersion((v) => v + 1)) : undefined),
    [doc],
  );

  useEffect(() => {
    if (!doc || !item || !enabled || !ready || !board.ready || !board.canEdit) return;
    if (seeding.current || problemCanvasState(doc).seededAt !== null) return;
    let cancelled = false;
    seeding.current = true;
    // The layout loads with the first seed, not with every board.
    void Promise.all([
      doodlesOn ? problemHasDoodles(item.id) : false,
      import('./problemCanvasBlueprint'),
    ])
      .then(
        ([doodle, { problemCanvasBlueprint }]) => {
          if (cancelled) return;
          const api = boardRef.current;
          if (api.doc !== doc || problemCanvasState(doc).seededAt !== null || !api.canEdit) return;
          const blueprint = problemCanvasBlueprint(item, {
            doodle,
            similar: false,
          });
          const bounds = blueprintBounds(blueprint);
          if (!bounds) return;
          // Fixed ids: two copies laid out apart (two devices, a reset racing an
          // open tab) merge into one layout instead of two stacked ones.
          const applied = applyBoardBlueprint(
            api,
            blueprint,
            { x: bounds.width / 2, y: bounds.height / 2 },
            {
              note: (key) => `study:${key}`,
              section: (key) => `study-section:${key}`,
              link: (from, to) => `study-link:${from}:${to}`,
            },
          );
          if (applied.refused) {
            callbacks.current.notify(applied.refused);
            return;
          }
          markProblemCanvasSeeded(doc);
          // The starting layout is not an edit to undo.
          api.clearHistory();
          callbacks.current.onSeeded(applied.sectionIds);
        },
        // The layout's code did not load (offline, a deploy in between): the
        // canvas stays unseeded and the next open lays it out. Say so, or the
        // learner just sees a blank canvas.
        () => {
          if (!cancelled)
            callbacks.current.notify('Could not lay out the canvas — reload to try again');
        },
      )
      .finally(() => {
        if (!cancelled) seeding.current = false;
      });
    return () => {
      cancelled = true;
      seeding.current = false;
    };
  }, [doc, item, enabled, ready, board.ready, board.canEdit, stateVersion, doodlesOn]);

  useEffect(() => {
    if (!doc || !enabled || !ready || !board.ready || !board.canEdit) return;
    if (problemCanvasState(doc).seededAt === null) return;
    const first = readIdeaPages(doc)[0];
    if (first?.id === DEFAULT_PAGE_ID && first.title === 'Page 1')
      renameIdeaPage(doc, DEFAULT_PAGE_ID, 'Study');
  }, [doc, enabled, ready, board.ready, board.canEdit, stateVersion]);

  useEffect(() => {
    if (!doc || !item || !enabled || !ready || !board.ready || !board.canEdit) return;
    if (problemCanvasState(doc).seededAt === null) return;
    let cancelled = false;
    void import('./problemCanvasReference').then(
      ({
        ensureProblemCanvasReference,
        ensureProblemCanvasGrid,
        ensureProblemCanvasProblemWidth,
        ensureProblemCanvasDoodleWidth,
        removeProblemCanvasMainSimilarity,
      }) => {
        if (cancelled || boardRef.current.doc !== doc) return;
        const error = ensureProblemCanvasReference(doc, item);
        if (error) callbacks.current.notify(error);
        else {
          removeProblemCanvasMainSimilarity(doc);
          if (ensureProblemCanvasGrid(doc)) callbacks.current.onSeeded([]);
        }
        ensureProblemCanvasProblemWidth(doc);
        ensureProblemCanvasDoodleWidth(doc);
      },
      () => {
        if (!cancelled)
          callbacks.current.notify('Could not update the study canvas — reload to try again');
      },
    );
    return () => {
      cancelled = true;
    };
  }, [doc, item, enabled, ready, board.ready, board.canEdit, stateVersion]);

  useEffect(() => {
    if (!doc || !canvasItemId || !enabled || !ready || !board.ready || !board.canEdit) return;
    const curated = isFamilyStudyCanvas(canvasItemId);
    if (!curated && !item) return;
    if (problemCanvasState(doc).seededAt === null) return;
    let cancelled = false;
    void (async () => {
      const { ensureProblemCanvasSimilarityTab } = await import('./problemCanvasFamilyTabs');
      if (cancelled || boardRef.current.doc !== doc) return;
      const error = ensureProblemCanvasSimilarityTab(
        doc,
        canvasItemId,
        (id) => catalog.getItem(id),
        () => {
          if (boardRef.current.activePage === SIMILARITY_PAGE) callbacks.current.onSeeded([]);
        },
      );
      if (error) callbacks.current.notify(error);
    })().catch(() => {
      if (!cancelled)
        callbacks.current.notify('Could not add the Similarity tab — reload to try again');
    });
    return () => {
      cancelled = true;
    };
  }, [doc, item, canvasItemId, enabled, ready, board.ready, board.canEdit, stateVersion, catalog]);
}
