import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type RefObject,
  type SetStateAction,
} from 'react';
import { useBoardNodesInitialized, useBoard } from '@/surfaces/collaboration/board';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  layoutConsolePanels,
  channelFor,
  type ConsolePreset,
} from '@/surfaces/career/interview/console';
import { getStudioState, useStudioField } from '@/store/interview/studioStore';
import { PREP_CHANNEL_KINDS, STAGE_MUTE_CHANNELS } from '@/lib/canvas/consoleChannels';
import { pinnedDockReserve } from '@/surfaces/career/interview/board/pinnedDockReserve';
import {
  applyStageModeFlags,
  consoleBoardNeedsRedock,
  hasSavedConsoleLayout,
  shouldMergeLiveBoard,
} from '../consoleBoardPolicy';
import {
  buildInterviewBoardNodes,
  buildPrepBoardNodes,
  dedupeConsoleChannelNodes,
  mergeInterviewNodes,
} from '@/core/interviewLayout';
import { reloadPrepDraftFromStorage } from '@/store/interview/prepDraftStore';
import { focusPrepSectionWithRetry } from '@/surfaces/career/interview/console/panels/prep';
import {
  FIT_PADDING,
  PROBLEM_BOARD_ZOOM,
  isDockedProblemBoard,
  layoutVisualizeCanvas,
} from '../layout/layout';
import type { PanelFlowNode } from '../nodes';
import type { BoardPurpose } from '@/lib/session';
import { buildStudyBoardNodes } from '@/core/interviewLayout';

export interface UseInterviewConsoleBoardOptions {
  isInterviewCanvas: boolean;
  boardPurpose?: BoardPurpose;
  present: boolean;
  canModifyCanvas: boolean;
  nodes: PanelFlowNode[];
  setNodes: Dispatch<SetStateAction<PanelFlowNode[]>>;
  wrapperRef: RefObject<HTMLElement | null>;
  collabActiveRef: MutableRefObject<boolean>;
  collab: {
    isCollaborating: boolean;
    isHost: boolean;
  };
  viewportSize: () => { width: number; height: number };
  fitViewDuration: number;
}

/**
 * Interview console board: presets, applyConsoleLayout, practice/debrief swaps,
 * seed tiling, live-board merge, and fitCanvas for the docked dashboard.
 */
export function useInterviewConsoleBoard({
  isInterviewCanvas,
  boardPurpose = 'interview',
  present,
  canModifyCanvas,
  nodes,
  setNodes,
  wrapperRef,
  collabActiveRef,
  collab,
  viewportSize,
  fitViewDuration,
}: UseInterviewConsoleBoardOptions) {
  const runtime = useAppRuntime();
  const { fitView, setViewport } = useBoard();

  // Interview "console" dashboard chrome: a single transport bar (top)
  // replaces the generic canvas chrome + right sidebar. Host tools are
  // first-class canvas nodes over a full-width board.
  const consoleMode = isInterviewCanvas && !present;
  // Candidates (live guests) get a clean board — no interviewer console dock.
  const candidateView = consoleMode && collab.isCollaborating && !collab.isHost;

  // Interview console grid: dock the visible channels into a filled column grid.
  // Field subscriptions, not the whole store: `markStudioSaved` rewrites it after
  // every session PATCH, and this hook runs in CanvasStage's render body.
  const studio = {
    layoutPrefs: useStudioField('layoutPrefs'),
    stageMode: useStudioField('stageMode'),
    debriefMode: useStudioField('debriefMode'),
    practiceMode: useStudioField('practiceMode'),
    prepFocus: useStudioField('prepFocus'),
  };
  const [consolePreset, setConsolePreset] = useState<ConsolePreset>(() => {
    const saved = studio.layoutPrefs.preset ?? 'auto';
    return saved === 'prep' ? 'auto' : saved;
  });
  // Setup mode: the standalone console before a room exists — the prep cards
  // ARE the board, tiled by the dedicated 'prep' preset. A practice run leaves
  // prep: it plays on the live channel set like a room would.
  const prepMode =
    isInterviewCanvas &&
    !present &&
    !collab.isCollaborating &&
    boardPurpose !== 'study' &&
    !studio.debriefMode &&
    !studio.practiceMode;
  const prepModeRef = useRef(prepMode);
  prepModeRef.current = prepMode;
  const resolvedPreset: ConsolePreset = prepMode ? 'prep' : consolePreset;
  const appliedSavedLayout = useRef(false);

  // Snap glide: while this class is on the wrapper, panels animate size + position
  // to their new cell. Pulsed only for discrete re-tiles (preset, channel toggle,
  // reorder) — never during a live window resize, where lag would feel broken.
  const snapPulseRef = useRef<number>(0);
  const pulseSnap = useCallback(() => {
    const el = wrapperRef.current;
    if (!el) return;
    el.classList.add('canvas-console--snapping');
    window.clearTimeout(snapPulseRef.current);
    snapPulseRef.current = window.setTimeout(
      () => el.classList.remove('canvas-console--snapping'),
      320,
    );
  }, [wrapperRef]);
  useEffect(() => () => window.clearTimeout(snapPulseRef.current), []);

  const applyConsoleLayout = useCallback(
    (preset?: ConsolePreset, animate = true) => {
      if (animate) pulseSnap();
      if (preset && preset !== 'prep') setConsolePreset(preset);
      const r = wrapperRef.current?.getBoundingClientRect();
      // The debrief summary bar floats fixed over the band bottom — reserve its
      // measured footprint (it wraps at narrow widths) so a maximized Review
      // panel can scroll its last row clear of it instead of ending
      // permanently occluded. Absent bar (feature off, not in debrief) → 0.
      const debriefBar =
        getStudioState(runtime).debriefMode && !collabActiveRef.current
          ? document.querySelector('[data-testid="debrief-summary-bar"] > *')
          : null;
      const barTop = debriefBar?.getBoundingClientRect().top;
      const debriefBarInset =
        r && barTop != null ? Math.max(0, r.bottom - barTop + 8) : debriefBar ? 64 : 0;
      const frame = wrapperRef.current;
      const dockInset = frame ? pinnedDockReserve(frame) : 0;
      const rect = {
        width: r?.width ?? 800,
        height: (r?.height ?? 600) - Math.max(debriefBarInset, dockInset),
      };
      const activePreset = prepModeRef.current ? 'prep' : (preset ?? consolePreset);
      setNodes((nds) => {
        let working = nds as PanelFlowNode[];
        // Apply saved muted/maximized once after seed (or when prefs change via
        // Save). A maximize-only save (zero muted channels) still counts.
        if (!appliedSavedLayout.current && hasSavedConsoleLayout(studio.layoutPrefs)) {
          const muted = new Set(studio.layoutPrefs.mutedChannels);
          working = working.map((n) => {
            const ch = channelFor((n.data as { kind?: string }).kind)?.kind;
            if (!ch) return n;
            return {
              ...n,
              data: {
                ...n.data,
                unplugged: muted.has(ch) ? true : (n.data as { unplugged?: boolean }).unplugged,
                maximized: studio.layoutPrefs.maximizedKind === ch,
              },
            };
          });
          appliedSavedLayout.current = true;
        }
        // Prep focus lane — read from the store at call time so rAF-deferred
        // re-tiles always see the freshest lane.
        const layoutOpts = {
          ...(prepModeRef.current ? { prepFocus: getStudioState(runtime).prepFocus } : {}),
          ...(boardPurpose === 'study' ? { floatNotes: true } : {}),
        };
        let next = layoutConsolePanels(working, rect, activePreset, layoutOpts);
        // Stage mode: mute host-only channels and clear maximize so the board
        // preset tiles whiteboard AND code side by side. Live-only — a stage
        // flag lingering after an abnormal room end must not mute the prep form.
        if (studio.stageMode && collabActiveRef.current) {
          next = layoutConsolePanels(applyStageModeFlags(next), rect, 'board', layoutOpts);
        }
        return next;
      });
      void setViewport({ x: 0, y: 0, zoom: 1 });
    },
    [
      consolePreset,
      setNodes,
      setViewport,
      studio.stageMode,
      studio.layoutPrefs,
      pulseSnap,
      wrapperRef,
      collabActiveRef,
      boardPurpose,
      runtime,
    ],
  );

  const applyConsoleLayoutRef = useRef(applyConsoleLayout);
  applyConsoleLayoutRef.current = applyConsoleLayout;

  // Re-apply layout when stage/debrief toggles or the prep focus lane changes.
  // (A focused lane renders its cards expanded — layoutConsolePanels ignores
  // `collapsed` inside a lane, so no node data needs rewriting here.)
  useEffect(() => {
    if (!isInterviewCanvas || !canModifyCanvas) return;
    applyConsoleLayout();
  }, [
    applyConsoleLayout,
    canModifyCanvas,
    isInterviewCanvas,
    studio.stageMode,
    studio.debriefMode,
    studio.prepFocus,
  ]);

  // Practice board swap: a practice run plays on the live channel set (the
  // store's contract), so entering practice drops the prep cards and merges the
  // live board in; leaving practice for prep re-seeds the setup cards. Both
  // merges dedupe by canonical channel kind, so repeated runs can't stack nodes.
  // The prev ref starts false (not the current value) so booting straight into
  // practice (My Interviews → Start practice) still runs the enter branch —
  // the seed built the live board, but the stage-mute flags come from here.
  const practiceActive = studio.practiceMode && !collab.isCollaborating;
  const prevPracticeActive = useRef(false);
  useEffect(() => {
    if (!isInterviewCanvas || !canModifyCanvas) return;
    const was = prevPracticeActive.current;
    prevPracticeActive.current = practiceActive;
    if (practiceActive === was) return;
    if (practiceActive) {
      setNodes((nds) => {
        const withoutPrep = (nds as PanelFlowNode[]).filter(
          (n) => !PREP_CHANNEL_KINDS.includes(n.data?.kind ?? ''),
        );
        // Stage-mute the host ops panels — a solo run has no room, so they'd
        // only render "start a session" placeholders next to the working board.
        return applyStageModeFlags(
          mergeInterviewNodes(
            withoutPrep,
            buildInterviewBoardNodes({ includeNotes: true, includeProblem: false }),
          ),
        );
      });
    } else if (!collabActiveRef.current && !getStudioState(runtime).debriefMode) {
      // Undo everything practice wrote: re-plug every stage-muted channel
      // (practice muted notes/session/evaluation) plus the prep cards, and
      // drop any debrief maximize — the prep grid must come back as a grid.
      // Leaving stale unplugged flags here would silently mute the host's
      // Notes/Review panels in the NEXT real live session.
      const replug = new Set([...PREP_CHANNEL_KINDS, ...STAGE_MUTE_CHANNELS]);
      setNodes((nds) =>
        mergeInterviewNodes(nds as PanelFlowNode[], buildPrepBoardNodes()).map((n) => {
          const ch = channelFor((n.data as { kind?: string }).kind)?.kind;
          if (!ch) return n;
          const data = n.data as { unplugged?: boolean; maximized?: boolean };
          const unplugged = replug.has(ch) ? false : data.unplugged;
          if (data.unplugged === unplugged && !data.maximized) return n;
          return { ...n, data: { ...n.data, unplugged, maximized: false } };
        }),
      );
    }
    requestAnimationFrame(() => applyConsoleLayoutRef.current());
  }, [isInterviewCanvas, canModifyCanvas, practiceActive, setNodes, collabActiveRef, runtime]);

  // Restart from a practice debrief (debrief drops, practice stays): the
  // debrief effect maximized the Review panel — restore the clean practice
  // board (stage-muted host ops, no maximize) for the fresh run.
  const prevDebriefMode = useRef(studio.debriefMode);
  useEffect(() => {
    const was = prevDebriefMode.current;
    prevDebriefMode.current = studio.debriefMode;
    if (!isInterviewCanvas || !canModifyCanvas) return;
    if (!was || studio.debriefMode || !practiceActive) return;
    setNodes((nds) => applyStageModeFlags(nds as PanelFlowNode[]) as typeof nds);
    requestAnimationFrame(() => applyConsoleLayoutRef.current());
  }, [studio.debriefMode, practiceActive, isInterviewCanvas, canModifyCanvas, setNodes]);

  // Debrief: unplug candidate surfaces focus evaluation.
  useEffect(() => {
    if (!studio.debriefMode || !isInterviewCanvas) return;
    setNodes((nds) =>
      nds.map((n) => {
        const kind = (n.data as { kind?: string }).kind;
        const ch = channelFor(kind)?.kind;
        const evalCh = ch === 'interview-evaluation';
        return {
          ...n,
          data: {
            ...n.data,
            unplugged: evalCh
              ? false
              : ch === 'interview-session'
                ? false
                : (n.data as { unplugged?: boolean }).unplugged,
            maximized: evalCh,
          },
        };
      }),
    );
    requestAnimationFrame(() => applyConsoleLayoutRef.current());
    // Through the ref: applyConsoleLayout changes identity with the preset and
    // saved prefs, and re-running this on those would re-maximize Review over
    // whatever the host arranged mid-debrief.
  }, [isInterviewCanvas, setNodes, studio.debriefMode]);

  const dockedWorkbench =
    !isInterviewCanvas &&
    !present &&
    ((nodes.length === 1 &&
      (nodes[0]?.data.kind === 'workbench' || nodes[0]?.id === 'workbench')) ||
      isDockedProblemBoard(nodes));
  const dockedRef = useRef(dockedWorkbench);
  dockedRef.current = dockedWorkbench;
  const problemBoardRef = useRef(false);
  problemBoardRef.current = dockedWorkbench && isDockedProblemBoard(nodes);

  const fitCanvas = useCallback(
    (duration = fitViewDuration) => {
      // The interview console and the docked problem dashboards are fixed
      // boards — "fit" re-tiles to the pane and pins the viewport rather than
      // zooming to the graph.
      if (isInterviewCanvas || dockedRef.current) {
        if (dockedRef.current) {
          const vp = viewportSize();
          const width = Math.max(1, Math.round(vp.width));
          const height = Math.max(1, Math.round(vp.height));
          setNodes((nds) => {
            if (isDockedProblemBoard(nds)) {
              const tiled = layoutVisualizeCanvas(nds, { viewport: { width, height } });
              const same = tiled.every((t) => {
                const n = nds.find((x) => x.id === t.id);
                return (
                  n?.position.x === t.position.x &&
                  n.position.y === t.position.y &&
                  n.width === t.width &&
                  n.height === t.height &&
                  !!n.data.snapFill
                );
              });
              return same ? nds : tiled;
            }
            if (nds.length !== 1) return nds;
            const node = nds[0];
            if (!node) return nds;
            const kind = node.data.kind ?? node.id;
            if (kind !== 'workbench') return nds;
            if (
              node.position.x === 0 &&
              node.position.y === 0 &&
              node.width === width &&
              node.height === height
            ) {
              return nds;
            }
            return [{ ...node, position: { x: 0, y: 0 }, width, height }];
          });
        }
        void setViewport({
          x: 0,
          y: 0,
          zoom: problemBoardRef.current ? PROBLEM_BOARD_ZOOM : 1,
        });
        return;
      }
      void fitView({ padding: FIT_PADDING, duration, maxZoom: 1.0 });
    },
    [fitView, isInterviewCanvas, setNodes, setViewport, viewportSize, fitViewDuration],
  );

  const nodesInitialized = useBoardNodesInitialized();

  // A freshly seeded interview board tiles itself to fill the measured viewport
  // exactly once (the seed marker is dropped by the tiler); manual drags and
  // resizes take over from there. The sidebar and other chrome mount a beat
  // after the canvas, so wait until the wrapper size holds still for a frame
  // before tiling — otherwise the board is cut for the wrong pane width.
  // The post-tile viewport pin + Brief focus outlive the effect run that
  // scheduled them: stripping the seed flags re-renders with new `nodes`, and
  // that run's cleanup used to cancel them before they fired. Unmount clears them.
  const seedFollowUpRef = useRef({ raf: 0, timer: 0 });
  useEffect(
    () => () => {
      cancelAnimationFrame(seedFollowUpRef.current.raf);
      window.clearTimeout(seedFollowUpRef.current.timer);
    },
    [],
  );
  useEffect(() => {
    if (!isInterviewCanvas || !nodesInitialized || !canModifyCanvas) return;
    if (!nodes.some((n) => n.data.interviewSeed)) return;
    let raf = 0;
    let tries = 0;
    let prev = viewportSize();
    const attempt = () => {
      const cur = viewportSize();
      // A hidden/background surface measures ~0×0 (the canvas opens in a new
      // browser tab). Committing there would no-op the tile pass (its rect
      // guard) yet still strip the seed flags below — freezing the raw seed
      // positions as a scattered, overlapping board. Hold the seed instead:
      // rAF resumes when the surface becomes visible, and a real size tiles.
      const degenerate = cur.width < 80 || cur.height < 80;
      const settled =
        Math.abs(cur.width - prev.width) < 1 && Math.abs(cur.height - prev.height) < 1;
      prev = cur;
      if (degenerate || (!settled && tries++ < 60)) {
        raf = requestAnimationFrame(attempt);
        return;
      }
      setNodes((nds) =>
        layoutConsolePanels(
          nds as PanelFlowNode[],
          { width: cur.width, height: cur.height },
          resolvedPreset,
          {
            ...(prepModeRef.current ? { prepFocus: getStudioState(runtime).prepFocus } : {}),
            ...(boardPurpose === 'study' ? { floatNotes: true } : {}),
          },
        ).map((n) =>
          n.data?.interviewSeed ? { ...n, data: { ...n.data, interviewSeed: false } } : n,
        ),
      );
      const followUp = seedFollowUpRef.current;
      cancelAnimationFrame(followUp.raf);
      window.clearTimeout(followUp.timer);
      followUp.raf = requestAnimationFrame(() => {
        followUp.raf = requestAnimationFrame(() => {
          followUp.raf = 0;
          void setViewport({ x: 0, y: 0, zoom: 1 });
          // Form muscle memory: once the setup board settles AND React has
          // committed the re-tiled nodes, land the cursor in the first field —
          // but only when the active focus lane actually shows the Brief card.
          const focus = getStudioState(runtime).prepFocus;
          if (prepModeRef.current && (focus === 'all' || focus === 'setup')) {
            followUp.timer = window.setTimeout(() => focusPrepSectionWithRetry('prep-brief'), 80);
          }
        });
      });
    };
    raf = requestAnimationFrame(attempt);
    return () => cancelAnimationFrame(raf);
  }, [
    isInterviewCanvas,
    nodesInitialized,
    nodes,
    canModifyCanvas,
    resolvedPreset,
    viewportSize,
    setNodes,
    setViewport,
    boardPurpose,
    runtime,
  ]);

  // Node-swap transition: the moment a room starts (or a rejoin connects), the
  // setup cards leave the board and the live channels take over. Guests only
  // drop local prep cards; ONLY hosts merge the live board in (it carries
  // host-only ops panels a move-permitted guest must never acquire). The merge
  // waits for the host role + canModifyCanvas (role arrives a beat after the
  // socket opens) and runs once per session so it can never resurrect
  // intentionally removed channels.
  const liveBoardMerged = useRef(false);
  useEffect(() => {
    if (!isInterviewCanvas) return;
    if (!collab.isCollaborating) {
      liveBoardMerged.current = false;
      return;
    }
    const shouldMerge = shouldMergeLiveBoard({
      alreadyMerged: liveBoardMerged.current,
      isHost: collab.isHost,
      canModifyCanvas,
    });
    setNodes((nds) => {
      const withoutPrep = (nds as PanelFlowNode[]).filter(
        (n) => !PREP_CHANNEL_KINDS.includes(n.data?.kind ?? ''),
      );
      const dropped = withoutPrep.length !== nds.length;
      const next = shouldMerge
        ? mergeInterviewNodes(
            withoutPrep,
            boardPurpose === 'study'
              ? buildStudyBoardNodes()
              : buildInterviewBoardNodes({ includeNotes: true, includeProblem: false }),
          )
        : withoutPrep;
      const added = next.length !== withoutPrep.length;
      return dropped || added ? next : (nds as never);
    });
    if (shouldMerge) {
      liveBoardMerged.current = true;
      requestAnimationFrame(() => applyConsoleLayoutRef.current());
    }
  }, [
    isInterviewCanvas,
    boardPurpose,
    collab.isCollaborating,
    collab.isHost,
    canModifyCanvas,
    setNodes,
  ]);

  // Prep entry: adopt drafts written by other surfaces (Hub "practice for this
  // job" writes localStorage directly before navigating here).
  useEffect(() => {
    if (prepMode) reloadPrepDraftFromStorage(runtime);
  }, [prepMode, runtime]);

  // Geometry self-heal: the console is a docked grid with a pinned viewport,
  // so a panel that overlaps a sibling or sits outside the band (stale saved
  // layouts, cross-client Yjs merges, pre-console geometry) is broken chrome
  // the host may not even be able to reach. Detect material overlap / escape
  // and re-dock. Signature-keyed so a healed board settles instead of looping;
  // mid-drag/resize and un-tiled seed states are skipped (drag-stop and the seed
  // tiler own those). Host-side only in a room: a move-permitted candidate
  // healing to THEIR viewport would sync candidate-sized cells to the host,
  // whose own heal would sync back — an endless cross-client re-dock war.
  const canSelfHeal = consoleMode && canModifyCanvas && (!collab.isCollaborating || collab.isHost);
  const geometrySig = useMemo(
    () =>
      // A live resize settles like a drag: measuring per frame would re-dock
      // the board mid-gesture once the overlap crossed the threshold.
      nodes.some((n) => n.data?.interviewSeed || n.dragging || n.resizing)
        ? 'settling'
        : nodes
            .filter((n) => !!channelFor(n.data?.kind) && !n.hidden)
            .map(
              (n) =>
                `${Math.round(n.position?.x ?? 0)},${Math.round(n.position?.y ?? 0)},${Math.round(
                  n.width ?? 0,
                )},${Math.round(n.height ?? 0)}`,
            )
            .join('|'),
    [nodes],
  );
  useEffect(() => {
    if (!canSelfHeal || geometrySig === 'settling' || !geometrySig) return;
    const rects = geometrySig.split('|').map((s) => {
      const [x = 0, y = 0, w = 0, h = 0] = s.split(',').map(Number);
      return { x, y, w, h };
    });
    const wrapper = wrapperRef.current?.getBoundingClientRect();
    const band = wrapper ? { width: wrapper.width, height: wrapper.height } : null;
    if (!consoleBoardNeedsRedock(rects, band)) return;
    const raf = requestAnimationFrame(() => applyConsoleLayoutRef.current());
    return () => cancelAnimationFrame(raf);
  }, [canSelfHeal, geometrySig, wrapperRef]);

  // Self-heal a room that already persisted duplicate channel ids (pre-fix
  // Yjs unions). Runs when the kind multiset is dirty — not on every geometry
  // tick — so a healed board doesn't loop.
  const channelDupSig = useMemo(
    () =>
      nodes
        .map((n) => channelFor(n.data?.kind)?.kind)
        .filter(Boolean)
        .sort()
        .join('|'),
    [nodes],
  );
  useEffect(() => {
    if (!isInterviewCanvas || !canModifyCanvas) return;
    const kinds = channelDupSig ? channelDupSig.split('|') : [];
    if (kinds.length === new Set(kinds).size) return;
    setNodes((nds) => {
      const healed = dedupeConsoleChannelNodes(nds as PanelFlowNode[]);
      return healed.length === nds.length ? nds : healed;
    });
    requestAnimationFrame(() => applyConsoleLayoutRef.current());
  }, [isInterviewCanvas, canModifyCanvas, channelDupSig, setNodes]);

  return {
    consoleMode,
    candidateView,
    prepMode,
    prepModeRef,
    resolvedPreset,
    applyConsoleLayout,
    applyConsoleLayoutRef,
    fitCanvas,
    nodesInitialized,
    dockedWorkbench,
  };
}
