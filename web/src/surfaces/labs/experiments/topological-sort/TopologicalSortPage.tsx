import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from '@xyflow/react';
import { FocusIcon, NetworkIcon } from 'lucide-react';
import { useWindowMetrics } from '../useWindowMetrics';
import { useStepPlayer } from '@/lib/canvas/useStepPlayer';
import { ExperimentsChromeStrip } from '../ExperimentsChromeStrip';
import {
  SORT_NODES,
  buildKahnTimeline,
  getSortEdges,
  type SortTieBreak,
} from './topologicalSortData';
import { type SortPanelKind, readSurfaceMetrics } from './topologicalSortTypes';
import {
  NODE_TYPES,
  EDGE_TYPES,
  buildPanelNodes,
  buildPanelEdges,
  SortTransport,
} from './TopologicalSortGraphNodes';
import '../experiments-chrome.css';
import './TopologicalSortPage.css';

type TopologicalSortFlowProps = {
  onBack: () => void;
};

function TopologicalSortFlow({ onBack }: TopologicalSortFlowProps) {
  const surface = useWindowMetrics(readSurfaceMetrics);
  const { fitView } = useReactFlow();
  const [tieBreak, setTieBreak] = useState<SortTieBreak>('alphabetical');
  const [cycleEnabled, setCycleEnabled] = useState(false);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [snapped, setSnapped] = useState(false);
  const timeline = useMemo(
    () => buildKahnTimeline(SORT_NODES, getSortEdges(cycleEnabled), tieBreak),
    [cycleEnabled, tieBreak],
  );
  const lastStep = timeline.length - 1;
  const frame = timeline[Math.min(step, lastStep)] ?? timeline[0];
  const playerTick = useStepPlayer(timeline.length, { intervalMs: 1750, playing });
  const lastTickRef = useRef(playerTick);
  const snapTimerRef = useRef<number | null>(null);

  const releasePanels = useCallback(() => {
    if (snapTimerRef.current !== null) window.clearTimeout(snapTimerRef.current);
    snapTimerRef.current = null;
    setSnapped(false);
  }, []);

  const pulsePanels = useCallback(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      releasePanels();
      return;
    }
    if (snapTimerRef.current !== null) window.clearTimeout(snapTimerRef.current);
    setSnapped(true);
    snapTimerRef.current = window.setTimeout(() => {
      snapTimerRef.current = null;
      setSnapped(false);
    }, 1100);
  }, [releasePanels]);

  useEffect(
    () => () => {
      if (snapTimerRef.current !== null) window.clearTimeout(snapTimerRef.current);
    },
    [],
  );

  useEffect(() => {
    if (lastTickRef.current === playerTick) return;
    lastTickRef.current = playerTick;
    if (!playing) return;
    pulsePanels();
    // The stop is decided here rather than inside the `setStep` updater: React may
    // run an updater more than once or discard the call, so it is not a supported
    // place for a side effect like pausing playback.
    const next = Math.min(lastStep, step + 1);
    setStep(next);
    if (next === lastStep) setPlaying(false);
  }, [lastStep, playerTick, playing, pulsePanels, step]);

  const focusPanel = useCallback(
    (id: SortPanelKind) => {
      void fitView({
        nodes: [{ id }],
        padding: surface.compact ? 0.06 : 0.12,
        minZoom: 0.35,
        maxZoom: surface.compact ? 0.98 : 1.08,
        duration: 480,
      });
    },
    [fitView, surface.compact],
  );

  useEffect(() => {
    const request = window.requestAnimationFrame(() => {
      if (surface.compact) focusPanel('dag');
      else void fitView({ padding: 0.055, minZoom: 0.32, maxZoom: 0.68, duration: 0 });
    });
    return () => window.cancelAnimationFrame(request);
  }, [fitView, focusPanel, surface.compact]);

  const resetForMode = useCallback(
    (nextTie: SortTieBreak) => {
      setPlaying(false);
      releasePanels();
      setTieBreak(nextTie);
      setStep(0);
    },
    [releasePanels],
  );

  const toggleCycle = useCallback(() => {
    setPlaying(false);
    releasePanels();
    setCycleEnabled((enabled) => !enabled);
    setStep(0);
  }, [releasePanels]);

  const play = useCallback(() => {
    if (playing) {
      setPlaying(false);
      releasePanels();
      return;
    }
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      releasePanels();
      setStep(lastStep);
      return;
    }
    setStep(step >= lastStep ? 0 : Math.min(lastStep, step + 1));
    pulsePanels();
    setPlaying(true);
  }, [lastStep, playing, pulsePanels, releasePanels, step]);

  const previous = useCallback(() => {
    setPlaying(false);
    pulsePanels();
    setStep((current) => Math.max(0, current - 1));
  }, [pulsePanels]);

  const next = useCallback(() => {
    setPlaying(false);
    pulsePanels();
    setStep((current) => Math.min(lastStep, current + 1));
  }, [lastStep, pulsePanels]);

  const reset = useCallback(() => {
    setPlaying(false);
    releasePanels();
    setStep(0);
  }, [releasePanels]);

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      const target = event.target as HTMLElement;
      if (target.closest('button, input, textarea, select')) return;
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        next();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        previous();
      } else if (event.key === ' ') {
        event.preventDefault();
        play();
      }
    },
    [next, play, previous],
  );

  // Stable node/edge arrays: rebuilt only when the frame or layout changes, not on
  // every render, so React Flow does not diff (and re-render) all four panels.
  const nodes = useMemo(
    () => (frame ? buildPanelNodes(surface, frame, tieBreak, cycleEnabled, snapped) : []),
    [surface, frame, tieBreak, cycleEnabled, snapped],
  );
  const edges = useMemo(
    () => (frame ? buildPanelEdges(surface.compact, frame, snapped) : []),
    [surface.compact, frame, snapped],
  );

  if (!frame) return null;

  return (
    <div
      className="topological-sort-page"
      data-testid="topological-sort-page"
      tabIndex={0}
      onKeyDown={onKeyDown}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        panOnScroll
        panOnDrag
        zoomOnScroll={false}
        zoomOnPinch
        minZoom={0.25}
        maxZoom={1.25}
        proOptions={{ hideAttribution: true }}
        aria-label="Topological sort canvas of connected algorithm canvases"
      >
        <Background variant={BackgroundVariant.Dots} gap={24} size={1.05} />
        <Panel position="top-left" className="nodrag">
          <ExperimentsChromeStrip
            onBack={onBack}
            backLabel="Back to experiment projects"
            meta="Experiment Project · 05"
            title="Topological Sort Studio"
            spine={(
              [
                ['dag', 'DAG'],
                ['ledger', 'In-degree'],
                ['frontier', 'Ready queue'],
                ['order', 'Order'],
              ] as const
            ).map(([id, label]) => ({ id, label, onClick: () => focusPanel(id) }))}
            trailing={
              <span>
                <NetworkIcon size={11} /> Kahn · O(V+E)
              </span>
            }
          />
        </Panel>
        <Panel position="top-center" className="nodrag topological-sort-page__mobile-nav-panel">
          <nav className="sort-mobile-nav" aria-label="Focus an algorithm canvas">
            {(
              [
                ['dag', 'DAG'],
                ['ledger', 'Degrees'],
                ['frontier', 'Queue'],
                ['order', 'Order'],
              ] as const
            ).map(([id, label], index) => (
              <button tabIndex={0} key={id} type="button" onClick={() => focusPanel(id)}>
                <span>{String(index + 1).padStart(2, '0')}</span> {label}
              </button>
            ))}
          </nav>
        </Panel>
        <Panel position="bottom-center" className="nodrag topological-sort-page__transport-panel">
          <SortTransport
            step={step}
            stepCount={timeline.length}
            playing={playing}
            tieBreak={tieBreak}
            cycleEnabled={cycleEnabled}
            onPrevious={previous}
            onPlay={play}
            onNext={next}
            onReset={reset}
            onTieBreak={resetForMode}
            onCycle={toggleCycle}
          />
        </Panel>
        <Panel position="bottom-left" className="nodrag topological-sort-page__hint">
          <span className="experiments-chrome-caption">
            <FocusIcon size={12} /> ← → step · Space plays · scroll or drag to explore
          </span>
        </Panel>
        <Controls position="bottom-right" showInteractive={false} />
      </ReactFlow>
    </div>
  );
}

type TopologicalSortPageProps = {
  onBack: () => void;
};

export function TopologicalSortPage(props: TopologicalSortPageProps) {
  return (
    <ReactFlowProvider>
      <TopologicalSortFlow {...props} />
    </ReactFlowProvider>
  );
}
