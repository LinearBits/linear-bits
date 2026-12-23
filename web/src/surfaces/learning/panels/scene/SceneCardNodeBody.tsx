import { memo, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Building2Icon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  MapPinIcon,
  PlayIcon,
  RotateCcwIcon,
} from 'lucide-react';
import { palaceMemorySceneAssetPath } from '@/lib/memory/palaceMemorySceneAssets';
import { MEMORY_ROOM_SCENES, type MemoryRoomSceneDef } from '@/lib/memory/memoryRoomScenes';
import { useBoard } from '@/surfaces/collaboration/board';
import { cn } from '@/lib/utils/cn';
import type { PanelNodeBodyProps } from '@/core/panelNodeBodyTypes';
import { PanelNodeHeader } from '../PanelNodeHeader';
import { useNodeDataChoice } from '../shared/useNodeDataChoice';
import { useCanModifyCanvas } from '@/lib/canvas/canvasActions';
import { usePageVisible } from '@/lib/utils/useVisibility';
import {
  SCENE_LOCUS_SCRUB_EVENT,
  sceneScrubTargets,
  type SceneLocusScrubDetail,
} from './sceneAnimationLinks';
import { DEFAULT_LOCI, SceneRadarSvg } from './SceneRadarSvg';

const DEFAULT_FALLBACK_SCENE: MemoryRoomSceneDef = {
  id: 'two-pointers',
  kind: 'technique',
  folder: 'algorithms-house',
  name: 'Two Pointers Hall',
  blurb: 'Two walkers start at opposite ends and close on the answer.',
};

const SCENE_BY_ID = new Map<string, MemoryRoomSceneDef>(MEMORY_ROOM_SCENES.map((s) => [s.id, s]));

export interface SceneCardNodeBodyProps extends Partial<
  Pick<PanelNodeBodyProps, 'id' | 'data' | 'headerProps'>
> {
  sceneId?: string;
}

export const SceneCardNodeBody = memo(function SceneCardNodeBody({
  id = 'scene-card',
  data = { kind: 'scene-card', title: 'Memory Scene', collapsed: false },
  headerProps,
  sceneId,
}: SceneCardNodeBodyProps) {
  const board = useBoard();
  const setNodes = board?.setNodes;
  // A read-only seat sees the pick but cannot change it for the room.
  const canModifyCanvas = useCanModifyCanvas();
  const [activeLocusIndex, setActiveLocusIndex] = useState(0);
  const [isWalking, setIsWalking] = useState(false);
  const [selectedSceneId, setSelectedSceneId] = useNodeDataChoice(
    sceneId ?? (data?.sceneId as string | undefined),
    'two-pointers',
    () => {
      setActiveLocusIndex(0);
      setIsWalking(false);
    },
  );
  const [viewMode, setViewMode] = useState<'chamber' | 'radar'>('chamber');
  // Per-instance SVG ids: two radar cards on one board must not share defs.
  const svgId = useId().replace(/:/g, '');

  const sceneDef = useMemo<MemoryRoomSceneDef>(
    () => SCENE_BY_ID.get(selectedSceneId) ?? MEMORY_ROOM_SCENES[0] ?? DEFAULT_FALLBACK_SCENE,
    [selectedSceneId],
  );

  const artUrl = palaceMemorySceneAssetPath(sceneDef.id);

  const onSelectScene = useCallback(
    (newId: string) => {
      setSelectedSceneId(newId);
      setActiveLocusIndex(0);
      setIsWalking(false);
      setNodes?.((current) =>
        current.map((node) => {
          if (node.id === id) {
            const hit = SCENE_BY_ID.get(newId);
            return {
              ...node,
              data: {
                ...node.data,
                sceneId: newId,
                title: hit?.name ?? node.data.title,
              },
            };
          }
          return node;
        }),
      );
    },
    [id, setNodes, setSelectedSceneId],
  );

  // Auto-walk stepper effect. Each step re-renders the card and broadcasts a
  // scrub that every following Animation card replays, so a walk left running
  // in a background tab stepped (and drove those players) unseen, forever.
  const pageVisible = usePageVisible();
  useEffect(() => {
    if (!isWalking || !pageVisible) return;
    const interval = window.setInterval(() => {
      setActiveLocusIndex((curr) => (curr + 1) % DEFAULT_LOCI.length);
    }, 2800);
    return () => window.clearInterval(interval);
  }, [isWalking, pageVisible]);

  const isInitialMount = useRef(true);

  // Cross-talk: notify this scene's own Animation cards when walking/clicking
  // loci. The board is read at dispatch time (not subscribed to): a step names
  // the cards it drives, so two scene/animation pairs no longer drive each other.
  const boardRef = useRef(board);
  boardRef.current = board;
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    const current = boardRef.current;
    const nodes = current?.getNodes?.();
    const edges = current?.getEdges?.();
    const targetIds = nodes && edges ? sceneScrubTargets(id, nodes, edges) : null;
    const detail: SceneLocusScrubDetail = {
      sceneId: selectedSceneId,
      locusIndex: activeLocusIndex,
      totalLoci: DEFAULT_LOCI.length,
      sourceId: id,
      ...(targetIds ? { targetIds } : {}),
    };
    window.dispatchEvent(new CustomEvent(SCENE_LOCUS_SCRUB_EVENT, { detail }));
  }, [id, selectedSceneId, activeLocusIndex]);

  const activeLocus = DEFAULT_LOCI[activeLocusIndex] ?? DEFAULT_LOCI[0]!;

  return (
    <div className="scene-card-node flex h-full min-h-0 w-full flex-col overflow-hidden bg-panel text-ink">
      {headerProps ? (
        <PanelNodeHeader
          {...headerProps}
          inlineToolbar={
            <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">
              <div className="relative flex items-center">
                <select
                  value={selectedSceneId}
                  onChange={(e) => onSelectScene(e.target.value)}
                  disabled={!canModifyCanvas}
                  className="nodrag h-6 appearance-none rounded border border-edge bg-panel2 px-2 pr-6 text-xs font-medium text-ink outline-none transition hover:border-accent focus:border-accent"
                  aria-label="Select Memory Room"
                >
                  {MEMORY_ROOM_SCENES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <ChevronDownIcon className="pointer-events-none absolute right-1.5 h-3 w-3 text-ink3" />
              </div>
              <span className="rounded-full bg-accent/15 px-2 py-0.5 text-2xs font-semibold text-accent capitalize">
                {sceneDef.folder.replace('-', ' ')}
              </span>
            </div>
          }
        />
      ) : (
        <div className="flex items-center justify-between border-b border-edge bg-panel2/60 px-3 py-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-ink">Memory Scene</span>
            <div className="relative flex items-center">
              <select
                value={selectedSceneId}
                onChange={(e) => onSelectScene(e.target.value)}
                disabled={!canModifyCanvas}
                className="nodrag h-6 appearance-none rounded border border-edge bg-panel2 px-2 pr-6 text-xs font-medium text-ink outline-none transition hover:border-accent focus:border-accent"
                aria-label="Select Memory Room"
              >
                {MEMORY_ROOM_SCENES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <ChevronDownIcon className="pointer-events-none absolute right-1.5 h-3 w-3 text-ink3" />
            </div>
          </div>
          <span className="rounded-full bg-accent/15 px-2 py-0.5 text-2xs font-semibold text-accent capitalize">
            {sceneDef.folder.replace('-', ' ')}
          </span>
        </div>
      )}

      {/* Studio Telemetry & Narrative Subheader */}
      <div className="nodrag flex flex-wrap items-center justify-between gap-2 border-b border-edge/60 bg-panel2/50 px-3 py-2 text-xs">
        <div className="flex min-w-0 items-center gap-2">
          {/* Studio HUD pill */}
          <div className="flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 font-mono text-2xs font-bold text-indigo-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>RADAR LOCI</span>
          </div>
          <p className="line-clamp-1 truncate text-ink2 text-xs italic">
            &ldquo;{sceneDef.blurb}&rdquo;
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Mode Switcher: Chamber Photo vs Radar Blueprint */}
          <div className="flex items-center rounded-lg border border-edge bg-panel p-0.5 text-2xs font-semibold">
            <button
              tabIndex={0}
              type="button"
              onClick={() => setViewMode('chamber')}
              aria-pressed={viewMode === 'chamber'}
              className={cn(
                'rounded px-2 py-0.5 transition',
                viewMode === 'chamber'
                  ? 'bg-accent text-accent-contrast shadow-xs'
                  : 'text-ink3 hover:text-ink',
              )}
            >
              Chamber
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={() => setViewMode('radar')}
              aria-pressed={viewMode === 'radar'}
              className={cn(
                'rounded px-2 py-0.5 transition flex items-center gap-1',
                viewMode === 'radar'
                  ? 'bg-accent text-accent-contrast shadow-xs'
                  : 'text-ink3 hover:text-ink',
              )}
            >
              <svg className="h-2.5 w-2.5" viewBox="0 0 16 16" fill="none">
                <circle
                  cx="8"
                  cy="8"
                  r="7"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeDasharray="2 2"
                />
                <circle cx="8" cy="8" r="3" stroke="currentColor" strokeWidth="1.5" />
              </svg>
              <span>Radar</span>
            </button>
          </div>

          <button
            tabIndex={0}
            type="button"
            onClick={() => setIsWalking((w) => !w)}
            aria-pressed={isWalking}
            className={cn(
              'flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition shadow-xs',
              isWalking
                ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white animate-pulse'
                : 'border border-edge bg-panel2 text-ink2 hover:text-ink hover:border-accent',
            )}
            title="Automated walkthrough across memory loci"
          >
            {isWalking ? (
              <RotateCcwIcon size={11} className="animate-spin" />
            ) : (
              <PlayIcon size={11} fill="currentColor" />
            )}
            <span>{isWalking ? 'Walking…' : 'Walk Loci'}</span>
          </button>
        </div>
      </div>

      {/* Visual Room Scene Viewport */}
      <div className="nodrag relative flex-1 min-h-[190px] overflow-hidden bg-gradient-to-b from-[#070b14] via-[#0d1527] to-[#080d1a]">
        {/* Radar Blueprint Schematic SVG View */}
        {viewMode === 'radar' ? (
          <SceneRadarSvg svgId={svgId} activeLocus={activeLocus} />
        ) : (
          /* Chamber Art Rendering */
          <>
            {artUrl ? (
              <img
                src={artUrl}
                alt={sceneDef.name}
                className="h-full w-full object-cover object-center opacity-85 transition-opacity duration-300"
                loading="lazy"
              />
            ) : (
              <div className="grid h-full place-items-center text-ink3 text-xs">
                <Building2Icon className="mb-2 h-10 w-10 text-accent/50" />
                <span>Memory Chamber Visualization</span>
              </div>
            )}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-panel via-transparent to-black/30" />
          </>
        )}

        {/* Dynamic Studio Vector Path connecting loci on top of canvas */}
        <svg className="pointer-events-none absolute inset-0 h-full w-full">
          <polyline
            points={DEFAULT_LOCI.map((l) => `${l.xPct}%,${l.yPct}%`).join(' ')}
            fill="none"
            stroke="rgba(255, 255, 255, 0.25)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
        </svg>

        {/* Interactive Loci Hotspot Markers */}
        {DEFAULT_LOCI.map((locus, idx) => {
          const isActive = idx === activeLocusIndex;
          return (
            <button
              tabIndex={0}
              key={locus.id}
              type="button"
              onClick={() => {
                setIsWalking(false);
                setActiveLocusIndex(idx);
              }}
              style={{ left: `${locus.xPct}%`, top: `${locus.yPct}%` }}
              className={cn(
                'absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center rounded-full font-mono text-xs font-bold shadow-xl transition-all duration-200 hover:scale-110 focus:outline-none',
                isActive
                  ? 'h-8 w-8 ring-4 ring-indigo-500/50 bg-gradient-to-tr from-indigo-500 to-purple-500 text-white scale-110 z-10 shadow-indigo-500/40'
                  : 'h-6 w-6 border border-white/50 bg-slate-900/80 text-white backdrop-blur-md hover:border-accent hover:text-accent',
              )}
              title={`${locus.label}: ${locus.rule}`}
              aria-label={`Locus ${locus.id}: ${locus.label}`}
            >
              {locus.id}
            </button>
          );
        })}

        {/* Telemetry Corner Readout HUD */}
        <div className="pointer-events-none absolute bottom-2 left-3 flex items-center gap-2 rounded-md bg-black/60 px-2 py-0.5 text-2xs font-mono text-slate-300 backdrop-blur-md border border-white/10">
          <span className="text-indigo-400 font-bold">LOC-{activeLocus.id}</span>
          <span className="text-slate-500">|</span>
          <span>
            {activeLocus.xPct}%X {activeLocus.yPct}%Y
          </span>
          <span className="text-slate-500">|</span>
          <span className="text-emerald-400 font-bold">99.4% RETENTION</span>
        </div>
      </div>

      {/* Quick Loci Segment Pill Selector */}
      <div className="nodrag flex items-center gap-1.5 border-t border-edge/60 bg-panel2/30 px-3 py-1.5 overflow-x-auto">
        <span className="text-2xs font-bold uppercase tracking-wider text-ink3 shrink-0">
          Loci:
        </span>
        {DEFAULT_LOCI.map((l, idx) => {
          const isActive = idx === activeLocusIndex;
          return (
            <button
              tabIndex={0}
              key={l.id}
              type="button"
              onClick={() => {
                setIsWalking(false);
                setActiveLocusIndex(idx);
              }}
              title={l.label}
              aria-label={`Jump to Locus ${l.id}`}
              className={cn(
                'flex items-center gap-1 rounded-md px-2.5 py-0.5 text-xs font-medium transition whitespace-nowrap',
                isActive
                  ? 'bg-accent/20 text-accent font-semibold border border-accent/40 shadow-xs'
                  : 'text-ink3 hover:text-ink hover:bg-panel2',
              )}
            >
              <span className="font-mono text-2xs font-bold">#{l.id}</span>
              <span className="text-2xs">Zone</span>
            </button>
          );
        })}
      </div>

      {/* Active Locus Focus Card */}
      <div className="nodrag border-t border-edge bg-panel2/70 p-3 text-xs space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-5 w-5 items-center justify-center rounded-md bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
              <MapPinIcon size={12} />
            </div>
            <span className="font-bold text-ink">
              Locus {activeLocus.id}: {activeLocus.label}
            </span>
          </div>
          <div className="flex items-center gap-1 text-ink3">
            <button
              tabIndex={0}
              type="button"
              onClick={() => {
                setIsWalking(false);
                setActiveLocusIndex((i) => (i - 1 + DEFAULT_LOCI.length) % DEFAULT_LOCI.length);
              }}
              className="rounded-md p-1 hover:bg-panel hover:text-ink transition border border-transparent hover:border-edge"
              aria-label="Previous locus"
            >
              <ChevronLeftIcon size={14} />
            </button>
            <span className="font-mono text-2xs px-1 font-semibold text-ink">
              {activeLocusIndex + 1}/{DEFAULT_LOCI.length}
            </span>
            <button
              tabIndex={0}
              type="button"
              onClick={() => {
                setIsWalking(false);
                setActiveLocusIndex((i) => (i + 1) % DEFAULT_LOCI.length);
              }}
              className="rounded-md p-1 hover:bg-panel hover:text-ink transition border border-transparent hover:border-edge"
              aria-label="Next locus"
            >
              <ChevronRightIcon size={14} />
            </button>
          </div>
        </div>

        <p className="text-ink2 leading-relaxed text-xs bg-panel/40 p-2 rounded-lg border border-edge/50">
          {activeLocus.mnemonic}
        </p>

        <div className="flex items-center gap-2 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1.5 text-xs font-mono text-indigo-300 shadow-inner">
          <span className="text-indigo-400 font-sans font-bold text-2xs uppercase tracking-wider shrink-0">
            Rule:
          </span>
          <span className="truncate">{activeLocus.rule}</span>
        </div>
      </div>
    </div>
  );
});
