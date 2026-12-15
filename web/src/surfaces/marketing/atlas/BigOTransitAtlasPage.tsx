import { useState } from 'react';
import { useSeoRoute } from '@/hooks/useSeoRoute';
import { CtaLink } from '@/surfaces/marketing/home/landingLinks';
import { freeRoomEntryHref } from '@/surfaces/marketing/home/walkRoomHref';
import { BIG_O_LINES, requireMemoryTopic, type BigOLineId } from '@/lib/memory/memoryLanguage';
import './bigOTransitAtlas.css';

type StationDef = Readonly<{
  id: string;
  /** Station on the transit overlay — never a district. */
  name: string;
  /** Registry topic: the guide, district and hall come from the memory language. */
  topicId: string;
  timeComplexity: string;
  spaceComplexity: string;
  description: string;
  lines: readonly BigOLineId[];
}>;

export type Station = StationDef &
  Readonly<{
    /** Hall the topic is walked in. */
    roomTitle: string;
    guide: string;
    district: string;
    /** Room slug (kept for the station data; the CTA opens the free room). */
    slug: string;
  }>;

const LINE_COLORS: Readonly<Record<BigOLineId, { color: string; stroke: string }>> = {
  O1: { color: '#c084fc', stroke: '#a855f7' },
  OlogN: { color: '#34d399', stroke: '#10b981' },
  ON: { color: '#38bdf8', stroke: '#0284c7' },
  ONlogN: { color: '#facc15', stroke: '#eab308' },
  ON2: { color: '#fb923c', stroke: '#ea580c' },
  O2N: { color: '#f87171', stroke: '#dc2626' },
};

export const TRANSIT_LINES = BIG_O_LINES.map((line) => ({
  id: line.id,
  name: `${line.name} ${line.notation}`,
  ...LINE_COLORS[line.id],
}));

const STATION_DEFS: readonly StationDef[] = [
  {
    id: 'two-pointers',
    name: 'Two Pointers Station',
    topicId: 'two-pointers',
    timeComplexity: 'O(N)',
    spaceComplexity: 'O(1)',
    description:
      'Two sentinels converge inward. Invariant ensures every element is examined at most once without nested backtracking.',
    lines: ['ON', 'O1'],
  },
  {
    id: 'binary-search',
    name: 'Bisection Junction',
    topicId: 'binary-search',
    timeComplexity: 'O(log N)',
    spaceComplexity: 'O(1)',
    description:
      'Search space halved every iteration. Monotonic condition guarantees answer is never discarded in the eliminated half.',
    lines: ['OlogN', 'O1'],
  },
  {
    id: 'sliding-window',
    name: 'Expanding Conservatory',
    topicId: 'sliding-window',
    timeComplexity: 'O(N)',
    spaceComplexity: 'O(K)',
    description:
      'Dynamic bounding box. Right pointer advances N times, left pointer advances at most N times: strictly 2N steps.',
    lines: ['ON'],
  },
  {
    id: 'monotonic-stack',
    name: 'Foundry Depot',
    topicId: 'monotonic-stack',
    timeComplexity: 'O(N)',
    spaceComplexity: 'O(N)',
    description:
      'Chute maintains strict slope. Each element pushed once and popped at most once: amortized O(1) per step.',
    lines: ['ON'],
  },
  {
    id: 'prefix-sum',
    name: 'Archives Terminal',
    topicId: 'prefix-sum',
    timeComplexity: 'O(N) build / O(1) query',
    spaceComplexity: 'O(N)',
    description:
      'Precomputed cumulative running sums. Trade space for instant subsegment difference queries.',
    lines: ['ON', 'O1'],
  },
  {
    id: 'graph-bfs',
    name: 'Canal Central Beacon',
    topicId: 'bfs',
    timeComplexity: 'O(V + E)',
    spaceComplexity: 'O(V)',
    description:
      'Ring by ring shortest path traversal. Queue stores frontier; visited set shields against infinite cyclic loops.',
    lines: ['ON'],
  },
  {
    id: 'heap-topk',
    name: 'Priority Overlook',
    topicId: 'heaps',
    timeComplexity: 'O(N log K)',
    spaceComplexity: 'O(K)',
    description:
      'Min-heap maintains K largest elements. Each insertion costs log K height traversal.',
    lines: ['ONlogN'],
  },
  {
    id: 'dynamic-programming',
    name: 'Weavers Crossroads',
    topicId: 'dynamic-programming',
    timeComplexity: 'O(N · W)',
    spaceComplexity: 'O(N · W) or O(W)',
    description:
      'Collapsing exponential decision trees into linear or polynomial DAG state transitions via topological caching.',
    lines: ['ON2'],
  },
];

/** Onboarding room slugs for the topics whose `/start` id differs. */
const WALK_SLUG: Readonly<Record<string, string>> = {
  'dynamic-programming': 'dp',
};

export const ATLAS_STATIONS: readonly Station[] = STATION_DEFS.map((def) => {
  const topic = requireMemoryTopic(def.topicId);
  return {
    ...def,
    roomTitle: topic.hall ?? topic.label,
    guide: topic.guide,
    district: topic.district,
    slug: WALK_SLUG[topic.id] ?? topic.id,
  };
});

/** Lines with at least one station: a chip for an empty line filtered the list to nothing. */
const SERVED_LINES = TRANSIT_LINES.filter((line) =>
  ATLAS_STATIONS.some((station) => station.lines.includes(line.id)),
);

export function BigOTransitAtlasPage() {
  useSeoRoute('big-o-atlas');
  const [selectedStationId, setSelectedStationId] = useState<string>('two-pointers');
  const [activeLineFilter, setActiveLineFilter] = useState<BigOLineId | null>(null);

  const filteredStations = activeLineFilter
    ? ATLAS_STATIONS.filter((s) => s.lines.includes(activeLineFilter))
    : ATLAS_STATIONS;
  const selectedStation =
    filteredStations.find((station) => station.id === selectedStationId) ?? filteredStations[0]!;

  return (
    <div className="atlas-page">
      <header className="atlas-header">
        <div className="atlas-header__wrap">
          <span className="atlas-badge">Visual Algorithm Complexity Map</span>
          <h1 className="atlas-title">BigO City Transit Atlas</h1>
          <p className="atlas-subtitle">
            The Big-O lines are a subway that runs across BigO City&apos;s districts. Every station
            sits in the district of the data structure it runs on.
          </p>

          <div className="atlas-lines-legend" role="toolbar" aria-label="Transit line filter">
            <button
              type="button"
              aria-pressed={activeLineFilter === null}
              className={`atlas-line-chip ${activeLineFilter === null ? 'is-active' : ''}`}
              onClick={() => setActiveLineFilter(null)}
            >
              All Lines
            </button>
            {SERVED_LINES.map((line) => (
              <button
                key={line.id}
                type="button"
                aria-pressed={activeLineFilter === line.id}
                className={`atlas-line-chip ${activeLineFilter === line.id ? 'is-active' : ''}`}
                style={{ '--line-color': line.color } as React.CSSProperties}
                onClick={() => setActiveLineFilter(activeLineFilter === line.id ? null : line.id)}
              >
                <span className="atlas-line-dot" style={{ backgroundColor: line.color }} />
                <span>{line.name}</span>
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className="atlas-body">
        <section className="atlas-map-container" aria-label="Transit Map Schematic">
          <div className="atlas-map-frame">
            {/* The station nodes are options, which need a listbox to belong to. */}
            <svg
              className="atlas-map-svg"
              viewBox="0 0 800 480"
              preserveAspectRatio="xMidYMid meet"
              role="listbox"
              aria-label="Stations on the map"
            >
              {/* Background transit grid */}
              <defs>
                <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
                  <path
                    d="M 40 0 L 0 0 0 40"
                    fill="none"
                    stroke="rgba(255,255,255,0.03)"
                    strokeWidth="1"
                  />
                </pattern>
              </defs>
              <rect width="800" height="480" fill="url(#grid)" />

              {/* Transit Tracks */}
              {/* O(1) Purple Track */}
              <path
                d="M 80 120 L 720 120"
                stroke="#a855f7"
                strokeWidth="6"
                strokeLinecap="round"
                opacity="0.7"
              />
              {/* O(log N) Green Track */}
              <path
                d="M 120 120 L 280 240 L 440 240"
                stroke="#10b981"
                strokeWidth="6"
                strokeLinecap="round"
                opacity="0.7"
              />
              {/* O(N) Blue Main Line */}
              <path d="M 80 240 L 720 240" stroke="#0284c7" strokeWidth="8" strokeLinecap="round" />
              {/* O(N log N) Gold Track */}
              <path
                d="M 300 240 L 460 360 L 720 360"
                stroke="#eab308"
                strokeWidth="6"
                strokeLinecap="round"
                opacity="0.7"
              />
              {/* O(N^2) Orange Loop */}
              <path
                d="M 480 360 L 640 420"
                stroke="#ea580c"
                strokeWidth="6"
                strokeLinecap="round"
                opacity="0.7"
              />

              {/* Station Markers */}
              {ATLAS_STATIONS.map((station, index) => {
                if (!filteredStations.includes(station)) return null;
                // Layout station coordinates schematically
                const positions = [
                  { cx: 160, cy: 240 }, // Two Pointers
                  { cx: 280, cy: 240 }, // Binary Search
                  { cx: 400, cy: 240 }, // Sliding Window
                  { cx: 520, cy: 240 }, // Monotonic Stack
                  { cx: 640, cy: 240 }, // Prefix Sum
                  { cx: 200, cy: 300 }, // Graph BFS
                  { cx: 500, cy: 360 }, // Heap
                  { cx: 640, cy: 420 }, // DP
                ];
                const pos = positions[index] || { cx: 100 + index * 80, cy: 200 };
                const isSelected = station.id === selectedStation.id;

                return (
                  <g
                    key={station.id}
                    role="option"
                    tabIndex={0}
                    aria-selected={isSelected}
                    aria-label={`${station.name} (${station.timeComplexity})`}
                    className={`atlas-station-node ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => setSelectedStationId(station.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedStationId(station.id);
                      }
                    }}
                    style={{ cursor: 'pointer' }}
                  >
                    <circle
                      cx={pos.cx}
                      cy={pos.cy}
                      r={isSelected ? 14 : 9}
                      fill={isSelected ? '#38bdf8' : '#09090b'}
                      stroke={isSelected ? '#ffffff' : '#38bdf8'}
                      strokeWidth={isSelected ? 4 : 2}
                    />
                    <text
                      x={pos.cx}
                      y={pos.cy - 16}
                      fill={isSelected ? '#38bdf8' : '#e4e4e7'}
                      fontSize={isSelected ? 13 : 11}
                      fontWeight={isSelected ? 'bold' : 'normal'}
                      textAnchor="middle"
                    >
                      {station.name}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </section>

        <section
          className="atlas-station-detail-card"
          aria-label="Selected Station Details"
          aria-live="polite"
        >
          <div className="atlas-station-header">
            <div>
              <span className="atlas-station-category">
                Guide: {selectedStation.guide} · {selectedStation.district}
              </span>
              <h2 className="atlas-station-title">{selectedStation.roomTitle}</h2>
            </div>
            <div className="atlas-complexity-pill-group">
              <span className="atlas-pill atlas-pill--time">
                Time: {selectedStation.timeComplexity}
              </span>
              <span className="atlas-pill atlas-pill--space">
                Space: {selectedStation.spaceComplexity}
              </span>
            </div>
          </div>

          <p className="atlas-station-desc">{selectedStation.description}</p>

          <div className="atlas-station-actions">
            <CtaLink
              href={freeRoomEntryHref({ ref: 'big_o_atlas' })}
              className="atlas-walk-btn"
              ariaLabel="Try the free room: Two Sum"
            >
              Try the free room: Two Sum (3 min) →
            </CtaLink>
          </div>
        </section>

        <section className="atlas-stations-list-section">
          <h3 className="section-title">Stations on this Network ({filteredStations.length})</h3>
          <div className="stations-grid">
            {filteredStations.map((st) => (
              <button
                key={st.id}
                type="button"
                aria-pressed={st.id === selectedStation.id}
                className={`station-list-card ${st.id === selectedStation.id ? 'is-active' : ''}`}
                onClick={() => setSelectedStationId(st.id)}
              >
                <div className="station-list-card__head">
                  <span className="station-list-card__title">{st.name}</span>
                  <span className="station-list-card__time">{st.timeComplexity}</span>
                </div>
                <div className="station-list-card__room">
                  {st.roomTitle} · {st.district}
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
