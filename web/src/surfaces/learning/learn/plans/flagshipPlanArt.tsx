import type { ReactElement, ReactNode } from 'react';

const LINE = 'var(--plan-art-line)';
const SHAPE = 'var(--plan-art-shape)';
const PAPER = 'var(--plan-art-paper)';

export function renderCore75Art(bg: ReactNode, sparkles: ReactNode): ReactElement {
  return (
    <>
      {bg}
      <g fill="none" strokeWidth="2.5" strokeLinecap="round" style={{ stroke: LINE }}>
        <path d="M160 44 L112 88 L88 138" />
        <path d="M160 44 L208 88 L232 138" />
        <path d="M112 88 L160 124 L208 88" />
        <path d="M160 124 L160 160" />
      </g>
      {(
        [
          [160, 44, true],
          [112, 88, true],
          [208, 88, true],
          [88, 138, false],
          [160, 124, true],
          [232, 138, false],
          [160, 160, false],
        ] as const
      ).map(([cx, cy, filled]) => (
        <circle
          key={`${cx}-${cy}`}
          cx={cx}
          cy={cy}
          r="11"
          strokeWidth="2"
          style={{ fill: filled ? SHAPE : PAPER, stroke: filled ? PAPER : LINE }}
        />
      ))}
      {sparkles}
    </>
  );
}

export function renderInterview150Art(bg: ReactNode, sparkles: ReactNode): ReactElement {
  return (
    <>
      {bg}
      {[0, 1, 2].map((row) => (
        <g key={row}>
          <rect
            x={72 + row * 12}
            y={46 + row * 38}
            width={176 - row * 24}
            height="24"
            rx="10"
            strokeWidth="1.5"
            style={{ fill: row === 0 ? SHAPE : PAPER, stroke: row === 0 ? PAPER : LINE }}
          />
          <rect
            x={86 + row * 12}
            y={54 + row * 38}
            width={row === 0 ? 96 : row === 1 ? 68 : 44}
            height="8"
            rx="4"
            fillOpacity={row === 0 ? '0.85' : '0.65'}
            style={{ fill: row === 0 ? PAPER : SHAPE }}
          />
        </g>
      ))}
      {sparkles}
    </>
  );
}

export function flagshipPlanScenes(
  renderBg: (id: string) => ReactNode,
  renderTwinkles: (
    animated: boolean,
    pts: ReadonlyArray<readonly [number, number, number]>,
  ) => ReactNode,
): Record<string, (g: (s: string) => string, animated: boolean) => ReactElement> {
  return {
    'linearbits-75': (g, a) =>
      renderCore75Art(
        renderBg(g('bg')),
        renderTwinkles(a, [
          [64, 58, 2.5],
          [254, 58, 2.5],
        ]),
      ),
    'linearbits-150': (g, a) =>
      renderInterview150Art(
        renderBg(g('bg')),
        renderTwinkles(a, [
          [54, 152, 2.5],
          [266, 48, 2.5],
        ]),
      ),
  };
}
