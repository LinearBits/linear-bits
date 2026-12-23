import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type RefObject,
  type SetStateAction,
} from 'react';
import { isCandidateRole } from '@/surfaces/collaboration/collab/protocol/subdocPermissions';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  channelFor,
  recordCandidateInteraction,
  recordEvent,
  type ConsolePreset,
} from '@/surfaces/career/interview/console';
import { getStudioState, setPrepFocus } from '@/store/interview/studioStore';
import { isEditableTarget } from '@/lib/utils/keyboard';
import { prepCardKind, prepFocusLaneFor } from '@/lib/canvas/consoleChannels';
import {
  applyJobTextToDraft,
  looksLikeJobText,
} from '@/surfaces/career/interview/console/prepAutofill';
import { focusPrepSection } from '@/surfaces/career/interview/console/panels/prep';
import { useViewportBelow } from '@/surfaces/career/interview/console/panels/prep/PrepLinearFallback';
import {
  candidateActivityLabel,
  type HostCandidateActivity,
} from '@/surfaces/collaboration/collab/protocol/candidateActivityProtocol';
import type { PanelFlowNode } from '../nodes';

export interface UseInterviewConsoleEffectsOptions {
  consoleMode: boolean;
  candidateView: boolean;
  prepMode: boolean;
  lock: boolean;
  canModifyCanvas: boolean;
  nodes: PanelFlowNode[];
  nodesInitialized: boolean;
  setNodes: Dispatch<SetStateAction<PanelFlowNode[]>>;
  setViewport: (viewport: { x: number; y: number; zoom: number }) => void;
  applyConsoleLayout: (preset?: ConsolePreset, animate?: boolean) => void;
  applyConsoleLayoutRef: MutableRefObject<(preset?: ConsolePreset, animate?: boolean) => void>;
  wrapperRef: RefObject<HTMLElement | null>;
  prepModeRef: RefObject<boolean | null>;
  collab: {
    isCollaborating: boolean;
    isHost: boolean;
    players: ReadonlyArray<{ id: string; name?: string; role: string }>;
    // The real HostCandidateActivity, not a hand-copied subset. The local shape
    // used to omit peerName and at and widen kind to string, which only
    // typechecked because the call below cast the value through `never` — so a
    // provider that genuinely stopped sending peerName would have produced
    // "undefined worked on the board" with no compiler complaint.
    hostCandidateActivity: ReadonlyArray<HostCandidateActivity>;
  };
}

/**
 * Fill the Brief card from a pasted/dropped job post, surface any warning, and
 * deep-link to the card that received the result. Shared by paste and drop.
 */
function autofillPrepFromJobText(text: string, runtime: AppRuntime): void {
  const result = applyJobTextToDraft(text, runtime);
  if (!result.ok && result.reason) {
    window.dispatchEvent(
      new CustomEvent('studio-prep-autofill-warning', { detail: { reason: result.reason } }),
    );
  }
  const focusKind =
    result.applied.length > 0 || !result.ok
      ? 'prep-brief'
      : result.suggested.length > 0
        ? 'prep-questions'
        : null;
  if (focusKind) {
    window.dispatchEvent(new CustomEvent('studio-focus-prep', { detail: { kind: focusKind } }));
  }
}

/**
 * Interview-console side effects: timeline capture, roster, redock signals,
 * viewport pin, custom events, JD paste, resize, docks visibility.
 */
export function useInterviewConsoleEffects({
  consoleMode,
  candidateView,
  prepMode,
  lock,
  canModifyCanvas,
  nodes,
  nodesInitialized,
  setNodes,
  setViewport,
  applyConsoleLayout,
  applyConsoleLayoutRef,
  wrapperRef,
  prepModeRef,
  collab,
}: UseInterviewConsoleEffectsOptions) {
  const runtime = useAppRuntime();
  // Auto-capture console events into the session timeline (only logs while
  // recording — see sessionTimeline).
  const maximizedKind =
    (nodes.find((n) => (n.data as { maximized?: boolean })?.maximized)?.data as { kind?: string })
      ?.kind ?? null;
  const prevMaxRef = useRef<string | null>(null);
  useEffect(() => {
    if (!consoleMode) return;
    if (maximizedKind !== prevMaxRef.current) {
      if (maximizedKind)
        recordEvent(
          'panel',
          `Focused ${channelFor(maximizedKind)?.label ?? maximizedKind}`,
          undefined,
          runtime,
        );
      else if (prevMaxRef.current) recordEvent('panel', 'Restored the grid', undefined, runtime);
      prevMaxRef.current = maximizedKind;
    }
  }, [maximizedKind, consoleMode, runtime]);

  const candidateRosterSig = collab.players
    .filter((player) => isCandidateRole(player.role))
    .map((player) => `${player.id}:${player.name}`)
    .sort()
    .join('|');
  const previousCandidatesRef = useRef(
    new Map(
      collab.players
        .filter((player) => isCandidateRole(player.role))
        .map((player) => [player.id, player.name?.trim() || 'Candidate'] as const),
    ),
  );
  useEffect(() => {
    const current = new Map(
      collab.players
        .filter((player) => isCandidateRole(player.role))
        .map((player) => [player.id, player.name?.trim() || 'Candidate'] as const),
    );
    if (!consoleMode || !collab.isCollaborating || !collab.isHost) {
      previousCandidatesRef.current = current;
      return;
    }
    for (const [id, name] of current) {
      if (!previousCandidatesRef.current.has(id)) {
        recordCandidateInteraction(
          `${name} joined the interview`,
          {
            dedupeKey: `candidate-join:${id}`,
            dedupeMs: 0,
          },
          runtime,
        );
      }
    }
    for (const [id, name] of previousCandidatesRef.current) {
      if (!current.has(id)) {
        recordCandidateInteraction(
          `${name} left the interview`,
          {
            dedupeKey: `candidate-left:${id}`,
            dedupeMs: 0,
          },
          runtime,
        );
      }
    }
    previousCandidatesRef.current = current;
  }, [
    candidateRosterSig,
    consoleMode,
    collab.isCollaborating,
    collab.isHost,
    collab.players,
    runtime,
  ]);

  const seenCandidateActivityRef = useRef(new Set<string>());
  useEffect(() => {
    if (!consoleMode || !collab.isCollaborating || !collab.isHost) {
      seenCandidateActivityRef.current.clear();
      return;
    }
    const visibleIds = new Set<string>();
    for (const activity of collab.hostCandidateActivity) {
      visibleIds.add(activity.id);
      if (seenCandidateActivityRef.current.has(activity.id)) continue;
      recordCandidateInteraction(
        candidateActivityLabel(activity),
        {
          ...(activity.nodeId ? { panelId: activity.nodeId } : {}),
          dedupeKey: `${activity.peerId}:${activity.kind}:${activity.nodeId ?? ''}`,
        },
        runtime,
      );
    }
    seenCandidateActivityRef.current = visibleIds;
  }, [consoleMode, collab.isCollaborating, collab.isHost, collab.hostCandidateActivity, runtime]);

  // Re-dock whenever a channel's maximize / collapse / unplug flag flips.
  // Scoped to channel nodes so unrelated panels don't trigger spurious re-docks.
  // Memoize the signature and call layout via ref so applyConsoleLayout identity
  // churn (common during collab) does not re-dock every render.
  const consoleSig = useMemo(() => {
    if (!consoleMode) return '';
    return nodes
      .filter((n) => channelFor(n.data?.kind))
      .map((n) => {
        const d = n.data as { maximized?: boolean; collapsed?: boolean; unplugged?: boolean };
        return `${n.id}:${d?.maximized ? 1 : 0}${d?.collapsed ? 1 : 0}${d?.unplugged ? 1 : 0}`;
      })
      .join('|');
  }, [consoleMode, nodes]);
  applyConsoleLayoutRef.current = applyConsoleLayout;
  useEffect(() => {
    if (consoleMode && canModifyCanvas) applyConsoleLayoutRef.current();
  }, [consoleSig, consoleMode, canModifyCanvas, applyConsoleLayoutRef]);

  // Console mode has no pan/zoom — pin the viewport to identity so the docked
  // grid always aligns with the band (defeats any restored/persisted pan).
  useEffect(() => {
    if (!consoleMode) return;
    let raf1 = 0;
    let raf2 = 0;
    raf1 = requestAnimationFrame(() => {
      setViewport({ x: 0, y: 0, zoom: 1 });
      raf2 = requestAnimationFrame(() => setViewport({ x: 0, y: 0, zoom: 1 }));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [consoleMode, nodesInitialized, setViewport]);

  // Jump-to-beat from TimelinePanelBody (custom event avoids RF provider in tests).
  useEffect(() => {
    if (!consoleMode) return;
    const onJump = (ev: Event) => {
      const detail = (ev as CustomEvent<{ panelId?: string }>).detail;
      if (!detail?.panelId) return;
      setNodes((nds) =>
        nds.map((n) => ({
          ...n,
          selected: n.id === detail.panelId,
          data: {
            ...n.data,
            maximized: n.id === detail.panelId,
            unplugged:
              n.id === detail.panelId ? false : (n.data as { unplugged?: boolean }).unplugged,
          },
        })),
      );
      requestAnimationFrame(() => applyConsoleLayoutRef.current());
    };
    window.addEventListener('studio-jump-beat', onJump);
    return () => window.removeEventListener('studio-jump-beat', onJump);
  }, [consoleMode, setNodes, applyConsoleLayoutRef]);

  // Readiness chips + launch panel deep-links: reveal, select, and focus a
  // prep card by kind. The docked grid always fits the viewport, so "pan to"
  // means un-mute / un-collapse + select + move keyboard focus.
  useEffect(() => {
    if (!consoleMode) return;
    const onFocusPrep = (ev: Event) => {
      const kind = (ev as CustomEvent<{ kind?: string }>).detail?.kind;
      if (!kind) return;
      // Deep links (readiness gaps, JD autofill) must land on a visible card —
      // hop to the lane that contains it when a focused lane hides it.
      if (prepModeRef.current && getStudioState(runtime).prepFocus !== 'all') {
        const lane = prepFocusLaneFor(kind);
        if (lane && lane !== getStudioState(runtime).prepFocus) setPrepFocus(lane, runtime);
      }
      // A merged section (loop, questions, room access) lives inside its host
      // card: reveal that card, then focus the section inside it.
      const card = prepCardKind(kind);
      setNodes((nds) =>
        nds.map((n) => {
          const nodeKind = (n.data as { kind?: string }).kind;
          if (nodeKind !== card) return { ...n, selected: false };
          return {
            ...n,
            selected: true,
            data: { ...n.data, unplugged: false, collapsed: false },
          };
        }),
      );
      requestAnimationFrame(() => {
        applyConsoleLayoutRef.current();
        requestAnimationFrame(() => focusPrepSection(kind));
      });
    };
    window.addEventListener('studio-focus-prep', onFocusPrep);
    return () => window.removeEventListener('studio-focus-prep', onFocusPrep);
  }, [consoleMode, setNodes, prepModeRef, applyConsoleLayoutRef, runtime]);

  // Reset / Tidy from the layout menu: forget every drag-reorder so the grid
  // returns to its clean template order, then re-tile (optionally to a preset).
  useEffect(() => {
    if (!consoleMode) return;
    const onReset = (ev: Event) => {
      const preset = (ev as CustomEvent<{ preset?: ConsolePreset }>).detail?.preset;
      setNodes((nds) =>
        nds.map((n) => {
          if (
            n.data.dockOrder == null &&
            n.data.dockPreset == null &&
            n.data.dockWith == null &&
            n.data.dockSpan == null
          ) {
            return n;
          }
          const data = { ...n.data };
          delete (data as Record<string, unknown>).dockOrder;
          delete (data as Record<string, unknown>).dockPreset;
          delete (data as Record<string, unknown>).dockWith;
          delete (data as Record<string, unknown>).dockSpan;
          delete (data as Record<string, unknown>).dockSpanPreset;
          return { ...n, data };
        }),
      );
      requestAnimationFrame(() => applyConsoleLayoutRef.current(preset));
    };
    window.addEventListener('studio-reset-arrangement', onReset);
    return () => window.removeEventListener('studio-reset-arrangement', onReset);
  }, [consoleMode, setNodes, applyConsoleLayoutRef]);

  // JD autofill: paste a job post anywhere in prep (outside an input) and the
  // Brief card fills itself, flagged for review; suggestions land in Questions.
  useEffect(() => {
    if (!prepMode || candidateView) return;
    const onPaste = (event: ClipboardEvent) => {
      if (isEditableTarget(event.target)) return;
      const text = event.clipboardData?.getData('text/plain') ?? '';
      if (!looksLikeJobText(text)) return;
      event.preventDefault();
      autofillPrepFromJobText(text, runtime);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [prepMode, candidateView, runtime]);

  // Re-dock the console grid when the canvas band or window size changes.
  // Reads the freshest layout fn through a ref so the observer never re-registers
  // (a re-register would swallow the next resize as its "initial" callback).
  useEffect(() => {
    if (!consoleMode || !canModifyCanvas) return;
    const el = wrapperRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let raf = 0;
    let last = { w: 0, h: 0 };
    const ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (!r) return;
      if (Math.abs(r.width - last.w) < 1 && Math.abs(r.height - last.h) < 1) return;
      last = { w: r.width, h: r.height };
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => applyConsoleLayoutRef.current(undefined, false));
    });
    ro.observe(el);
    // Belt-and-braces: some embedded webviews never deliver RO callbacks, so a
    // plain window resize listener covers viewport changes there.
    const onWinResize = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => applyConsoleLayoutRef.current(undefined, false));
    };
    window.addEventListener('resize', onWinResize);
    // The pinned dock reserves a strip at the bottom without resizing the band.
    window.addEventListener('studio-redock', onWinResize);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', onWinResize);
      window.removeEventListener('studio-redock', onWinResize);
      cancelAnimationFrame(raf);
    };
  }, [consoleMode, canModifyCanvas, wrapperRef, applyConsoleLayoutRef]);

  // Narrow viewports (and heavy browser zoom) get the linear setup list —
  // docked prep tiles are hopeless below ~860px of effective width.
  const narrowViewport = useViewportBelow(860);
  // The right/bottom docks are desktop host chrome — below ~860px they crowd out
  // the canvas, so we hide them (the console falls back to the linear prep list).
  const docksVisible = consoleMode && !candidateView && !lock;

  // Dropping a job post (dragged text or a text file) onto the prep board
  // autofills the Brief card. Capture phase so panel-DnD never sees it.
  const onPrepDropCapture = useCallback(
    (event: React.DragEvent) => {
      if (!prepModeRef.current) return;
      const dt = event.dataTransfer;
      const inlineText = dt.getData('text/plain');
      const textFile = [...(dt.files ?? [])].find(
        (file) => file.type.startsWith('text/') || /\.(txt|md|markdown)$/i.test(file.name),
      );
      if (!inlineText && !textFile) return;
      const inlineUsable = !!inlineText.trim() && looksLikeJobText(inlineText);
      // Prefer a real JD file over empty/non-JD text/plain that browsers often attach.
      if (!inlineUsable && !textFile) return;
      event.preventDefault();
      event.stopPropagation();
      const finish = (text: string) => {
        if (looksLikeJobText(text)) autofillPrepFromJobText(text, runtime);
      };
      if (inlineUsable) finish(inlineText);
      else if (textFile) {
        void textFile
          .text()
          .then(finish)
          .catch((error: unknown) => {
            if (import.meta.env.DEV)
              console.warn('[canvas] failed to read dropped text file', error);
          });
      }
    },
    [prepModeRef, runtime],
  );

  return {
    narrowViewport,
    docksVisible,
    onPrepDropCapture,
  };
}
