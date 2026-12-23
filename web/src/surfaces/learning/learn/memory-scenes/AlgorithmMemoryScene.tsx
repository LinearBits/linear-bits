import { memo, useId, type ReactNode } from 'react';
import type { Item } from '@/content/types';
import type { AlgorithmMemoryFamilyId } from './memoryHubTypes';
import {
  ALGORITHM_MEMORY_SCENE_META,
  ALGORITHM_MEMORY_SCRATCH_TARGETS,
  INK,
  PAPER,
  type AlgorithmMemoryPhase,
  type SceneProps,
} from './algorithmMemorySceneMeta';
import { ScratchFocus } from './algorithmMemoryScenePrimitives';
import {
  BacktrackingScene,
  BinarySearchScene,
  GraphScene,
  GreedyScene,
  SlidingWindowScene,
} from './algorithmMemorySceneFamiliesA';
import {
  IntervalsScene,
  MathScene,
  PrefixSumScene,
  SortingScene,
  StreamsScene,
} from './algorithmMemorySceneFamiliesB';

type AlgorithmMemorySceneProps = {
  item: Item;
  familyId: AlgorithmMemoryFamilyId;
  revealed?: boolean;
  phase?: AlgorithmMemoryPhase;
  guided?: boolean;
  decorative?: boolean;
  districtLabel?: string;
};

export { ALGORITHM_MEMORY_SCENE_META, ALGORITHM_MEMORY_SCRATCH_TARGETS };
export type { AlgorithmMemoryPhase };

const SCENES: Record<AlgorithmMemoryFamilyId, (props: SceneProps) => ReactNode> = {
  backtracking: BacktrackingScene,
  graphs: GraphScene,
  'binary-search': BinarySearchScene,
  greedy: GreedyScene,
  'sliding-window': SlidingWindowScene,
  sorting: SortingScene,
  intervals: IntervalsScene,
  'prefix-sum': PrefixSumScene,
  math: MathScene,
  'streams-io': StreamsScene,
};

function compactTitle(title: string) {
  return title.length > 34 ? `${title.slice(0, 31).trimEnd()}…` : title;
}

function AlgorithmMemorySceneBody({
  item,
  familyId,
  revealed = false,
  phase,
  guided = false,
  decorative = false,
  districtLabel,
}: AlgorithmMemorySceneProps) {
  const accessibleId = useId().replace(/:/g, '');
  const titleId = `${accessibleId}-title`;
  const descriptionId = `${accessibleId}-description`;
  const meta = ALGORITHM_MEMORY_SCENE_META[familyId];
  const Scene = SCENES[familyId];
  const resolvedPhase = phase ?? (revealed ? 'reveal' : 'spot');
  const isRevealed = resolvedPhase === 'reveal';
  const scratchTarget = ALGORITHM_MEMORY_SCRATCH_TARGETS[familyId];
  const phaseDescription =
    resolvedPhase === 'reveal'
      ? meta.reveal
      : resolvedPhase === 'predict'
        ? `${meta.cue} Predict the next move before revealing it.`
        : meta.cue;
  const description = [
    phaseDescription,
    districtLabel ? `District: ${districtLabel}.` : '',
    guided ? `Guided focus: ${scratchTarget.label} is circled.` : '',
  ]
    .filter(Boolean)
    .join(' ');
  const phaseTitle =
    resolvedPhase === 'reveal'
      ? 'memory revealed'
      : resolvedPhase === 'predict'
        ? 'predict the move'
        : 'spot the important part';

  return (
    <svg
      viewBox="0 0 640 240"
      width="100%"
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative ? true : undefined}
      aria-labelledby={decorative ? undefined : `${titleId} ${descriptionId}`}
      focusable="false"
      data-algorithm-memory-scene={familyId}
      data-scene-key={meta.key}
      data-problem-id={item.id}
      data-district-label={districtLabel}
      data-memory-phase={resolvedPhase}
      data-guided={guided ? 'true' : 'false'}
      style={{ display: 'block', height: 'auto', color: INK }}
    >
      {!decorative ? <title id={titleId}>{`${item.title}: ${phaseTitle}`}</title> : null}
      {!decorative ? <desc id={descriptionId}>{description}</desc> : null}
      <rect
        x="2"
        y="2"
        width="636"
        height="236"
        rx="22"
        fill={PAPER}
        stroke={INK}
        strokeWidth="4"
      />
      <path d="M24 28q18-13 36 0t36 0" fill="none" stroke={INK} strokeWidth="2" />
      <path d="M544 28q18-13 36 0t36 0" fill="none" stroke={INK} strokeWidth="2" />
      <g
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        data-revealed={isRevealed ? 'true' : 'false'}
      >
        <Scene revealed={isRevealed} />
      </g>
      {guided ? <ScratchFocus familyId={familyId} phase={resolvedPhase} /> : null}
      <g transform="translate(24 18)">
        <rect width="170" height="27" rx="13.5" fill={INK} />
        <text
          x="85"
          y="18"
          fill={PAPER}
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          fontSize="10"
          fontWeight="800"
          letterSpacing="0.06em"
          textAnchor="middle"
        >
          {compactTitle(item.title).toUpperCase()}
        </text>
      </g>
      <g
        className={`algorithm-memory-phase-badge algorithm-memory-phase-badge--${resolvedPhase}`}
        transform="translate(526 199)"
        data-phase-badge={resolvedPhase}
        data-reveal-badge={resolvedPhase}
      >
        <circle
          cx="31"
          cy="15"
          r="15"
          fill={isRevealed ? INK : PAPER}
          stroke={INK}
          strokeWidth="3"
        />
        {resolvedPhase === 'reveal' ? (
          <path d="M23 15l6 6 11-13" fill="none" stroke={PAPER} strokeWidth="3" />
        ) : (
          <text
            x="31"
            y="20"
            fill={INK}
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            fontSize="16"
            fontWeight="900"
            textAnchor="middle"
          >
            {resolvedPhase === 'predict' ? '→' : '?'}
          </text>
        )}
      </g>
    </svg>
  );
}

/** Memoized: the hub's note composer re-renders its page on every keystroke. */
export const AlgorithmMemoryScene = memo(AlgorithmMemorySceneBody);

export type { AlgorithmMemorySceneProps };
