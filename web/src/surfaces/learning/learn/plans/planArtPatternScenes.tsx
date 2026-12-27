import {
  ACCENT,
  fx,
  LINE,
  PAPER,
  SceneBg,
  SHAPE,
  SPARK,
  twinkles,
  type SceneFn,
} from './planArtPrimitives';

const GRID_CELLS = Array.from({ length: 16 }, (_, index) => ({
  x: 98 + (index % 4) * 32,
  y: 38 + Math.floor(index / 4) * 32,
  passed: Math.floor(index / 4) + (index % 4) <= 3,
}));

export const PATTERN_PLAN_SCENES: Record<string, SceneFn> = {
  // First Two Weeks: fourteen days on a page, the first few already done.
  'first-two-weeks': (g, a) => (
    <>
      <SceneBg id={g('bg')} />
      <rect x="66" y="44" width="188" height="116" rx="14" style={{ fill: PAPER }} />
      <rect x="66" y="44" width="188" height="24" rx="12" style={{ fill: SHAPE }} />
      {Array.from({ length: 14 }, (_, day) => (
        <rect
          key={day}
          x={80 + (day % 7) * 23}
          y={82 + Math.floor(day / 7) * 34}
          width="18"
          height="22"
          rx="5"
          style={{ fill: day < 5 ? ACCENT : LINE }}
          fillOpacity={day < 5 ? 0.9 : 0.35}
        />
      ))}
      <path
        d="M176 92l5 5 9-11"
        fill="none"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ stroke: PAPER }}
      />
      {twinkles(a, [
        [44, 60, 3],
        [276, 82, 3],
        [270, 150, 2.5],
      ])}
    </>
  ),
  // Linked Lists, Stacks & Queues: linked cars above a pile of plates.
  'linked-lists-stacks-queues': (g, a) => (
    <>
      <SceneBg id={g('bg')} />
      <g fill="none" strokeWidth="4" strokeLinecap="round" style={{ stroke: LINE }}>
        <path d="M94 68H124M172 68H202" />
        <path d="M116 60l8 8-8 8M194 60l8 8-8 8" strokeLinejoin="round" />
      </g>
      {[46, 124, 202].map((x, index) => (
        <g key={x}>
          <rect
            x={x}
            y="46"
            width="48"
            height="44"
            rx="10"
            style={{ fill: SHAPE }}
            fillOpacity={0.6 + index * 0.2}
          />
          <circle cx={x + 24} cy="68" r="7" style={{ fill: PAPER }} />
        </g>
      ))}
      <g style={{ fill: SHAPE }}>
        <rect x="112" y="156" width="96" height="14" rx="7" />
        <rect x="118" y="138" width="84" height="14" rx="7" fillOpacity="0.75" />
      </g>
      <rect
        x="124"
        y="116"
        width="72"
        height="14"
        rx="7"
        className={fx(a, 'plan-art-float')}
        style={{ fill: SPARK }}
      />
      {twinkles(a, [
        [274, 60, 3],
        [84, 146, 2.5],
      ])}
    </>
  ),
  // Strings & Hash Maps: letters dropping into labeled drawers.
  'strings-hash-maps': (g, a) => (
    <>
      <SceneBg id={g('bg')} />
      <rect x="82" y="96" width="156" height="76" rx="12" style={{ fill: SHAPE }} />
      {[92, 142, 192].map((x) => (
        <g key={x}>
          <rect x={x} y="106" width="38" height="56" rx="7" style={{ fill: PAPER }} />
          <rect x={x + 12} y="128" width="14" height="5" rx="2.5" style={{ fill: LINE }} />
        </g>
      ))}
      <g
        className={fx(a, 'plan-art-float')}
        fontSize="26"
        fontWeight="800"
        textAnchor="middle"
        style={{ fill: SPARK, fontFamily: 'inherit' }}
      >
        <text x="111" y="72">
          a
        </text>
        <text x="161" y="56">
          b
        </text>
        <text x="211" y="78">
          c
        </text>
      </g>
      {twinkles(a, [
        [60, 76, 3],
        [262, 58, 3],
      ])}
    </>
  ),
  // Intervals & Greedy Choices: overlapping bars, one chosen set lit.
  'intervals-greedy': (g, a) => (
    <>
      <SceneBg id={g('bg')} />
      <path
        d="M48 166H272"
        strokeWidth="3"
        strokeLinecap="round"
        style={{ stroke: LINE }}
        fill="none"
      />
      <g style={{ fill: SHAPE }} fillOpacity="0.45">
        <rect x="84" y="78" width="104" height="18" rx="9" />
        <rect x="150" y="50" width="86" height="18" rx="9" />
      </g>
      <g className={fx(a, 'plan-art-float')} style={{ fill: ACCENT }}>
        <rect x="54" y="112" width="62" height="20" rx="10" />
        <rect x="124" y="112" width="58" height="20" rx="10" />
        <rect x="190" y="112" width="74" height="20" rx="10" />
      </g>
      <g strokeWidth="2" strokeDasharray="3 6" style={{ stroke: LINE }}>
        <path d="M120 40V160M186 40V160" />
      </g>
      {twinkles(a, [
        [62, 56, 3],
        [262, 74, 3],
      ])}
    </>
  ),
  // Prefix Sums & Matrices: a grid with the corner already added up.
  'prefix-sums-matrices': (g, a) => (
    <>
      <SceneBg id={g('bg')} />
      {GRID_CELLS.map((cell) => (
        <rect
          key={`${cell.x}-${cell.y}`}
          x={cell.x}
          y={cell.y}
          width="28"
          height="28"
          rx="6"
          style={{ fill: cell.passed ? SHAPE : PAPER }}
          fillOpacity={cell.passed ? 0.8 : 0.9}
        />
      ))}
      <path
        d="M112 52H208V148"
        fill="none"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="2 9"
        className={fx(a, 'plan-art-twinkle')}
        style={{ stroke: SPARK }}
      />
      {twinkles(a, [
        [66, 64, 3],
        [254, 140, 3],
      ])}
    </>
  ),
  // Data Structure Design: a cabinet of parts with one drawer pulled out.
  'design-streams': (g, a) => (
    <>
      <SceneBg id={g('bg')} />
      <rect x="96" y="36" width="104" height="136" rx="12" style={{ fill: SHAPE }} />
      <g style={{ fill: PAPER }}>
        <rect x="106" y="46" width="84" height="32" rx="6" />
        <rect x="106" y="130" width="84" height="32" rx="6" />
      </g>
      <g className={fx(a, 'plan-art-float')}>
        <rect x="126" y="88" width="98" height="32" rx="6" style={{ fill: SPARK }} />
        <circle cx="175" cy="104" r="4" style={{ fill: SHAPE }} />
      </g>
      <g style={{ fill: LINE }}>
        <circle cx="148" cy="62" r="4" />
        <circle cx="148" cy="146" r="4" />
      </g>
      {twinkles(a, [
        [72, 70, 3],
        [246, 66, 3],
        [240, 150, 2.5],
      ])}
    </>
  ),
};
