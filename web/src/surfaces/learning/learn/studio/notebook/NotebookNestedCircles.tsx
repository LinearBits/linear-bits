import type { CSSProperties } from 'react';
import './notebook-circles.css';
import { InkReveal, SketchUnderline, toneColor } from './NotebookScene';
import type { NotebookTone } from './notebookLessonContent';

export type NotebookNestedCirclesProps = {
  circles: {
    title: string;
    outer: string;
    chain: string[];
    aside: string;
    caption: string;
  };
};

function jitterAt(seed: number, index: number): number {
  const raw = Math.sin(seed * 12.9898 + index * 78.233) * 43758.5453;
  return raw - Math.floor(raw);
}

/** Closed wobbly ellipse path: sampled points with deterministic radius jitter,
    smoothed with Catmull-Rom-derived cubic segments. */
function wobblyEllipsePath(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  seed: number,
  wobble = 0.04,
): string {
  const steps = 16;
  const points: [number, number][] = [];
  for (let i = 0; i < steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    const jitter = 1 + (jitterAt(seed, i) - 0.5) * 2 * wobble;
    points.push([cx + Math.cos(angle) * rx * jitter, cy + Math.sin(angle) * ry * jitter]);
  }
  const at = (i: number): [number, number] => {
    const point = points[((i % steps) + steps) % steps];
    return point ?? [cx, cy];
  };
  const start = at(0);
  let d = `M${start[0].toFixed(1)} ${start[1].toFixed(1)}`;
  for (let i = 0; i < steps; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += `C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return `${d}Z`;
}

/** One pencil ring: two slightly offset wobbly passes, like a pencil going around twice. */
function PencilRing({
  cx,
  cy,
  rx,
  ry,
  seed,
  tone,
  className,
}: {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  seed: number;
  tone: NotebookTone;
  className: string;
}) {
  const stroke = toneColor(tone);
  const strokeStyle: CSSProperties = {
    fill: 'none',
    stroke,
    strokeWidth: 2.6,
    strokeLinecap: 'round',
  };
  return (
    <g className={`nb-circles-ring ${className}`}>
      <path d={wobblyEllipsePath(cx, cy, rx, ry, seed)} pathLength={1} style={strokeStyle} />
      <path
        d={wobblyEllipsePath(cx, cy, rx, ry, seed + 7, 0.032)}
        pathLength={1}
        style={{ ...strokeStyle, opacity: 0.55 }}
      />
    </g>
  );
}

function labelStyle(tone: NotebookTone, fontSize: string): CSSProperties {
  return {
    fontFamily: 'var(--notebook-hand)',
    fontSize,
    fill: toneColor(tone),
    stroke: 'none',
  };
}

export function NotebookNestedCircles({ circles }: NotebookNestedCirclesProps) {
  const { title, outer, chain, aside, caption } = circles;
  const chainOuter = chain[0];
  const chainInner = chain[1];
  const chainText = chain.filter(Boolean).join(', which contains ');
  return (
    <InkReveal className="nb-circles-reveal">
      <figure className="nb-circles">
        <div className="nb-circles-heading">
          <span className="nb-circles-title">{title}</span>
          <SketchUnderline tone="green" />
        </div>
        <svg
          className="nb-circles-svg"
          role="img"
          viewBox="0 0 460 300"
          xmlns="http://www.w3.org/2000/svg"
        >
          <title>
            {`${title}: ${outer} contains ${chainText}; ${aside} also sits inside ${outer}, apart from that chain.`}
          </title>
          <PencilRing
            className="nb-circles-ring--outer"
            cx={230}
            cy={150}
            rx={214}
            ry={136}
            seed={3}
            tone="green"
          />
          {chainOuter ? (
            <PencilRing
              className="nb-circles-ring--chain0"
              cx={168}
              cy={172}
              rx={126}
              ry={88}
              seed={11}
              tone="blue"
            />
          ) : null}
          {chainInner ? (
            <PencilRing
              className="nb-circles-ring--chain1"
              cx={168}
              cy={196}
              rx={74}
              ry={46}
              seed={19}
              tone="pink"
            />
          ) : null}
          <PencilRing
            className="nb-circles-ring--aside"
            cx={368}
            cy={184}
            rx={56}
            ry={40}
            seed={27}
            tone="purple"
          />
          <text
            className="nb-circles-label nb-circles-label--outer"
            x={230}
            y={52}
            textAnchor="middle"
            style={labelStyle('green', '1em')}
          >
            {outer}
          </text>
          {chainOuter ? (
            <text
              className="nb-circles-label nb-circles-label--chain0"
              x={168}
              y={116}
              textAnchor="middle"
              style={labelStyle('blue', '0.95em')}
            >
              {chainOuter}
            </text>
          ) : null}
          {chainInner ? (
            <text
              className="nb-circles-label nb-circles-label--chain1"
              x={168}
              y={202}
              textAnchor="middle"
              style={labelStyle('pink', '0.9em')}
            >
              {chainInner}
            </text>
          ) : null}
          <text
            className="nb-circles-label nb-circles-label--aside"
            x={368}
            y={190}
            textAnchor="middle"
            style={labelStyle('purple', '0.9em')}
          >
            {aside}
          </text>
        </svg>
        <figcaption className="nb-circles-caption">{caption}</figcaption>
      </figure>
    </InkReveal>
  );
}
