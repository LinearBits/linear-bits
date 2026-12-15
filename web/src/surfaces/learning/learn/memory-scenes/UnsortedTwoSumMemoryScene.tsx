import { useId, type CSSProperties } from 'react';
import { UNSORTED_TWO_SUM_ID, UNSORTED_TWO_SUM_SCENE } from '@/content/unsortedTwoSumMemory';
import {
  ACCENT,
  Arrow,
  Chip,
  INK,
  Label,
  Marker,
  MUTED,
  PANEL,
  SceneArrowMarker,
  SOFT,
  TONE_COLOR,
} from './sceneSvgMarks';

export type UnsortedTwoSumMemorySceneProps = {
  className?: string;
  decorative?: boolean;
  /** When false, omit the outer card chrome so the art can sit flush in a host panel. */
  framed?: boolean;
  emphasis?: 'story' | 'algorithm';
  input?: unknown;
};

type SceneStyle = CSSProperties & { '--scene-accent': string };

function selectedTwoSumCase(input: unknown) {
  if (!input || typeof input !== 'object') return null;
  const record = input as Record<string, unknown>;
  if (
    !Array.isArray(record.nums) ||
    record.nums.length < 2 ||
    !record.nums.every((value) => typeof value === 'number' && Number.isFinite(value)) ||
    typeof record.target !== 'number' ||
    !Number.isFinite(record.target)
  )
    return null;

  const nums = record.nums as number[];
  const target = record.target;
  const seen = new Map<number, number>();
  let pair: [number, number] | null = null;
  for (let index = 0; index < nums.length; index += 1) {
    const match = seen.get(target - nums[index]!);
    if (match !== undefined) {
      pair = [match, index];
      break;
    }
    seen.set(nums[index]!, index);
  }

  const queueIndices = Array.from({ length: Math.min(5, nums.length) }, (_, index) => index);
  if (pair && pair[1] >= 5) queueIndices[4] = pair[1];
  const ledgerIndices = pair
    ? [
        pair[0],
        ...Array.from({ length: pair[1] }, (_, index) => index)
          .filter((index) => index !== pair![0])
          .slice(-1),
      ]
    : [0, 1];
  return { nums, target, pair, queueIndices, ledgerIndices };
}

function sceneNumber(value: number): string {
  return String(value).length > 5 ? value.toExponential(0) : String(value);
}

export function UnsortedTwoSumMemoryScene({
  className,
  decorative = false,
  framed = true,
  emphasis = 'story',
  input,
}: UnsortedTwoSumMemorySceneProps) {
  const selectedCase = selectedTwoSumCase(input);
  const queue = selectedCase
    ? selectedCase.queueIndices.map((index) => ({ value: selectedCase.nums[index]!, index }))
    : [7, 11, 2, 15].map((value, index) => ({ value, index }));
  const ledger = selectedCase
    ? selectedCase.ledgerIndices.map((index) => ({ value: selectedCase.nums[index]!, index }))
    : [
        { value: 7, index: 0 },
        { value: 11, index: 1 },
      ];
  const pair = selectedCase?.pair;
  const pairLabel = pair
    ? `${sceneNumber(selectedCase.nums[pair[0]]!)} + ${sceneNumber(selectedCase.nums[pair[1]]!)}`
    : selectedCase
      ? 'seek a pair'
      : '2 + 7';
  const instanceId = useId().replaceAll(':', '');
  const titleId = `two-sum-scene-title-${instanceId}`;
  const descriptionId = `two-sum-scene-description-${instanceId}`;
  const arrowId = `two-sum-scene-arrow-${instanceId}`;
  const style: SceneStyle = {
    '--scene-accent': TONE_COLOR.accent,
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
      data-memory-markers={UNSORTED_TWO_SUM_SCENE.markers.join(' ')}
      data-memory-scene={UNSORTED_TWO_SUM_ID}
      data-scene-key={UNSORTED_TWO_SUM_SCENE.sceneKey}
      focusable="false"
      preserveAspectRatio="xMidYMid meet"
      role={decorative ? undefined : 'img'}
      style={style}
      viewBox={framed ? '0 0 320 200' : '0 0 320 168'}
      xmlns="http://www.w3.org/2000/svg"
    >
      <title id={titleId}>{UNSORTED_TWO_SUM_SCENE.title}</title>
      <desc id={descriptionId}>
        {selectedCase
          ? `An unsorted queue approaches a guard who checks the ledger for a complement to target ${selectedCase.target}. ${pair ? `The matching values are ${pairLabel}.` : ''}`
          : UNSORTED_TWO_SUM_SCENE.description}
      </desc>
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
        data-memory-markers={UNSORTED_TWO_SUM_SCENE.markers.join(' ')}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <Marker name={UNSORTED_TWO_SUM_SCENE.markers[0]!}>
          {queue.map(({ value, index }, position) => (
            <Chip
              key={index}
              x={21 + position * 36}
              y={93 - (position % 2) * 14}
              label={sceneNumber(value)}
              active={pair ? pair.includes(index) : value === 2}
            />
          ))}
          <Label x={95} y={142}>
            unsorted queue
          </Label>
        </Marker>
        <Marker name={UNSORTED_TWO_SUM_SCENE.markers[1]!}>
          <rect
            x="211"
            y="48"
            width="76"
            height="88"
            rx="10"
            fill={PANEL}
            stroke={ACCENT}
            strokeWidth="2"
          />
          <Label x={249} y={66} accent>
            LEDGER
          </Label>
          <path d="M225 78 H273 M225 96 H273 M225 114 H273" stroke={MUTED} />
          {ledger.map(({ value, index }, position) => (
            <Label key={index} x={249} y={91 + position * 18} accent={position === 0} size={8}>
              {sceneNumber(value)} → index {index}
            </Label>
          ))}
          <Arrow x1={146} y1={105} x2={211} y2={95} markerId={arrowId} />
        </Marker>
        <Marker name={UNSORTED_TWO_SUM_SCENE.markers[2]!}>
          <circle cx="72" cy="46" r="24" fill={SOFT} stroke={ACCENT} strokeWidth="2.5" />
          <Label x={72} y={42}>
            TARGET
          </Label>
          <Label x={72} y={57} accent size={14}>
            {selectedCase ? sceneNumber(selectedCase.target) : 9}
          </Label>
          <Arrow x1={101} y1={48} x2={188} y2={48} markerId={arrowId} dashed />
          <Label x={145} y={40} accent>
            {pairLabel}
          </Label>
        </Marker>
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
            {emphasis === 'algorithm'
              ? UNSORTED_TWO_SUM_SCENE.memoryHook
              : UNSORTED_TWO_SUM_SCENE.title}
          </text>
        </>
      ) : null}
    </svg>
  );
}
