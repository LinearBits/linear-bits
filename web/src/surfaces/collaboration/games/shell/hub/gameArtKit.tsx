/** The building blocks every game-art scene draws with. */
import type { ReactElement } from 'react';

/** One scene: `g` namespaces its gradient ids, `animated` switches the motion on. */
export type SceneFn = (g: (s: string) => string, animated: boolean) => ReactElement;

/** An `art-*` motion class, only while the art is animated. */
export const fx = (animated: boolean, cls: string) => (animated ? cls : undefined);

/** Small stars that twinkle in turn. */
export function twinkles(color: string, animated: boolean, points: [number, number, number][]) {
  return (
    <g fill={color}>
      {points.map(([cx, cy, r], i) => (
        <circle
          key={i}
          cx={cx}
          cy={cy}
          r={r}
          className={fx(animated, 'art-twinkle')}
          style={{ animationDelay: `${(i * 0.4).toFixed(2)}s` }}
        />
      ))}
    </g>
  );
}
