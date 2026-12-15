import { useId } from 'react';
import type { DpVisualKind } from '@/lib/memory/memorizeDpData';
import './dp-memory-scene.css';

type DpMemorySceneSvgProps = {
  kind: DpVisualKind;
  title: string;
};

function StepsScene() {
  return (
    <>
      <path d="M18 105h154" className="dp-memory-scene__ground" />
      <path
        d="M31 105V87h31v18m0 0V66h31v39m0 0V42h31v63m0 0V20h31v85"
        className="dp-memory-scene__stairs"
      />
      <path d="M39 78c20-14 35-18 49-14s23 1 39-18" className="dp-memory-scene__route" />
      <circle cx="39" cy="78" r="5" className="dp-memory-scene__dot" />
      <circle cx="88" cy="64" r="5" className="dp-memory-scene__dot" />
      <circle cx="127" cy="46" r="5" className="dp-memory-scene__dot" />
      <text x="21" y="126">
        dp[0]
      </text>
      <text x="142" y="17">
        dp[i]
      </text>
    </>
  );
}

function CapacityScene() {
  return (
    <>
      <rect x="17" y="29" width="156" height="80" rx="14" className="dp-memory-scene__frame" />
      {[0, 1, 2, 3, 4].map((step) => (
        <g key={step}>
          <line
            x1={31 + step * 31}
            y1="77"
            x2={31 + step * 31}
            y2="92"
            className="dp-memory-scene__tick"
          />
          <text x={27 + step * 31} y="103">
            {step}
          </text>
        </g>
      ))}
      <path d="M31 68h109" className="dp-memory-scene__capacity" />
      <path d="M31 68h72" className="dp-memory-scene__capacity-fill" />
      <circle cx="55" cy="50" r="12" className="dp-memory-scene__coin" />
      <circle cx="92" cy="48" r="16" className="dp-memory-scene__coin dp-memory-scene__coin--alt" />
      <circle cx="134" cy="50" r="10" className="dp-memory-scene__coin" />
      <path d="M151 48l12 12-12 12" className="dp-memory-scene__arrow" />
      <text x="21" y="20">
        capacity
      </text>
    </>
  );
}

function GridScene() {
  const cells = Array.from({ length: 16 }, (_, index) => index);
  return (
    <>
      <rect x="22" y="19" width="126" height="92" rx="12" className="dp-memory-scene__frame" />
      {cells.map((cell) => {
        const row = Math.floor(cell / 4);
        const col = cell % 4;
        const active = cell === 0 || cell === 5 || cell === 10 || cell === 15;
        return (
          <rect
            key={cell}
            x={30 + col * 29}
            y={27 + row * 20}
            width="21"
            height="12"
            rx="3"
            className={
              active
                ? 'dp-memory-scene__cell dp-memory-scene__cell--active'
                : 'dp-memory-scene__cell'
            }
          />
        );
      })}
      <path d="M40 34h28v20h29v20h29v20" className="dp-memory-scene__route" />
      <path d="M154 38h21m-10-10 10 10-10 10" className="dp-memory-scene__arrow" />
      <text x="24" y="126">
        north + west
      </text>
    </>
  );
}

function LoomScene() {
  const verticals = [38, 62, 86, 110, 134];
  const horizontals = [31, 49, 67, 85, 103];
  return (
    <>
      <rect x="27" y="18" width="120" height="96" rx="13" className="dp-memory-scene__frame" />
      {verticals.map((x) => (
        <line key={x} x1={x} y1="26" x2={x} y2="106" className="dp-memory-scene__weave" />
      ))}
      {horizontals.map((y) => (
        <line key={y} x1="35" y1={y} x2="139" y2={y} className="dp-memory-scene__weave" />
      ))}
      <path d="M38 31l24 18 24-18 24 18 24 18" className="dp-memory-scene__route" />
      <circle cx="86" cy="31" r="5" className="dp-memory-scene__dot" />
      <circle cx="110" cy="49" r="5" className="dp-memory-scene__dot" />
      <text x="34" y="14">
        A prefixes
      </text>
      <text x="151" y="72" transform="rotate(90 151 72)">
        B prefixes
      </text>
    </>
  );
}

function RangeScene() {
  return (
    <>
      <path d="M23 91h143" className="dp-memory-scene__ground" />
      {[0, 1, 2, 3, 4].map((index) => (
        <circle
          key={index}
          cx={38 + index * 29}
          cy="83"
          r={index === 2 ? 15 : 11}
          className={
            index === 2
              ? 'dp-memory-scene__orb dp-memory-scene__orb--focus'
              : 'dp-memory-scene__orb'
          }
        />
      ))}
      <path d="M28 55c20-27 98-27 120 0" className="dp-memory-scene__bracket" />
      <path
        d="M55 43c16-15 57-15 73 0"
        className="dp-memory-scene__bracket dp-memory-scene__bracket--inner"
      />
      <path d="M100 67v-25m-8 9 8-9 8 9" className="dp-memory-scene__arrow" />
      <text x="35" y="124">
        smaller range
      </text>
    </>
  );
}

function GrowthScene() {
  return (
    <>
      <path d="M20 108h154" className="dp-memory-scene__ground" />
      {[0, 1, 2, 3, 4].map((index) => {
        const height = [18, 39, 27, 58, 76][index] ?? 18;
        return (
          <g key={index}>
            <path d={`M${35 + index * 30} 108v-${height}`} className="dp-memory-scene__stem" />
            <circle
              cx={35 + index * 30}
              cy={108 - height}
              r="8"
              className="dp-memory-scene__leaf"
            />
          </g>
        );
      })}
      <path d="M35 90c17-14 34 2 60-28s31-6 60-30" className="dp-memory-scene__route" />
      <path d="M148 28l8 5-1 9" className="dp-memory-scene__arrow" />
      <text x="24" y="126">
        smaller → larger
      </text>
    </>
  );
}

function MachineScene() {
  const states = [
    { x: 36, label: 'hold' },
    { x: 95, label: 'sold' },
    { x: 154, label: 'rest' },
  ];
  return (
    <>
      {states.map((state, index) => (
        <g key={state.label}>
          <circle
            cx={state.x}
            cy="63"
            r="23"
            className={
              index === 1
                ? 'dp-memory-scene__mode dp-memory-scene__mode--focus'
                : 'dp-memory-scene__mode'
            }
          />
          <text x={state.x} y="67" textAnchor="middle" className="dp-memory-scene__mode-label">
            {state.label}
          </text>
        </g>
      ))}
      <path d="M59 56c12-12 22-12 34 0m-8-8 8 8-11 4" className="dp-memory-scene__arrow" />
      <path d="M117 70c12 12 22 12 34 0m-8 8 8-8-11-4" className="dp-memory-scene__arrow" />
      <path d="M155 41c10-19-89-20-111 0m8-7-8 7 11 4" className="dp-memory-scene__arrow" />
      <text x="37" y="119">
        today → tomorrow
      </text>
    </>
  );
}

function Visual({ kind }: Pick<DpMemorySceneSvgProps, 'kind'>) {
  if (kind === 'steps') return <StepsScene />;
  if (kind === 'capacity') return <CapacityScene />;
  if (kind === 'grid') return <GridScene />;
  if (kind === 'loom') return <LoomScene />;
  if (kind === 'range') return <RangeScene />;
  if (kind === 'growth') return <GrowthScene />;
  return <MachineScene />;
}

export function DpMemorySceneSvg({ kind, title }: DpMemorySceneSvgProps) {
  const gradientId = `dp-memory-scene-bg-${useId().replaceAll(':', '')}`;
  return (
    <svg
      className="dp-memory-scene"
      data-dp-memory-scene={kind}
      viewBox="0 0 190 138"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={`${title} visual memory anchor`}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="currentColor" stopOpacity="0.22" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="188" height="136" rx="18" className="dp-memory-scene__backdrop" />
      <rect x="1" y="1" width="188" height="136" rx="18" fill={`url(#${gradientId})`} />
      <Visual kind={kind} />
    </svg>
  );
}
