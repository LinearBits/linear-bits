import { useId } from 'react';
import type {
  AlgorithmMemoryDistrict,
  AlgorithmMemoryFamily,
} from '@/surfaces/learning/learn/memory-scenes/memoryHubTypes';

const POINTS = [
  [184, 134],
  [310, 70],
  [434, 154],
  [558, 92],
] as const;

function compactLabel(value: string): string {
  return value.length > 13 ? `${value.slice(0, 12)}…` : value;
}

const HEROES = {
  backtracking: { name: 'mouse hero', ears: 'round', mark: '↶' },
  graphs: { name: 'raccoon hero', ears: 'pointed', mark: '◎' },
  'binary-search': { name: 'owl hero', ears: 'pointed', mark: '½' },
  greedy: { name: 'fox hero', ears: 'pointed', mark: '✓' },
  'sliding-window': { name: 'snail hero', ears: 'feelers', mark: '↔' },
  sorting: { name: 'penguin hero', ears: 'flat', mark: '⇅' },
  intervals: { name: 'giraffe hero', ears: 'horns', mark: '∪' },
  'prefix-sum': { name: 'beaver hero', ears: 'round', mark: 'Σ' },
  math: { name: 'rabbit hero', ears: 'long', mark: 'x²' },
  'streams-io': { name: 'otter hero', ears: 'round', mark: '≈' },
} as const;

function DoodleHero({ family }: { family: AlgorithmMemoryFamily }) {
  const hero = HEROES[family.id];
  return (
    <g className="algorithm-memory-world-map__hero" transform="translate(78 104)">
      <path d="M-20 20Q-55 33-42 70Q-18 58 2 36Z" className="algorithm-memory-world-map__cape" />
      {hero.ears === 'round' ? (
        <>
          <circle cx="-13" cy="-18" r="8" />
          <circle cx="13" cy="-18" r="8" />
        </>
      ) : null}
      {hero.ears === 'pointed' ? <path d="M-17-10L-18-35-3-20M17-10L18-35 3-20" /> : null}
      {hero.ears === 'long' ? <path d="M-11-14C-23-51-7-58-2-18M11-14C23-51 7-58 2-18" /> : null}
      {hero.ears === 'feelers' ? (
        <path d="M-12-14Q-23-35-31-29M12-14Q23-35 31-29M-33-29h4M29-29h4" />
      ) : null}
      {hero.ears === 'horns' ? <path d="M-12-15v-21M12-15v-21M-16-36h8M8-36h8" /> : null}
      <circle cy="-1" r="22" className="algorithm-memory-world-map__hero-head" />
      <path
        d="M-17 18Q-24 65 0 73Q24 65 17 18Z"
        className="algorithm-memory-world-map__hero-body"
      />
      <circle cx="-8" cy="-4" r="2.4" className="algorithm-memory-world-map__hero-eye" />
      <circle cx="8" cy="-4" r="2.4" className="algorithm-memory-world-map__hero-eye" />
      <path d="M-5 7Q0 12 5 7M-13 30L-31 46M13 30L35 16M35 16l-5 1M35 16l-2 5" />
      <circle cy="39" r="12" className="algorithm-memory-world-map__hero-badge" />
      <text y="43" textAnchor="middle" className="algorithm-memory-world-map__hero-mark">
        {hero.mark}
      </text>
      <path d="M-9 71v12M9 71v12" />
    </g>
  );
}

export function AlgorithmMemoryWorldMap({
  family,
  activeDistrict,
  itemTitle,
}: {
  family: AlgorithmMemoryFamily;
  activeDistrict: AlgorithmMemoryDistrict;
  itemTitle: string;
}) {
  const accessibleId = useId().replace(/:/g, '');
  const titleId = `${accessibleId}-title`;
  const descriptionId = `${accessibleId}-description`;
  const hero = HEROES[family.id];

  return (
    <svg
      className="algorithm-memory-world-map"
      viewBox="0 0 640 226"
      role="img"
      aria-labelledby={`${titleId} ${descriptionId}`}
      data-algorithm-memory-world={family.id}
      data-active-district={activeDistrict.id}
    >
      <title id={titleId}>{itemTitle} animal-hero memory map</title>
      <desc id={descriptionId}>
        A caped {hero.name} points toward four connected memory districts. {activeDistrict.title} is
        circled as the schema for {itemTitle}.
      </desc>
      <rect
        x="3"
        y="3"
        width="634"
        height="220"
        rx="22"
        className="algorithm-memory-world-map__paper"
      />
      <DoodleHero family={family} />
      <path
        d={`M${POINTS.map(([x, y]) => `${x} ${y}`).join('L')}`}
        className="algorithm-memory-world-map__route"
      />
      <path d="M117 121Q145 96 165 124" className="algorithm-memory-world-map__route-arrow" />
      {family.districts.map((district, index) => {
        const [x, y] = POINTS[index] ?? POINTS[0];
        const active = district.id === activeDistrict.id;
        return (
          <g
            key={district.id}
            transform={`translate(${x} ${y})`}
            data-world-district={district.id}
            data-active={active || undefined}
          >
            {active ? (
              <>
                <ellipse
                  rx="38"
                  ry="35"
                  transform="rotate(-5)"
                  className="algorithm-memory-world-map__scratch"
                />
                <ellipse
                  rx="42"
                  ry="32"
                  transform="rotate(4)"
                  className="algorithm-memory-world-map__scratch algorithm-memory-world-map__scratch--echo"
                />
              </>
            ) : null}
            <circle r="24" className="algorithm-memory-world-map__node" />
            <text y="6" textAnchor="middle" className="algorithm-memory-world-map__number">
              {String(index + 1).padStart(2, '0')}
            </text>
            <text y="51" textAnchor="middle" className="algorithm-memory-world-map__label">
              {compactLabel(district.shortTitle).toUpperCase()}
            </text>
          </g>
        );
      })}
      <g transform="translate(154 18)" className="algorithm-memory-world-map__title-ribbon">
        <rect width="332" height="25" rx="12.5" />
        <text x="166" y="17" textAnchor="middle">
          {compactLabel(itemTitle).toUpperCase()} · HERO SCHEMA
        </text>
      </g>
      <path d="M24 28q22-13 44 0t44 0" className="algorithm-memory-world-map__scribble" />
      <path d="M524 198q22-13 44 0t44 0" className="algorithm-memory-world-map__scribble" />
    </svg>
  );
}
