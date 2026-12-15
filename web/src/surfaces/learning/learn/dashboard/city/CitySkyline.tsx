import type { ReactElement } from 'react';
import { clamp } from '@/lib/utils/clamp';
import './dashboard-city.css';

/**
 * The strip's horizon: a deterministic block of rooftops whose lit windows
 * track the readiness score, so the masthead literally brightens as the
 * learner gets closer to interview-ready. Pure decoration — aria-hidden,
 * zero listeners, no animation — and deterministic on purpose so snapshots
 * and hydration never flicker.
 */
const BUILDINGS = [22, 34, 18, 46, 28, 52, 24, 38, 30, 58, 26, 42, 20, 48, 32, 36, 22, 54];
const BUILDING_STEP = 52;
const VIEW_H = 64;

export function CitySkyline({ readiness }: { readiness: number }) {
  const lit = clamp(readiness, 0, 100);
  const windows: ReactElement[] = [];
  const blocks = BUILDINGS.map((height, index) => {
    const x = index * BUILDING_STEP;
    const rows = Math.floor(height / 12);
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < 2; col += 1) {
        // Stable pseudo-order: window k lights up once readiness passes its
        // rank, so the city fills in the same sequence every visit.
        const rank = ((index * 7 + row * 3 + col * 5) % 20) * 5;
        if (rank >= lit) continue;
        windows.push(
          <rect
            key={`w-${index}-${row}-${col}`}
            x={x + 9 + col * 15}
            y={VIEW_H - height + 6 + row * 11}
            width={6}
            height={5}
            rx={1}
            className="city-skyline__window"
          />,
        );
      }
    }
    return (
      <rect
        key={`b-${index}`}
        x={x}
        y={VIEW_H - height}
        width={BUILDING_STEP - 8}
        height={height}
        className="city-skyline__block"
        data-deep={index % 4 === 0 ? 'true' : undefined}
      />
    );
  });

  return (
    <svg
      className="city-skyline"
      viewBox={`0 0 ${BUILDINGS.length * BUILDING_STEP} ${VIEW_H}`}
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      focusable="false"
    >
      {blocks}
      {windows}
    </svg>
  );
}
