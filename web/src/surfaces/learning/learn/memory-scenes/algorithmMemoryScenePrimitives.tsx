import type { ReactNode } from 'react';
import type { AlgorithmMemoryFamilyId } from './memoryHubTypes';
import {
  ALGORITHM_MEMORY_SCRATCH_TARGETS,
  INK,
  PAPER,
  type AlgorithmMemoryPhase,
} from './algorithmMemorySceneMeta';

export function ScratchFocus({
  familyId,
  phase,
}: {
  familyId: AlgorithmMemoryFamilyId;
  phase: AlgorithmMemoryPhase;
}) {
  const target = ALGORITHM_MEMORY_SCRATCH_TARGETS[familyId];
  const dash = phase === 'spot' ? '8 8' : phase === 'predict' ? '18 5' : undefined;
  const marker = phase === 'spot' ? '?' : phase === 'predict' ? '→' : '✓';

  return (
    <g
      aria-hidden="true"
      className={`algorithm-memory-scratch algorithm-memory-scratch--${phase}`}
      data-memory-indicator="scratch-circle"
      data-scratch-phase={phase}
      data-scratch-target={target.label}
    >
      <ellipse
        className="algorithm-memory-scratch__ring algorithm-memory-scratch__ring--outer"
        cx={target.cx}
        cy={target.cy}
        rx={target.rx}
        ry={target.ry}
        fill="none"
        stroke={INK}
        strokeDasharray={dash}
        strokeWidth={phase === 'reveal' ? 4 : 3}
        transform={`rotate(-3 ${target.cx} ${target.cy})`}
      />
      <ellipse
        className="algorithm-memory-scratch__ring algorithm-memory-scratch__ring--inner"
        cx={target.cx + 2}
        cy={target.cy - 1}
        rx={Math.max(8, target.rx - 5)}
        ry={Math.max(8, target.ry - 4)}
        fill="none"
        opacity={phase === 'spot' ? 0.48 : 0.72}
        stroke={INK}
        strokeDasharray={dash}
        strokeWidth="2"
        transform={`rotate(2 ${target.cx + 2} ${target.cy - 1})`}
      />
      <g
        className="algorithm-memory-scratch__marker"
        transform={`translate(${Math.min(578, target.cx + target.rx - 3)} ${Math.max(
          48,
          target.cy - target.ry + 2,
        )})`}
      >
        <circle r="13" fill={phase === 'reveal' ? INK : PAPER} stroke={INK} strokeWidth="2.5" />
        <text
          y="5"
          fill={phase === 'reveal' ? PAPER : INK}
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          fontSize="15"
          fontWeight="900"
          textAnchor="middle"
        >
          {marker}
        </text>
      </g>
    </g>
  );
}

export function Arrow({
  from,
  to,
  dashed = false,
  bold = false,
}: {
  from: [number, number];
  to: [number, number];
  dashed?: boolean;
  bold?: boolean;
}) {
  const [x1, y1] = from;
  const [x2, y2] = to;
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const tip = 9;
  const leftX = x2 - Math.cos(angle - Math.PI / 6) * tip;
  const leftY = y2 - Math.sin(angle - Math.PI / 6) * tip;
  const rightX = x2 - Math.cos(angle + Math.PI / 6) * tip;
  const rightY = y2 - Math.sin(angle + Math.PI / 6) * tip;
  return (
    <g>
      <path
        d={`M${x1} ${y1}L${x2} ${y2}`}
        fill="none"
        stroke={INK}
        strokeDasharray={dashed ? '6 7' : undefined}
        strokeWidth={bold ? 4 : 2}
      />
      <path
        d={`M${leftX} ${leftY}L${x2} ${y2}L${rightX} ${rightY}`}
        fill="none"
        stroke={INK}
        strokeWidth={bold ? 4 : 2}
      />
    </g>
  );
}

export function Caption({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  return (
    <text
      x={x}
      y={y}
      fill={INK}
      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
      fontSize="12"
      fontWeight="750"
      letterSpacing="0.08em"
      textAnchor="middle"
    >
      {children}
    </text>
  );
}

export function Critter({
  x,
  y,
  ears = 'round',
  tall = false,
}: {
  x: number;
  y: number;
  ears?: 'round' | 'pointed' | 'long';
  tall?: boolean;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M-9 22C-34 31-37 54-20 62C-7 51 3 38 10 27Z" fill={INK} />
      {ears === 'round' ? (
        <>
          <circle cx="-12" cy="-14" r="8" fill={PAPER} stroke={INK} strokeWidth="3" />
          <circle cx="12" cy="-14" r="8" fill={PAPER} stroke={INK} strokeWidth="3" />
        </>
      ) : null}
      {ears === 'pointed' ? (
        <path d="M-16-10L-18-34-4-20M16-10L18-34 4-20" fill={PAPER} stroke={INK} strokeWidth="3" />
      ) : null}
      {ears === 'long' ? (
        <path
          d="M-11-12C-23-48-7-55-2-17M11-12C23-48 7-55 2-17"
          fill={PAPER}
          stroke={INK}
          strokeWidth="3"
        />
      ) : null}
      <circle cx="0" cy="-1" r="20" fill={PAPER} stroke={INK} strokeWidth="3" />
      <path
        d={tall ? 'M-14 17Q-22 71 0 78Q22 71 14 17Z' : 'M-14 17Q-20 55 0 62Q20 55 14 17Z'}
        fill={PAPER}
        stroke={INK}
        strokeWidth="3"
      />
      <circle cx="-7" cy="-3" r="2.5" fill={INK} />
      <circle cx="7" cy="-3" r="2.5" fill={INK} />
      <path d="M-5 7Q0 12 5 7M-12 27L-28 42M12 27L28 42" fill="none" stroke={INK} strokeWidth="3" />
      <path d={tall ? 'M-8 76V87M8 76V87' : 'M-8 60V71M8 60V71'} stroke={INK} strokeWidth="3" />
      <path d="M-1 28V41M-7 35-1 41 5 35" fill="none" stroke={INK} strokeWidth="2" />
    </g>
  );
}
