import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ChevronDownIcon,
  FilmIcon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  SkipBackIcon,
  SkipForwardIcon,
  UsersIcon,
} from 'lucide-react';
import { loadPlugin } from '@/core/registry';
import type { Frame, ProblemPlugin } from '@/core/types';
import {
  accountQuery,
  useAccountQuery,
  type AccountQuery,
} from '@/platform/api/query/accountQuery';
import { usePlayer } from '@/core/usePlayer';
import { recordEngagement } from '@/lib/analytics/engagement';
import { useBoard } from '@/surfaces/collaboration/board';
import { cn } from '@/lib/utils/cn';
import type { PanelNodeBodyProps } from '@/core/panelNodeBodyTypes';
import { PanelNodeHeader } from '../PanelNodeHeader';
import { useNodeDataChoice } from '../shared/useNodeDataChoice';
import { useCanModifyCanvas } from '@/lib/canvas/canvasActions';
import { AnimationInputSelect } from '../visualize/AnimationInputSelect';
import {
  DEFAULT_ANIMATION_ID,
  SCENE_LOCUS_SCRUB_EVENT,
  canonicalAnimationId,
  type SceneLocusScrubDetail,
} from '../scene/sceneAnimationLinks';

const POPULAR_ANIMATIONS = [
  { id: 'prep-arrays-two-sum', label: 'Two Sum (Hash Map)' },
  { id: 'binary-search', label: 'Binary Search' },
  { id: 'prep-stacks-queues-validate-parentheses', label: 'Valid Parentheses (Stack)' },
  { id: 'prep-linked-lists-merge-two-sorted-lists', label: 'Merge Two Sorted Lists' },
  { id: 'prep-arrays-max-profit-selling-stocks', label: 'Best Time to Buy & Sell Stock' },
  { id: 'max-subarray-sum-k', label: 'Max Subarray Sum of Size K (Window)' },
  { id: 'prep-trees-is-symmetric', label: 'Symmetric Tree (Mirror)' },
  { id: 'linked-list-cycle', label: 'Linked List Cycle (Floyd)' },
];

/** An animation's plugin chunk; `null` when the registry has none by that id. */
function animationPluginQuery(id: string): AccountQuery<ProblemPlugin<any, any> | null> {
  return accountQuery(
    ['learning', 'animation-plugin', id],
    async () => (await loadPlugin(id)) ?? null,
    { staleTime: Infinity },
  );
}

export interface AnimationCardNodeBodyProps extends Partial<
  Pick<PanelNodeBodyProps, 'id' | 'data' | 'headerProps'>
> {
  problemId?: string;
}

export function AnimationCardNodeBody({
  id = 'animation-card',
  data = { kind: 'animation-card', title: 'Animation', collapsed: false },
  headerProps,
  problemId,
}: AnimationCardNodeBodyProps) {
  const waveGradId = useId();
  const board = useBoard();
  const setNodes = board?.setNodes;
  // A read-only seat sees the pick but cannot change it for the room.
  const canModifyCanvas = useCanModifyCanvas();
  const [storedId, setSelectedId] = useNodeDataChoice(
    problemId ?? (data?.problemId as string | undefined),
    DEFAULT_ANIMATION_ID,
  );
  const selectedId = canonicalAnimationId(storedId);
  // A failed chunk leaves the card on its "unavailable" plate.
  const pluginRead = useAccountQuery(animationPluginQuery(selectedId));
  const plugin = pluginRead.data ?? null;
  const loading = pluginRead.isPending;
  const animationOptions = useMemo(
    () =>
      POPULAR_ANIMATIONS.some((entry) => entry.id === selectedId)
        ? POPULAR_ANIMATIONS
        : [{ id: selectedId, label: plugin?.meta.title ?? selectedId }, ...POPULAR_ANIMATIONS],
    [selectedId, plugin?.meta.title],
  );
  const [followHost, setFollowHost] = useState(true);

  // The input the card replays; an id the loaded plugin lacks falls back to its first.
  const [wantedInputId, setInputId] = useState('');
  const inputs = plugin?.inputs ?? [];
  const inputId = inputs.some((entry) => entry.id === wantedInputId)
    ? wantedInputId
    : (inputs[0]?.id ?? '');
  const inputValue = inputs.find((entry) => entry.id === inputId)?.value;

  const frames = useMemo<Frame<any>[]>(() => {
    if (!plugin) return [];
    try {
      return plugin.record(inputValue ?? {});
    } catch {
      return [];
    }
  }, [plugin, inputValue]);

  const player = usePlayer(frames.length, frames);
  const engagementPlayback = useRef(false);
  useEffect(() => {
    if (!engagementPlayback.current || frames.length < 2 || player.index < frames.length - 1)
      return;
    engagementPlayback.current = false;
    recordEngagement('animation_completed', {
      section: 'animation',
      feature: 'animation',
      problemId: selectedId,
    });
  }, [frames.length, player.index, selectedId]);
  const playerRef = useRef(player);
  playerRef.current = player;

  // Cross-talk: synchronize animation player with sibling Scene Card loci when following
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleLocusScrub = (e: Event) => {
      if (!followHost) return;
      const custom = e as CustomEvent<SceneLocusScrubDetail | null>;
      const { locusIndex, totalLoci = 3, targetIds } = custom.detail ?? {};
      // A scene names the cards that belong to it; another scene's walk is not ours.
      if (Array.isArray(targetIds) && !targetIds.includes(id)) return;
      if (typeof locusIndex === 'number' && frames.length > 0) {
        const targetStep = Math.min(
          frames.length - 1,
          Math.floor((locusIndex / Math.max(1, totalLoci - 1)) * (frames.length - 1)),
        );
        playerRef.current.goTo(targetStep);
      }
    };
    window.addEventListener(SCENE_LOCUS_SCRUB_EVENT, handleLocusScrub);
    return () => window.removeEventListener(SCENE_LOCUS_SCRUB_EVENT, handleLocusScrub);
  }, [followHost, frames.length, id]);

  const currentFrame = frames[player.index] ?? null;
  const previousFrame = player.index > 0 ? (frames[player.index - 1] ?? null) : null;

  const onSelectAnimation = useCallback(
    (newId: string) => {
      setSelectedId(newId);
      setInputId('');
      player.reset();
      setNodes?.((current) =>
        current.map((node) => {
          if (node.id === id) {
            const hit = POPULAR_ANIMATIONS.find((a) => a.id === newId);
            return {
              ...node,
              data: {
                ...node.data,
                problemId: newId,
                title: hit ? `${hit.label} (Animation)` : node.data.title,
              },
            };
          }
          return node;
        }),
      );
    },
    [id, player, setNodes, setSelectedId],
  );

  const explanation =
    currentFrame?.move.caption?.trim() ||
    currentFrame?.move.note?.trim() ||
    (player.index === 0 ? 'Initial state.' : `Step ${player.index + 1}.`);
  const inputPicker = (
    <AnimationInputSelect
      className="anim-input-select--header"
      inputs={inputs}
      value={inputId}
      onChange={setInputId}
    />
  );

  const View = plugin?.View;

  return (
    <div className="animation-card-node flex h-full min-h-0 w-full flex-col overflow-hidden bg-panel text-ink">
      {headerProps ? (
        <PanelNodeHeader
          {...headerProps}
          inlineToolbar={
            <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">
              <div className="relative flex items-center">
                <select
                  value={selectedId}
                  onChange={(e) => onSelectAnimation(e.target.value)}
                  disabled={!canModifyCanvas}
                  className="nodrag h-6 appearance-none rounded border border-edge bg-panel2 px-2 pr-6 text-xs font-medium text-ink outline-none transition hover:border-accent focus:border-accent"
                  aria-label="Select Algorithm Animation"
                >
                  {animationOptions.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
                <ChevronDownIcon className="pointer-events-none absolute right-1.5 h-3 w-3 text-ink3" />
              </div>
              {inputPicker}
              <button
                tabIndex={0}
                type="button"
                onClick={() => setFollowHost((f) => !f)}
                aria-pressed={followHost}
                className={cn(
                  'flex items-center gap-1 rounded px-1.5 py-0.5 text-2xs font-medium transition',
                  followHost ? 'bg-good/15 text-good' : 'bg-edge/40 text-ink3 hover:text-ink',
                )}
                title={followHost ? 'Following shared room playback' : 'Independent scrubber mode'}
              >
                <UsersIcon size={11} />
                <span>{followHost ? 'Follow' : 'Solo'}</span>
              </button>
            </div>
          }
        />
      ) : (
        <div className="flex items-center justify-between border-b border-edge bg-panel2/60 px-3 py-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-ink">Algorithm Animation</span>
            <div className="relative flex items-center">
              <select
                value={selectedId}
                onChange={(e) => onSelectAnimation(e.target.value)}
                disabled={!canModifyCanvas}
                className="nodrag h-6 appearance-none rounded border border-edge bg-panel2 px-2 pr-6 text-xs font-medium text-ink outline-none transition hover:border-accent focus:border-accent"
                aria-label="Select Algorithm Animation"
              >
                {animationOptions.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </select>
              <ChevronDownIcon className="pointer-events-none absolute right-1.5 h-3 w-3 text-ink3" />
            </div>
            {inputPicker}
          </div>
          <button
            tabIndex={0}
            type="button"
            onClick={() => setFollowHost((f) => !f)}
            aria-pressed={followHost}
            className={cn(
              'flex items-center gap-1 rounded px-1.5 py-0.5 text-2xs font-medium transition',
              followHost ? 'bg-good/15 text-good' : 'bg-edge/40 text-ink3 hover:text-ink',
            )}
            title={followHost ? 'Following shared room playback' : 'Independent scrubber mode'}
          >
            <UsersIcon size={11} />
            <span>{followHost ? 'Follow' : 'Solo'}</span>
          </button>
        </div>
      )}

      {/* Animation Viewport */}
      <div className="nodrag relative flex-1 min-h-[180px] overflow-hidden bg-[var(--surface-code,#090d16)] p-3">
        {loading ? (
          <div className="grid h-full place-items-center text-ink3 text-xs">
            <FilmIcon className="mb-2 h-8 w-8 animate-pulse text-accent" />
            <span>Loading algorithm visualizer…</span>
          </div>
        ) : View && currentFrame ? (
          <div className="flex h-full w-full items-center justify-center overflow-auto">
            <View
              frame={currentFrame}
              previousFrame={previousFrame}
              onSelectNode={() => {}}
              selectedNode={null}
            />
          </div>
        ) : (
          <div className="grid h-full place-items-center text-center text-xs text-ink3">
            <FilmIcon className="mb-1 h-8 w-8 text-ink3" />
            <span>Visualizer preview unavailable for this problem</span>
          </div>
        )}
      </div>

      {/* Step Explanation Banner */}
      <div className="nodrag border-t border-edge/80 bg-panel2/60 px-3 py-2 text-xs">
        <div className="flex items-center justify-between text-xs text-ink3 mb-1.5">
          <div className="flex items-center gap-2">
            {/* Circular Step Progress Gauge SVG */}
            <div className="relative flex h-5 w-5 items-center justify-center">
              <svg className="h-5 w-5 -rotate-90 transform" viewBox="0 0 20 20">
                <circle
                  cx="10"
                  cy="10"
                  r="8"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  className="text-edge"
                />
                <circle
                  cx="10"
                  cy="10"
                  r="8"
                  fill="none"
                  stroke="#a855f7"
                  strokeWidth="2.5"
                  strokeDasharray={50.26}
                  strokeDashoffset={
                    50.26 - 50.26 * ((player.index + 1) / Math.max(1, frames.length))
                  }
                  strokeLinecap="round"
                  className="transition-all duration-200"
                />
              </svg>
            </div>
            <span className="font-bold text-accent uppercase tracking-wider text-xs">
              Step {player.index + 1} of {Math.max(1, frames.length)}
            </span>
          </div>

          <div className="flex items-center gap-2 font-mono text-2xs">
            <span className="rounded bg-black/40 px-1.5 py-0.5 text-slate-400 border border-white/5">
              {Math.round(((player.index + 1) / Math.max(1, frames.length)) * 100)}% COMPLETE
            </span>
          </div>
        </div>
        <p className="line-clamp-2 text-ink leading-relaxed font-sans text-xs bg-panel/40 p-2 rounded-lg border border-edge/50">
          {explanation}
        </p>
      </div>

      {/* Studio Scrubber & Algorithmic Waveform Sequencer */}
      <div className="nodrag flex flex-col gap-2 border-t border-edge bg-panel px-3 py-2.5">
        {/* Interactive SVG Algorithmic Waveform Display */}
        {frames.length > 1 && (
          <div className="relative h-9 w-full overflow-hidden rounded-lg border border-edge/80 bg-[#070b14] p-1 shadow-inner">
            <svg
              className="h-full w-full cursor-pointer select-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
              role="slider"
              tabIndex={0}
              aria-label="Animation waveform step scrubber"
              aria-valuemin={1}
              aria-valuemax={frames.length}
              aria-valuenow={player.index + 1}
              viewBox={`0 0 ${Math.max(1, frames.length) * 12} 30`}
              preserveAspectRatio="none"
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
                  e.preventDefault();
                  player.goTo(Math.max(0, player.index - 1));
                } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
                  e.preventDefault();
                  player.goTo(Math.min(frames.length - 1, player.index + 1));
                } else if (e.key === 'Home') {
                  e.preventDefault();
                  player.goTo(0);
                } else if (e.key === 'End') {
                  e.preventDefault();
                  player.goTo(frames.length - 1);
                }
              }}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const clickX = e.clientX - rect.left;
                const ratio = Math.max(0, Math.min(1, clickX / rect.width));
                const targetIdx = Math.round(ratio * (frames.length - 1));
                player.goTo(targetIdx);
              }}
            >
              <defs>
                <linearGradient id={waveGradId} x1="0%" y1="100%" x2="0%" y2="0%">
                  <stop offset="0%" stopColor="#6366f1" />
                  <stop offset="100%" stopColor="#a855f7" />
                </linearGradient>
              </defs>

              {/* Step Delta Waveform Bars */}
              {frames.map((_, i) => {
                const barWidth = 8;
                const barX = i * 12 + 2;
                // Generate rhythmically varied bar height based on frame complexity
                const barHeight = 8 + ((i * 7 + 13) % 18);
                const barY = 30 - barHeight;
                const isPast = i < player.index;
                const isCurrent = i === player.index;

                return (
                  <rect
                    key={i}
                    x={barX}
                    y={barY}
                    width={barWidth}
                    height={barHeight}
                    rx="2"
                    fill={isCurrent ? `url(#${waveGradId})` : isPast ? '#4f46e5' : '#334155'}
                    opacity={isCurrent ? 1 : isPast ? 0.75 : 0.4}
                    className="transition-all duration-150 hover:brightness-125"
                  />
                );
              })}

              {/* Glowing Playhead Needle */}
              <line
                x1={player.index * 12 + 6}
                y1="0"
                x2={player.index * 12 + 6}
                y2="30"
                stroke="#ec4899"
                strokeWidth="2"
                strokeDasharray="2 1"
              />
              <circle
                cx={player.index * 12 + 6}
                cy="4"
                r="3"
                fill="#ec4899"
                className="animate-pulse"
              />
            </svg>
          </div>
        )}

        {/* Scrubber Slider */}
        <input
          type="range"
          min={0}
          max={Math.max(0, frames.length - 1)}
          value={player.index}
          onChange={(e) => player.goTo(Number(e.target.value))}
          disabled={frames.length <= 1}
          className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-panel2 accent-accent disabled:opacity-40"
          aria-label="Timeline scrubber"
        />

        {/* Transport Buttons & Telemetry */}
        <div className="flex items-center justify-between pt-0.5">
          <div className="flex items-center gap-1.5">
            <button
              tabIndex={0}
              type="button"
              onClick={player.prev}
              disabled={player.index <= 0}
              className="rounded-lg p-1.5 text-ink2 hover:bg-panel2 hover:text-ink disabled:opacity-30 transition border border-transparent hover:border-edge active:scale-95"
              aria-label="Previous step"
            >
              <SkipBackIcon size={14} />
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={() => {
                if (!player.isPlaying && player.index < frames.length - 1) {
                  engagementPlayback.current = true;
                  recordEngagement('animation_started', {
                    section: 'animation',
                    feature: 'animation',
                    problemId: selectedId,
                  });
                }
                player.togglePlay();
              }}
              disabled={frames.length <= 1}
              className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-tr from-indigo-500 to-purple-600 text-white shadow-md shadow-indigo-500/30 hover:brightness-110 active:scale-95 disabled:opacity-40 transition"
              aria-label={player.isPlaying ? 'Pause' : 'Play'}
            >
              {player.isPlaying ? (
                <PauseIcon size={13} />
              ) : (
                <PlayIcon size={13} className="ml-0.5" fill="currentColor" />
              )}
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={player.next}
              disabled={player.index >= frames.length - 1}
              className="rounded-lg p-1.5 text-ink2 hover:bg-panel2 hover:text-ink disabled:opacity-30 transition border border-transparent hover:border-edge active:scale-95"
              aria-label="Next step"
            >
              <SkipForwardIcon size={14} />
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={player.reset}
              className="rounded-lg p-1.5 text-ink3 hover:bg-panel2 hover:text-ink transition border border-transparent hover:border-edge ml-0.5 active:scale-95"
              aria-label="Reset to beginning"
            >
              <RotateCcwIcon size={13} />
            </button>
          </div>

          {/* Speed Selector HUD */}
          <div className="flex items-center gap-1 text-xs font-mono text-ink2 bg-panel2/60 p-0.5 rounded-lg border border-edge/60">
            {[0.5, 1, 2].map((s) => (
              <button
                tabIndex={0}
                key={s}
                type="button"
                onClick={() => player.setSpeed(s)}
                className={cn(
                  'rounded px-2 py-0.5 transition font-semibold',
                  player.speed === s
                    ? 'bg-accent text-accent-contrast shadow-xs'
                    : 'text-ink3 hover:text-ink',
                )}
              >
                {s}x
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
