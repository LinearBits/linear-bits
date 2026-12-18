import { useId, type CSSProperties } from 'react';
import type { ArrayMemoryProblemId } from '@/content/memorizeArrayData';
import { MEMORY_SCENE_VISUALS, type MemorySceneVisualSpec } from './memorySceneVisuals';
import { ACCENT, INK, PANEL, SOFT, SceneArrowMarker, TONE_COLOR } from './sceneSvgMarks';
import { UnsortedTwoSumMemoryScene } from './UnsortedTwoSumMemoryScene';
import { renderMemoryScenePointerCase } from './MemoryScenePointerCases';
import { renderMemorySceneGreedyStackCase } from './MemorySceneGreedyStackCases';
import { renderMemorySceneSortCase } from './MemorySceneSortCases';

export type MemorySceneSvgProps = {
  problemId: ArrayMemoryProblemId;
  className?: string;
  decorative?: boolean;
  /** When false, omit the outer card chrome so the art can sit flush in a host panel. */
  framed?: boolean;
  emphasis?: 'story' | 'algorithm';
};

type SceneStyle = CSSProperties & { '--scene-accent': string };

function renderScene(
  problemId: ArrayMemoryProblemId,
  arrowId: string,
  spec: MemorySceneVisualSpec,
) {
  if (problemId === 'prep-arrays-two-sum') return null;
  return (
    renderMemoryScenePointerCase(problemId, arrowId, spec) ??
    renderMemorySceneGreedyStackCase(problemId, arrowId, spec) ??
    renderMemorySceneSortCase(problemId, arrowId, spec)
  );
}

export function MemorySceneSvg({
  problemId,
  className,
  decorative = false,
  framed = true,
  emphasis = 'story',
}: MemorySceneSvgProps) {
  const instanceId = useId().replaceAll(':', '');

  if (problemId === 'prep-arrays-two-sum') {
    return (
      <UnsortedTwoSumMemoryScene
        {...(className ? { className } : {})}
        decorative={decorative}
        framed={framed}
        emphasis={emphasis}
      />
    );
  }

  const titleId = `memory-scene-title-${instanceId}`;
  const descriptionId = `memory-scene-description-${instanceId}`;
  const arrowId = `memory-scene-arrow-${instanceId}`;
  const spec = MEMORY_SCENE_VISUALS[problemId];
  const style: SceneStyle = {
    '--scene-accent': TONE_COLOR[spec.tone],
    color: INK,
    display: 'block',
    height: 'auto',
    maxWidth: '100%',
    width: '100%',
  };

  return (
    <svg
      aria-hidden={decorative || undefined}
      aria-labelledby={decorative ? undefined : `${titleId} ${descriptionId}`}
      className={className}
      data-memory-framed={framed ? undefined : 'false'}
      data-memory-markers={spec.markers.join(' ')}
      data-memory-scene={problemId}
      data-scene-key={spec.sceneKey}
      focusable="false"
      preserveAspectRatio="xMidYMid meet"
      role={decorative ? undefined : 'img'}
      style={style}
      viewBox={framed ? '0 0 320 200' : '0 0 320 168'}
      xmlns="http://www.w3.org/2000/svg"
    >
      <title id={titleId}>{spec.title}</title>
      <desc id={descriptionId}>{spec.description}</desc>
      <defs>
        <SceneArrowMarker id={arrowId} />
      </defs>
      {framed ? (
        <>
          <rect
            x="2"
            y="2"
            width="316"
            height="196"
            rx="20"
            fill={PANEL}
            stroke="var(--border, currentColor)"
            strokeOpacity="0.72"
          />
          <path
            d="M20 168 C76 151 118 178 172 163 C222 149 267 162 300 144"
            fill="none"
            stroke={ACCENT}
            strokeOpacity="0.1"
            strokeWidth="24"
          />
        </>
      ) : null}
      <g
        data-memory-markers={spec.markers.join(' ')}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {renderScene(problemId, arrowId, spec)}
      </g>
      {framed ? (
        <>
          <rect x="31" y="174" width="258" height="18" rx="9" fill={SOFT} stroke="none" />
          <text
            x="160"
            y="187"
            fill={ACCENT}
            fontFamily="inherit"
            fontSize="9"
            fontWeight="800"
            letterSpacing="0.025em"
            textAnchor="middle"
          >
            {emphasis === 'algorithm' ? spec.memoryHook : spec.title}
          </text>
        </>
      ) : null}
    </svg>
  );
}

export type { MemorySceneVisualSpec };
