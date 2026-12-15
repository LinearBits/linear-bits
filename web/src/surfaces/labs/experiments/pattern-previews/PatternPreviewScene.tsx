import type { JSX } from 'react';
import { type CSSProperties } from 'react';
import { getPatternPreview, type PatternPreviewCanvasId } from './patternPreviewData';
import './PatternPreviewScene.css';

type PatternPreviewSceneProps = {
  kind: PatternPreviewCanvasId;
  className?: string;
  thumb?: boolean;
};

function Panel() {
  return (
    <rect className="pattern-preview-scene__panel" x="16" y="15" width="248" height="108" rx="27" />
  );
}

function SoftSequence() {
  const tokens = [
    { x: 54, kind: 'ring' as const },
    { x: 88, kind: 'dot' as const },
    { x: 122, kind: 'ring' as const },
    { x: 156, kind: 'dot' as const },
    { x: 190, kind: 'dot' as const },
    { x: 224, kind: 'missing' as const },
  ];
  return (
    <>
      <Panel />
      <path className="pattern-preview-scene__line" d="M48 48H232" strokeDasharray="2 5" />
      <path className="pps-soft__sweep" d="M48 48H232" pathLength="170" />
      {tokens.map((token, index) => (
        <g
          key={token.x}
          className={['pps-soft__token', token.kind === 'missing' ? 'pps-soft__missing' : '']
            .filter(Boolean)
            .join(' ')}
          style={{ '--pps-step': index } as CSSProperties}
        >
          <rect
            className={
              token.kind === 'missing'
                ? 'pattern-preview-scene__ink-soft'
                : 'pattern-preview-scene__soft'
            }
            x={token.x - 13}
            y="56"
            width="26"
            height="26"
            rx="8"
          />
          {token.kind === 'ring' ? (
            <circle className="pattern-preview-scene__ring" cx={token.x} cy="69" r="6.5" />
          ) : null}
          {token.kind === 'dot' ? (
            <circle className="pattern-preview-scene__accent-fill" cx={token.x} cy="69" r="5.25" />
          ) : null}
          {token.kind === 'missing' ? (
            <>
              <circle className="pattern-preview-scene__ghost" cx={token.x} cy="69" r="6.5" />
              <path
                className="pattern-preview-scene__accent-line"
                d={`M${token.x - 3} 69H${token.x + 3}`}
              />
            </>
          ) : null}
        </g>
      ))}
    </>
  );
}

function OrbitLock() {
  return (
    <>
      <Panel />
      <circle className="pps-orbit__ring" cx="140" cy="69" r="44" />
      <circle className="pps-orbit__ring" cx="140" cy="69" r="30" />
      <circle className="pps-orbit__lock" cx="140" cy="69" r="44" />
      <g className="pps-orbit__token">
        <circle className="pattern-preview-scene__soft" cx="140" cy="39" r="7" />
        <circle className="pattern-preview-scene__accent-fill" cx="170" cy="69" r="5.5" />
        <circle className="pattern-preview-scene__ring" cx="140" cy="99" r="6" />
        <circle className="pattern-preview-scene__ghost" cx="110" cy="69" r="6" />
      </g>
      <circle className="pattern-preview-scene__accent-fill" cx="140" cy="69" r="3.5" />
    </>
  );
}

function hexPoints(cx: number, cy: number, r: number): string {
  return Array.from({ length: 6 }, (_, i) => {
    const angle = (Math.PI / 3) * i - Math.PI / 6;
    return `${cx + r * Math.cos(angle)},${cy + r * Math.sin(angle)}`;
  }).join(' ');
}

function HexRipple() {
  const cells = [
    { x: 88, y: 52, step: 0 },
    { x: 114, y: 52, step: 1 },
    { x: 140, y: 52, step: 2 },
    { x: 166, y: 52, step: 3 },
    { x: 192, y: 52, step: 4 },
    { x: 101, y: 74, step: 1 },
    { x: 127, y: 74, step: 2 },
    { x: 153, y: 74, step: 3 },
    { x: 179, y: 74, step: 4 },
    { x: 114, y: 96, step: 2 },
    { x: 140, y: 96, step: 3 },
    { x: 166, y: 96, step: 4 },
  ];
  return (
    <>
      <Panel />
      {cells.map((cell, index) => (
        <polygon
          key={`${cell.x}-${cell.y}`}
          className="pps-hex__cell"
          points={hexPoints(cell.x, cell.y, 12)}
          style={{ '--pps-step': cell.step } as CSSProperties}
          opacity={index === 7 ? 0.35 : undefined}
        />
      ))}
      <circle className="pps-hex__odd" cx="153" cy="74" r="14" />
    </>
  );
}

function RibbonBinary() {
  const marks = [
    { x: 58, kind: 'circle' as const },
    { x: 92, kind: 'square' as const },
    { x: 126, kind: 'circle' as const },
    { x: 160, kind: 'square' as const },
    { x: 194, kind: 'circle' as const },
    { x: 228, kind: 'last' as const },
  ];
  const ribbon = 'M40 78C70 48 100 98 140 68C180 38 210 96 244 62';
  return (
    <>
      <Panel />
      <path className="pps-ribbon__path" d={ribbon} />
      <path className="pps-ribbon__dash" d={ribbon} pathLength="200" />
      {marks.map((mark, index) => (
        <g
          key={mark.x}
          className="pps-ribbon__mark"
          style={{ '--pps-step': index } as CSSProperties}
        >
          {mark.kind === 'circle' ? (
            <circle className="pattern-preview-scene__accent-fill" cx={mark.x} cy="70" r="5.5" />
          ) : null}
          {mark.kind === 'square' ? (
            <rect
              className="pattern-preview-scene__soft"
              x={mark.x - 5.5}
              y="64.5"
              width="11"
              height="11"
              rx="2.5"
            />
          ) : null}
          {mark.kind === 'last' ? (
            <circle
              className="pattern-preview-scene__ring pps-ribbon__last"
              cx={mark.x}
              cy="66"
              r="6.5"
            />
          ) : null}
        </g>
      ))}
    </>
  );
}

function Constellation() {
  const nodes = [
    { x: 56, y: 86 },
    { x: 92, y: 48 },
    { x: 128, y: 78 },
    { x: 162, y: 42 },
    { x: 196, y: 72 },
    { x: 228, y: 50 },
  ];
  const path = nodes.map((n, i) => `${i === 0 ? 'M' : 'L'}${n.x} ${n.y}`).join(' ');
  return (
    <>
      <Panel />
      <path className="pps-const__edge" d={path} pathLength="180" />
      {nodes.map((node, index) => (
        <circle
          key={node.x}
          className={index === nodes.length - 1 ? 'pps-const__bloom' : 'pps-const__node'}
          cx={node.x}
          cy={node.y}
          r={index === nodes.length - 1 ? 6.5 : 4.5}
          style={{ '--pps-step': index } as CSSProperties}
        />
      ))}
    </>
  );
}

function MirrorFold() {
  return (
    <>
      <Panel />
      <line className="pps-mirror__fold" x1="140" y1="28" x2="140" y2="110" />
      <path className="pps-mirror__left" d="M140 38L104 54V84L140 100L140 82L118 70V68L140 56Z" />
      <circle className="pps-mirror__left" cx="118" cy="69" r="5" />
      <path
        className="pps-mirror__right"
        d="M140 38L176 54V84L140 100L140 82L162 70V68L140 56Z"
        pathLength="90"
      />
      <circle className="pps-mirror__right" cx="162" cy="69" r="5" pathLength="90" />
    </>
  );
}

function NestedEcho() {
  const frames = [
    { w: 196, h: 84, r: 22 },
    { w: 156, h: 64, r: 18 },
    { w: 116, h: 44, r: 14 },
    { w: 76, h: 28, r: 10 },
    { w: 36, h: 14, r: 6 },
  ];
  return (
    <>
      <Panel />
      {frames.map((frame, index) => (
        <rect
          key={frame.w}
          className="pps-echo__frame"
          x={(280 - frame.w) / 2}
          y={(138 - frame.h) / 2}
          width={frame.w}
          height={frame.h}
          rx={frame.r}
          style={{ '--pps-step': index } as CSSProperties}
        />
      ))}
      <circle className="pattern-preview-scene__accent-fill" cx="140" cy="69" r="4" />
    </>
  );
}

function WaveHarmonics() {
  const waveA = 'M40 72C70 42 100 102 140 72C180 42 210 102 240 72';
  const waveB = 'M40 72C70 102 100 42 140 72C180 102 210 42 240 72';
  const dots = [
    { x: 90, y: 72 },
    { x: 140, y: 72 },
    { x: 190, y: 72 },
  ];
  return (
    <>
      <Panel />
      <path className="pps-wave__a" d={waveA} />
      <path className="pps-wave__b" d={waveB} />
      {dots.map((dot, index) => (
        <circle
          key={dot.x}
          className="pps-wave__dot"
          cx={dot.x}
          cy={dot.y}
          r="4"
          style={{ '--pps-step': index } as CSSProperties}
        />
      ))}
    </>
  );
}

function StepLadder() {
  const steps = [
    { x: 48, y: 86, w: 42, h: 22 },
    { x: 96, y: 72, w: 42, h: 36 },
    { x: 144, y: 56, w: 42, h: 52 },
    { x: 192, y: 40, w: 42, h: 68, top: true },
  ];
  return (
    <>
      <Panel />
      {steps.map((step, index) => (
        <rect
          key={step.x}
          className={step.top ? 'pps-step__top' : 'pps-step__rung'}
          x={step.x}
          y={step.y}
          width={step.w}
          height={step.h}
          rx="8"
          style={{ '--pps-step': index } as CSSProperties}
        />
      ))}
      <circle className="pattern-preview-scene__accent-fill" cx="213" cy="52" r="4" />
    </>
  );
}

function GridSpotlight() {
  const cells = Array.from({ length: 10 }, (_, i) => ({
    col: i % 5,
    row: Math.floor(i / 5),
    empty: i === 8,
  }));
  return (
    <>
      <Panel />
      {cells.map((cell) => {
        const x = 52 + cell.col * 36;
        const y = 42 + cell.row * 36;
        return (
          <g key={`${cell.col}-${cell.row}`}>
            <rect
              className={cell.empty ? 'pps-grid__empty' : 'pps-grid__cell'}
              x={x}
              y={y}
              width="28"
              height="28"
              rx="8"
            />
            {!cell.empty ? (
              cell.row === 0 ? (
                <circle
                  className="pattern-preview-scene__accent-fill"
                  cx={x + 14}
                  cy={y + 14}
                  r="5"
                />
              ) : (
                <rect
                  className="pattern-preview-scene__soft"
                  x={x + 8}
                  y={y + 8}
                  width="12"
                  height="12"
                  rx="3"
                />
              )
            ) : (
              <circle className="pps-grid__fill" cx={x + 14} cy={y + 14} r="5" />
            )}
          </g>
        );
      })}
      <rect className="pps-grid__spot" x="46" y="36" width="40" height="76" rx="14" />
    </>
  );
}

const SCENES: Record<PatternPreviewCanvasId, () => JSX.Element> = {
  'soft-sequence': SoftSequence,
  'orbit-lock': OrbitLock,
  'hex-ripple': HexRipple,
  'ribbon-binary': RibbonBinary,
  constellation: Constellation,
  'mirror-fold': MirrorFold,
  'nested-echo': NestedEcho,
  'wave-harmonics': WaveHarmonics,
  'step-ladder': StepLadder,
  'grid-spotlight': GridSpotlight,
};

export function PatternPreviewScene({ kind, className, thumb }: PatternPreviewSceneProps) {
  const preview = getPatternPreview(kind);
  const Scene = SCENES[kind];
  return (
    <svg
      viewBox="0 0 280 138"
      role="img"
      aria-label={preview.title}
      data-pattern-preview={kind}
      className={['pattern-preview-scene', thumb ? 'pattern-preview-scene--thumb' : '', className]
        .filter(Boolean)
        .join(' ')}
    >
      <Scene />
    </svg>
  );
}
