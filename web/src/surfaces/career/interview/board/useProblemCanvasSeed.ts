/**
 * Lays a study canvas out the first time it opens, and again after a reset:
 * the problem page as cards (`problemCanvasBlueprint`). Waits for the account
 * copy to be read, so a canvas made on another device is never laid out
 * twice, and stays out of rooms (the room is seeded from the canvas itself).
 */
import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type * as Y from 'yjs';
import { useLiveCatalog } from '@/content/catalogStore';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { knownProblemDoodles, problemHasDoodles } from './ideaDoodleRegistry';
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
  const runtime = useAppRuntime();
  const catalog = useLiveCatalog();
  const doodlesOn = useFeatureFlag('scribble_explainers');
  const boardRef = useRef(board);
  boardRef.current = board;
  const callbacks = useRef({ onSeeded, notify });
  callbacks.current = { onSeeded, notify };
  const item = canvas ? catalog.getItem(canvas.itemId) : undefined;
  const doc = canvas?.doc ?? null;
  const canvasItemId = canvas?.itemId;
  const ready = !!canvas?.ready;
  const canRun = Boolean(doc && enabled && ready && board.ready && board.canEdit);
  // A reset (here, in another tab or on another device) clears `seededAt`: lay out again.
  const [stateVersion, setStateVersion] = useState(0);
  useEffect(
    () => (doc ? observeProblemCanvasState(doc, () => setStateVersion((v) => v + 1)) : undefined),
    [doc],
  );

  const unseeded = Boolean(canRun && item && doc && problemCanvasState(doc).seededAt === null);
  const seeded = Boolean(canRun && doc && problemCanvasState(doc).seededAt !== null);

  const seedQuery = useQuery(
    {
      queryKey: ['problem-canvas-seed-modules', item?.id ?? null, doodlesOn],
      enabled: unseeded,
      // A failed doodle registry load resolves to `false` so seeding still
      // finishes; avoid caching that fallback forever.
      staleTime: (query) => (query.state.data?.doodleResolved === false ? 0 : Infinity),
      gcTime: 0,
      retry: false,
      queryFn: async () => {
        const [doodle, blueprintMod] = await Promise.all([
          doodlesOn && item ? problemHasDoodles(item.id, runtime) : false,
          import('./problemCanvasBlueprint'),
        ]);
        const doodleResolved =
          !doodlesOn || !item || knownProblemDoodles(item.id, runtime) !== undefined;
        return { doodle, doodleResolved, blueprintMod };
      },
    },
    runtime.queryClient,
  );

  const refQuery = useQuery(
    {
      queryKey: ['problem-canvas-reference-module'],
      enabled: Boolean(seeded && item),
      staleTime: Infinity,
      retry: false,
      queryFn: () => import('./problemCanvasReference'),
    },
    runtime.queryClient,
  );

  const familyQuery = useQuery(
    {
      queryKey: ['problem-canvas-family-tabs-module'],
      enabled: Boolean(seeded && canvasItemId && (isFamilyStudyCanvas(canvasItemId) || item)),
      staleTime: Infinity,
      retry: false,
      queryFn: () => import('./problemCanvasFamilyTabs'),
    },
    runtime.queryClient,
  );

  useEffect(() => {
    if (!unseeded || !doc || !item) return;
    if (seedQuery.isError) {
      callbacks.current.notify('Could not lay out the canvas — reload to try again');
      return;
    }
    if (!seedQuery.data) return;
    const api = boardRef.current;
    if (api.doc !== doc || problemCanvasState(doc).seededAt !== null || !api.canEdit) return;
    const blueprint = seedQuery.data.blueprintMod.problemCanvasBlueprint(item, {
      doodle: seedQuery.data.doodle,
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
  }, [unseeded, doc, item, stateVersion, seedQuery.data, seedQuery.isError]);

  useEffect(() => {
    if (!seeded || !doc) return;
    const first = readIdeaPages(doc)[0];
    if (first?.id === DEFAULT_PAGE_ID && first.title === 'Page 1')
      renameIdeaPage(doc, DEFAULT_PAGE_ID, 'Study');
  }, [seeded, doc, stateVersion]);

  useEffect(() => {
    if (!seeded || !doc || !item) return;
    if (refQuery.isError) {
      callbacks.current.notify('Could not update the study canvas — reload to try again');
      return;
    }
    if (!refQuery.data || boardRef.current.doc !== doc) return;
    const {
      ensureProblemCanvasReference,
      ensureProblemCanvasGrid,
      ensureProblemCanvasProblemWidth,
      ensureProblemCanvasDoodleWidth,
      removeProblemCanvasMainSimilarity,
    } = refQuery.data;
    const error = ensureProblemCanvasReference(doc, item);
    if (error) callbacks.current.notify(error);
    else {
      removeProblemCanvasMainSimilarity(doc);
      if (ensureProblemCanvasGrid(doc)) callbacks.current.onSeeded([]);
    }
    ensureProblemCanvasProblemWidth(doc);
    ensureProblemCanvasDoodleWidth(doc);
  }, [seeded, doc, item, stateVersion, refQuery.data, refQuery.isError]);

  useEffect(() => {
    if (!seeded || !doc || !canvasItemId) return;
    if (!isFamilyStudyCanvas(canvasItemId) && !item) return;
    if (familyQuery.isError) {
      callbacks.current.notify('Could not add the Similarity tab — reload to try again');
      return;
    }
    if (!familyQuery.data || boardRef.current.doc !== doc) return;
    const error = familyQuery.data.ensureProblemCanvasSimilarityTab(
      doc,
      canvasItemId,
      (id) => catalog.getItem(id),
      () => {
        if (boardRef.current.activePage === SIMILARITY_PAGE) callbacks.current.onSeeded([]);
      },
    );
    if (error) callbacks.current.notify(error);
  }, [
    seeded,
    doc,
    item,
    canvasItemId,
    stateVersion,
    catalog,
    familyQuery.data,
    familyQuery.isError,
  ]);
}
