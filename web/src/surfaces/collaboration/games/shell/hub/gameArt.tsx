/**
 * Vibrant hero art for each game — hand-drawn inline SVG scenes (no external
 * assets, no lottie dependency, CSP-safe). Each fills its panel like a photo
 * (`preserveAspectRatio="slice"`), themes to the game's accent, and comes
 * alive with the `art-*` keyframes (auto-disabled under reduced-motion).
 *
 * Gradient ids are namespaced per instance via useId so many cards can render
 * the same scene without id collisions.
 */
import { useId, type ReactElement } from 'react';
import { fx, twinkles, type SceneFn } from './gameArtKit';
import { PARTY_SCENES } from './gameArtPartyScenes';
import { PUZZLE_SCENES } from './gameArtPuzzleScenes';

interface GameArtProps {
  gameId: string;
  className?: string;
  /** Apply the floating/twinkling motion. Off for tiny/dense thumbnails. */
  animated?: boolean;
}

export function GameArt({ gameId, className, animated = true }: GameArtProps) {
  const raw = useId().replace(/:/g, '');
  const g = (s: string) => `${raw}-${s}`;
  return (
    <svg
      viewBox="0 0 320 200"
      className={className}
      preserveAspectRatio="xMidYMid slice"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-hidden="true"
    >
      {SCENES[gameId]?.(g, animated) ?? defaultScene(g, animated)}
    </svg>
  );
}

const SCENES: Record<string, SceneFn> = { ...PARTY_SCENES, ...PUZZLE_SCENES };

function defaultScene(g: (s: string) => string, a: boolean): ReactElement {
  return (
    <>
      <defs>
        <linearGradient id={g('bg')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#22d3ee" />
          <stop offset="1" stopColor="#0e7490" />
        </linearGradient>
      </defs>
      <rect width="320" height="200" fill={`url(#${g('bg')})`} />
      <g className={fx(a, 'art-float')} fill="#fff" fillOpacity="0.9">
        <rect x="128" y="72" width="64" height="56" rx="12" />
        <circle cx="146" cy="98" r="6" fill="#0e7490" />
        <circle cx="174" cy="98" r="6" fill="#0e7490" />
      </g>
      {twinkles('#cffafe', a, [
        [60, 50, 3],
        [260, 60, 2.5],
        [160, 168, 2.5],
      ])}
    </>
  );
}
