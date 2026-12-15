import { useId } from 'react';
import { Scene } from '../ScribbleStepLayout';
import { Hand, Hatch, Ink, Wash } from '../ScribbleDoodles';
import { roughEllipse, roughLine } from '../scribbleInk';
import { Board, Headline, Say, type FrameProps } from './SpecSceneChrome';
import type { PlotCurve, PlotScene } from './scribbleSpec';

/*
 * A function graph on the 640 × 440 doodle sheet: axes, sampled curves (clipped
 * top and bottom), and per-frame overlays — dots and holes, secant and tangent
 * lines, Riemann boxes, and a shaded area.
 */

const LEFT = 70;
const RIGHT = 604;
const TOP = 62;

const fmt = (value: number) =>
  Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100);

function curvePath(
  points: readonly [number, number][],
  px: (x: number) => number,
  py: (y: number) => number,
) {
  return points
    .map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${px(x).toFixed(1)} ${py(y).toFixed(1)}`)
    .join('');
}

/** The curve's y at `x`, read off its samples (linear between neighbours). */
function curveAt(curve: PlotCurve, x: number): number {
  const points = curve.points;
  for (let i = 1; i < points.length; i += 1) {
    const [x0, y0] = points[i - 1]!;
    const [x1, y1] = points[i]!;
    if ((x >= x0 && x <= x1) || (x <= x0 && x >= x1)) {
      return x1 === x0 ? y1 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
  }
  return points.at(-1)![1];
}

export function PlotSceneView({
  scene,
  frame,
  tone,
  intro,
  label,
}: { scene: PlotScene } & FrameProps) {
  const clipId = useId().replace(/:/g, '');
  const current = scene.frames[Math.min(frame, scene.frames.length - 1)]!;
  const extras = Boolean(current.board?.length) || Boolean(current.say);
  const bottom = extras ? 326 : 376;
  const px = (x: number) =>
    LEFT + ((x - scene.x.min) / (scene.x.max - scene.x.min)) * (RIGHT - LEFT);
  const py = (y: number) =>
    bottom - ((y - scene.y.min) / (scene.y.max - scene.y.min)) * (bottom - TOP);
  const axisY = py(Math.min(scene.y.max, Math.max(scene.y.min, 0)));
  const axisX = px(Math.min(scene.x.max, Math.max(scene.x.min, 0)));
  const base = intro ? 0.15 : 0;
  const shown = new Set(current.show ?? scene.curves.map((_, index) => index));
  const at = intro ? 0.9 : 0.1;

  const shade = current.shade ? scene.curves[current.shade.curve] : undefined;
  const shadePath =
    current.shade && shade
      ? (() => {
          const { from, to } = current.shade;
          const inside = shade.points.filter(([x]) => x > from && x < to);
          const edge: [number, number][] = [
            [from, curveAt(shade, from)],
            ...inside,
            [to, curveAt(shade, to)],
          ];
          return `M${px(from).toFixed(1)} ${py(0).toFixed(1)}${edge
            .map(([x, y]) => `L${px(x).toFixed(1)} ${py(y).toFixed(1)}`)
            .join('')}L${px(to).toFixed(1)} ${py(0).toFixed(1)}Z`;
        })()
      : undefined;

  return (
    <Scene label={label}>
      <defs>
        <clipPath id={clipId}>
          <rect x={LEFT} y={TOP - 4} width={RIGHT - LEFT} height={bottom - TOP + 8} />
        </clipPath>
      </defs>
      <Headline text={scene.headline} tone={tone} />

      {/* Axes: through zero when it is on the sheet, else along the edge. */}
      <Ink d={roughLine(LEFT - 8, axisY, RIGHT + 6, axisY)} tone="faint" width={1.8} delay={base} />
      <Ink d={roughLine(axisX, bottom + 6, axisX, TOP - 6)} tone="faint" width={1.8} delay={base} />
      <Hand x={RIGHT + 4} y={axisY + 22} size={14} anchor="end" tone="faint" delay={base}>
        {scene.x.label ?? 'x'}
      </Hand>
      <Hand x={axisX + 8} y={TOP + 4} size={14} tone="faint" delay={base}>
        {scene.y.label ?? 'y'}
      </Hand>
      <Hand x={LEFT} y={bottom + 24} size={13} anchor="middle" tone="faint" delay={base}>
        {fmt(scene.x.min)}
      </Hand>
      <Hand x={RIGHT} y={bottom + 24} size={13} anchor="middle" tone="faint" delay={base}>
        {fmt(scene.x.max)}
      </Hand>
      <Hand x={LEFT - 12} y={TOP + 5} size={13} anchor="end" tone="faint" delay={base}>
        {fmt(scene.y.max)}
      </Hand>
      <Hand x={LEFT - 12} y={bottom + 4} size={13} anchor="end" tone="faint" delay={base}>
        {fmt(scene.y.min)}
      </Hand>

      <g clipPath={`url(#${clipId})`}>
        {shadePath && current.shade ? (
          <Wash
            key={`shade-${frame}`}
            d={shadePath}
            tone={current.shade.tone}
            opacity={0.32}
            delay={at}
          />
        ) : null}
        {(current.bars ?? []).map((bar, index) => {
          const x = px(bar.x);
          const w = Math.max(1, px(bar.x + bar.width) - x);
          const top = py(Math.max(bar.height, 0));
          const h = Math.abs(py(bar.height) - py(0));
          return (
            <g key={`bar-${frame}-${index}`}>
              <Hatch
                x={x + 1}
                y={top + 1}
                w={Math.max(1, w - 2)}
                h={Math.max(1, h - 2)}
                tone={bar.tone}
                gap={6}
                opacity={0.35}
                delay={at + index * 0.02}
              />
              <Ink
                d={`M${x.toFixed(1)} ${py(0).toFixed(1)}V${py(bar.height).toFixed(1)}H${(x + w).toFixed(1)}V${py(0).toFixed(1)}`}
                tone={bar.tone}
                width={1.6}
                delay={at + index * 0.02}
                dur={0.3}
              />
            </g>
          );
        })}
        {scene.curves.map((curve, index) =>
          shown.has(index) ? (
            <Ink
              key={`curve-${index}`}
              d={curvePath(curve.points, px, py)}
              tone={curve.tone}
              width={3}
              delay={base + 0.2 + index * 0.25}
              dur={0.9}
              dashed={curve.dashed ?? false}
            />
          ) : null,
        )}
        {(current.segments ?? []).map((segment, index) => (
          <Ink
            key={`segment-${frame}-${index}`}
            d={roughLine(
              px(segment.from[0]),
              py(segment.from[1]),
              px(segment.to[0]),
              py(segment.to[1]),
            )}
            tone={segment.tone}
            width={2.4}
            delay={at + 0.1 + index * 0.15}
            dashed={segment.dashed ?? false}
          />
        ))}
      </g>

      {scene.curves.map((curve, index) => {
        if (!shown.has(index) || !curve.label) return null;
        const last = curve.points.at(-1)!;
        const y = Math.min(bottom - 4, Math.max(TOP + 12, py(last[1])));
        return (
          <Hand
            key={`curve-label-${index}`}
            x={Math.min(RIGHT - 4, px(last[0]))}
            y={y - 10}
            size={15}
            anchor="end"
            tone={curve.tone}
            delay={base + 0.8}
          >
            {curve.label}
          </Hand>
        );
      })}
      {(current.segments ?? []).map((segment, index) =>
        segment.label ? (
          <Hand
            key={`segment-label-${frame}-${index}`}
            x={px(segment.to[0])}
            y={py(segment.to[1]) - 10}
            size={14}
            anchor="middle"
            tone={segment.tone === 'faint' ? 'ink' : segment.tone}
            delay={at + 0.4}
          >
            {segment.label}
          </Hand>
        ) : null,
      )}
      {(current.points ?? []).map((point, index) => {
        const cx = px(point.x);
        const cy = py(point.y);
        return (
          <g key={`point-${frame}-${index}`}>
            {point.open ? null : (
              <Wash d={roughEllipse(cx, cy, 6, 6)} tone={point.tone} delay={at + 0.2} />
            )}
            {point.open ? (
              <Wash d={roughEllipse(cx, cy, 6, 6)} tone="paper" delay={at + 0.2} />
            ) : null}
            <Ink
              d={roughEllipse(cx, cy, 6.5, 6.5)}
              tone={point.tone}
              width={2.2}
              delay={at + 0.2}
              dur={0.3}
            />
            {point.label ? (
              <Hand
                x={cx + (cx > RIGHT - 90 ? -10 : 10)}
                y={cy - 12}
                size={14}
                anchor={cx > RIGHT - 90 ? 'end' : 'start'}
                tone={point.tone}
                delay={at + 0.35}
              >
                {point.label}
              </Hand>
            ) : null}
          </g>
        );
      })}

      <g key={`chrome-${frame}`}>
        <Board chips={current.board} y={372} delay={at + 0.3} />
        <Say say={current.say} y={current.board?.length ? 418 : 404} delay={at + 0.45} />
      </g>
    </Scene>
  );
}
