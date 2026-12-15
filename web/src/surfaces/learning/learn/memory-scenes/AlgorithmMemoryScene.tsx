import { memo, useId, type ReactNode } from 'react';
import type { Item } from '@/content/types';
import type { AlgorithmMemoryFamilyId } from './memoryHubTypes';

type AlgorithmMemorySceneProps = {
  item: Item;
  familyId: AlgorithmMemoryFamilyId;
  revealed?: boolean;
  phase?: AlgorithmMemoryPhase;
  guided?: boolean;
  decorative?: boolean;
  districtLabel?: string;
};

export type AlgorithmMemoryPhase = 'spot' | 'predict' | 'reveal';

type SceneProps = {
  revealed: boolean;
};

type SceneMeta = {
  key: string;
  cue: string;
  reveal: string;
};

type ScratchTarget = {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  label: string;
};

const INK = '#111418';
const PAPER = '#fffef9';
const SOFT = '#f1f0e9';

export const ALGORITHM_MEMORY_SCENE_META = {
  backtracking: {
    key: 'mouse-maze-undo',
    cue: 'A caped mouse reaches a choice fork with two uncertain tunnels.',
    reveal: 'The dead tunnel is crossed out and the mouse rewinds to take the surviving branch.',
  },
  graphs: {
    key: 'raccoon-signal-network',
    cue: 'A raccoon messenger faces a network of unvisited relay towers.',
    reveal: 'A frontier wave visits each tower once and leaves a bold route to the destination.',
  },
  'binary-search': {
    key: 'owl-halving-library',
    cue: 'An owl librarian watches a full ordered shelf and marks its middle drawer.',
    reveal: 'Discarded halves fade away until one target drawer remains.',
  },
  greedy: {
    key: 'fox-clock-market',
    cue: 'A fox sees several overlapping clocks and must make one local choice.',
    reveal: 'The earliest-finishing clocks form a complete schedule while overlaps are rejected.',
  },
  'sliding-window': {
    key: 'snail-window-carriage',
    cue: 'A snail conductor surrounds a long run of tiles with a movable carriage.',
    reveal: 'The right edge grows, then the left edge shrinks until the carriage is valid.',
  },
  sorting: {
    key: 'penguin-swap-parade',
    cue: 'A penguin marshal finds one inverted pair in a scrambled parade.',
    reveal: 'The pair swaps and the parade snaps into increasing order.',
  },
  intervals: {
    key: 'giraffe-ticket-merge',
    cue: 'A giraffe stationmaster finds train tickets whose time bands overlap.',
    reveal: 'Touching bands fuse into one continuous ticket while the separate trip stays apart.',
  },
  'prefix-sum': {
    key: 'beaver-ledger-bridge',
    cue: 'A beaver records each new crate total in a running ledger.',
    reveal: 'Two ledger posts are subtracted to expose the sum of the crates between them.',
  },
  math: {
    key: 'rabbit-power-ladder',
    cue: 'A rabbit magician faces a huge exponent and an impossibly tall multiplication stack.',
    reveal: 'Repeated squaring turns the exponent into a short binary power ladder.',
  },
  'streams-io': {
    key: 'otter-one-bucket-stream',
    cue: 'An otter receives an endless river of records with nowhere to store the whole stream.',
    reveal: 'One bounded bucket is processed and released before the next record arrives.',
  },
} as const satisfies Record<AlgorithmMemoryFamilyId, SceneMeta>;

export const ALGORITHM_MEMORY_SCRATCH_TARGETS = {
  backtracking: {
    cx: 197,
    cy: 115,
    rx: 31,
    ry: 35,
    label: 'the choice fork',
  },
  graphs: {
    cx: 286,
    cy: 116,
    rx: 34,
    ry: 35,
    label: 'the frontier node and its edges',
  },
  'binary-search': {
    cx: 352,
    cy: 112,
    rx: 64,
    ry: 55,
    label: 'the middle drawer and surviving half',
  },
  greedy: {
    cx: 172,
    cy: 105,
    rx: 42,
    ry: 45,
    label: 'the earliest-finishing clock',
  },
  'sliding-window': {
    cx: 334,
    cy: 123,
    rx: 185,
    ry: 45,
    label: 'the left and right window boundaries',
  },
  sorting: {
    cx: 230,
    cy: 116,
    rx: 71,
    ry: 72,
    label: 'the inverted pair',
  },
  intervals: {
    cx: 292,
    cy: 107,
    rx: 43,
    ry: 49,
    label: 'the overlap seam',
  },
  'prefix-sum': {
    cx: 299,
    cy: 124,
    rx: 119,
    ry: 55,
    label: 'the two prefix endpoints',
  },
  math: {
    cx: 316,
    cy: 106,
    rx: 67,
    ry: 65,
    label: 'the selected power nodes',
  },
  'streams-io': {
    cx: 315,
    cy: 124,
    rx: 45,
    ry: 49,
    label: 'the active record and bounded buffer',
  },
} as const satisfies Record<AlgorithmMemoryFamilyId, ScratchTarget>;

function ScratchFocus({
  familyId,
  phase,
}: {
  familyId: AlgorithmMemoryFamilyId;
  phase: AlgorithmMemoryPhase;
}) {
  const target = ALGORITHM_MEMORY_SCRATCH_TARGETS[familyId];
  const dash = phase === 'spot' ? '8 8' : phase === 'predict' ? '18 5' : undefined;
  const marker = phase === 'spot' ? '?' : phase === 'predict' ? '→' : '✓';

  return (
    <g
      aria-hidden="true"
      className={`algorithm-memory-scratch algorithm-memory-scratch--${phase}`}
      data-memory-indicator="scratch-circle"
      data-scratch-phase={phase}
      data-scratch-target={target.label}
    >
      <ellipse
        className="algorithm-memory-scratch__ring algorithm-memory-scratch__ring--outer"
        cx={target.cx}
        cy={target.cy}
        rx={target.rx}
        ry={target.ry}
        fill="none"
        stroke={INK}
        strokeDasharray={dash}
        strokeWidth={phase === 'reveal' ? 4 : 3}
        transform={`rotate(-3 ${target.cx} ${target.cy})`}
      />
      <ellipse
        className="algorithm-memory-scratch__ring algorithm-memory-scratch__ring--inner"
        cx={target.cx + 2}
        cy={target.cy - 1}
        rx={Math.max(8, target.rx - 5)}
        ry={Math.max(8, target.ry - 4)}
        fill="none"
        opacity={phase === 'spot' ? 0.48 : 0.72}
        stroke={INK}
        strokeDasharray={dash}
        strokeWidth="2"
        transform={`rotate(2 ${target.cx + 2} ${target.cy - 1})`}
      />
      <g
        className="algorithm-memory-scratch__marker"
        transform={`translate(${Math.min(578, target.cx + target.rx - 3)} ${Math.max(
          48,
          target.cy - target.ry + 2,
        )})`}
      >
        <circle r="13" fill={phase === 'reveal' ? INK : PAPER} stroke={INK} strokeWidth="2.5" />
        <text
          y="5"
          fill={phase === 'reveal' ? PAPER : INK}
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          fontSize="15"
          fontWeight="900"
          textAnchor="middle"
        >
          {marker}
        </text>
      </g>
    </g>
  );
}

function Arrow({
  from,
  to,
  dashed = false,
  bold = false,
}: {
  from: [number, number];
  to: [number, number];
  dashed?: boolean;
  bold?: boolean;
}) {
  const [x1, y1] = from;
  const [x2, y2] = to;
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const tip = 9;
  const leftX = x2 - Math.cos(angle - Math.PI / 6) * tip;
  const leftY = y2 - Math.sin(angle - Math.PI / 6) * tip;
  const rightX = x2 - Math.cos(angle + Math.PI / 6) * tip;
  const rightY = y2 - Math.sin(angle + Math.PI / 6) * tip;
  return (
    <g>
      <path
        d={`M${x1} ${y1}L${x2} ${y2}`}
        fill="none"
        stroke={INK}
        strokeDasharray={dashed ? '6 7' : undefined}
        strokeWidth={bold ? 4 : 2}
      />
      <path
        d={`M${leftX} ${leftY}L${x2} ${y2}L${rightX} ${rightY}`}
        fill="none"
        stroke={INK}
        strokeWidth={bold ? 4 : 2}
      />
    </g>
  );
}

function Caption({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  return (
    <text
      x={x}
      y={y}
      fill={INK}
      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
      fontSize="12"
      fontWeight="750"
      letterSpacing="0.08em"
      textAnchor="middle"
    >
      {children}
    </text>
  );
}

function Critter({
  x,
  y,
  ears = 'round',
  tall = false,
}: {
  x: number;
  y: number;
  ears?: 'round' | 'pointed' | 'long';
  tall?: boolean;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M-9 22C-34 31-37 54-20 62C-7 51 3 38 10 27Z" fill={INK} />
      {ears === 'round' ? (
        <>
          <circle cx="-12" cy="-14" r="8" fill={PAPER} stroke={INK} strokeWidth="3" />
          <circle cx="12" cy="-14" r="8" fill={PAPER} stroke={INK} strokeWidth="3" />
        </>
      ) : null}
      {ears === 'pointed' ? (
        <path d="M-16-10L-18-34-4-20M16-10L18-34 4-20" fill={PAPER} stroke={INK} strokeWidth="3" />
      ) : null}
      {ears === 'long' ? (
        <path
          d="M-11-12C-23-48-7-55-2-17M11-12C23-48 7-55 2-17"
          fill={PAPER}
          stroke={INK}
          strokeWidth="3"
        />
      ) : null}
      <circle cx="0" cy="-1" r="20" fill={PAPER} stroke={INK} strokeWidth="3" />
      <path
        d={tall ? 'M-14 17Q-22 71 0 78Q22 71 14 17Z' : 'M-14 17Q-20 55 0 62Q20 55 14 17Z'}
        fill={PAPER}
        stroke={INK}
        strokeWidth="3"
      />
      <circle cx="-7" cy="-3" r="2.5" fill={INK} />
      <circle cx="7" cy="-3" r="2.5" fill={INK} />
      <path d="M-5 7Q0 12 5 7M-12 27L-28 42M12 27L28 42" fill="none" stroke={INK} strokeWidth="3" />
      <path d={tall ? 'M-8 76V87M8 76V87' : 'M-8 60V71M8 60V71'} stroke={INK} strokeWidth="3" />
      <path d="M-1 28V41M-7 35-1 41 5 35" fill="none" stroke={INK} strokeWidth="2" />
    </g>
  );
}

function BacktrackingScene({ revealed }: SceneProps) {
  return (
    <g data-scene-content="backtracking">
      <Critter x={102} y={105} ears="round" />
      <circle cx="197" cy="115" r="7" fill={INK} />
      <path d="M197 115L291 58M197 115L291 172" fill="none" stroke={INK} strokeWidth="4" />
      <path d="M291 58L366 58M291 172L386 172" fill="none" stroke={INK} strokeWidth="4" />
      <path d="M360 44L374 72M374 44L360 72" stroke={INK} strokeWidth="5" />
      <path
        d="M386 157l6 13 14 2-10 10 3 14-13-7-13 7 3-14-10-10 14-2Z"
        fill={PAPER}
        stroke={INK}
        strokeWidth="3"
      />
      {!revealed ? (
        <>
          <Arrow from={[132, 122]} to={[188, 116]} dashed />
          <path
            d="M207 105Q251 70 290 60M207 126Q251 157 289 170"
            fill="none"
            stroke={INK}
            strokeDasharray="5 7"
            strokeWidth="2"
          />
          <Caption x={276} y={212}>
            CHOOSE
          </Caption>
        </>
      ) : (
        <g data-reveal-only>
          <path
            d="M207 105Q251 70 290 60Q250 93 207 116"
            fill="none"
            stroke={INK}
            strokeDasharray="7 6"
            strokeWidth="3"
          />
          <Arrow from={[207, 126]} to={[368, 170]} bold />
          <path
            d="M248 84q12-16 24 0M255 80l-2-17M267 80l5-16"
            fill="none"
            stroke={INK}
            strokeWidth="2"
          />
          <Caption x={275} y={212}>
            UNDO → TRY NEXT
          </Caption>
        </g>
      )}
    </g>
  );
}

function GraphScene({ revealed }: SceneProps) {
  const nodes = [
    [186, 73],
    [186, 158],
    [286, 50],
    [286, 116],
    [286, 182],
    [398, 116],
  ] as const;
  const edges = [
    [0, 2],
    [0, 3],
    [1, 3],
    [1, 4],
    [2, 5],
    [3, 5],
    [4, 5],
  ] as const;
  const route = new Set(['0-3', '3-5']);
  return (
    <g data-scene-content="graphs">
      <Critter x={90} y={107} ears="pointed" />
      {edges.map(([from, to]) => (
        <line
          key={`${from}-${to}`}
          x1={nodes[from][0]}
          y1={nodes[from][1]}
          x2={nodes[to][0]}
          y2={nodes[to][1]}
          stroke={INK}
          strokeDasharray={!revealed ? '5 6' : undefined}
          strokeWidth={revealed && route.has(`${from}-${to}`) ? 6 : 2}
        />
      ))}
      {nodes.map(([cx, cy], index) => (
        <g key={`${cx}-${cy}`}>
          <circle
            cx={cx}
            cy={cy}
            r="15"
            fill={revealed && [0, 3, 5].includes(index) ? INK : PAPER}
            stroke={INK}
            strokeWidth="3"
          />
          {revealed && [0, 3, 5].includes(index) ? (
            <text x={cx} y={cy + 4} fill={PAPER} fontSize="12" fontWeight="800" textAnchor="middle">
              {index === 0 ? '1' : index === 3 ? '2' : '3'}
            </text>
          ) : null}
        </g>
      ))}
      {!revealed ? (
        <Caption x={292} y={218}>
          WHO CONNECTS?
        </Caption>
      ) : (
        <g data-reveal-only>
          <path
            d="M166 41q15-18 30 0M270 22q15-18 30 0M382 84q15-18 30 0"
            fill="none"
            stroke={INK}
            strokeWidth="2"
          />
          <Caption x={292} y={218}>
            VISIT ONCE · KEEP ROUTE
          </Caption>
        </g>
      )}
    </g>
  );
}

function BinarySearchScene({ revealed }: SceneProps) {
  const values = [2, 5, 8, 12, 17, 21, 29, 34];
  return (
    <g data-scene-content="binary-search">
      <Critter x={91} y={111} ears="pointed" />
      {values.map((value, index) => {
        const eliminated = revealed && index !== 4;
        return (
          <g key={value} transform={`translate(${165 + index * 48} 95)`}>
            <rect
              width="39"
              height="46"
              rx="6"
              fill={revealed && index === 4 ? INK : eliminated ? SOFT : PAPER}
              stroke={INK}
              strokeDasharray={eliminated ? '4 5' : undefined}
              strokeWidth={index === 3 || index === 4 ? 3 : 2}
            />
            <text
              x="19.5"
              y="28"
              fill={revealed && index === 4 ? PAPER : INK}
              fontFamily="ui-monospace, monospace"
              fontSize="13"
              fontWeight="800"
              textAnchor="middle"
            >
              {eliminated ? '·' : value}
            </text>
          </g>
        );
      })}
      <path d="M352 73V49M344 57l8-8 8 8" fill="none" stroke={INK} strokeWidth="3" />
      {!revealed ? (
        <>
          <path d="M161 160H541M161 155v10M541 155v10" stroke={INK} strokeWidth="2" />
          <Caption x={352} y={204}>
            ASK THE MIDDLE
          </Caption>
        </>
      ) : (
        <g data-reveal-only>
          <path d="M349 160H397M349 153v14M397 153v14" stroke={INK} strokeWidth="4" />
          <path d="M363 81l8 8 18-22" fill="none" stroke={INK} strokeWidth="4" />
          <Caption x={352} y={204}>
            THROW HALF AWAY
          </Caption>
        </g>
      )}
    </g>
  );
}

function GreedyScene({ revealed }: SceneProps) {
  const clocks = [
    { x: 172, start: 1, end: 4 },
    { x: 258, start: 2, end: 6 },
    { x: 344, start: 5, end: 7 },
    { x: 430, start: 7, end: 9 },
  ];
  return (
    <g data-scene-content="greedy">
      <Critter x={89} y={108} ears="pointed" />
      {clocks.map(({ x, start, end }, index) => {
        const chosen = revealed && [0, 2, 3].includes(index);
        const rejected = revealed && index === 1;
        return (
          <g key={x}>
            <circle
              cx={x}
              cy="105"
              r="31"
              fill={chosen ? INK : PAPER}
              stroke={INK}
              strokeDasharray={rejected ? '4 5' : undefined}
              strokeWidth="3"
            />
            <path
              d={`M${x} 105L${x + 2} 84M${x} 105L${x + 18} 113`}
              stroke={chosen ? PAPER : INK}
              strokeWidth="3"
            />
            <text
              x={x}
              y="158"
              fill={INK}
              fontFamily="ui-monospace, monospace"
              fontSize="12"
              fontWeight="800"
              textAnchor="middle"
            >
              {start}–{end}
            </text>
            {rejected ? (
              <path
                d={`M${x - 23} 82L${x + 23} 128M${x + 23} 82L${x - 23} 128`}
                stroke={INK}
                strokeWidth="3"
              />
            ) : null}
          </g>
        );
      })}
      {!revealed ? (
        <Caption x={315} y={207}>
          WHICH ENDS FIRST?
        </Caption>
      ) : (
        <g data-reveal-only>
          <Arrow from={[203, 105]} to={[310, 105]} bold />
          <Arrow from={[375, 105]} to={[397, 105]} bold />
          <Caption x={315} y={207}>
            EARLY FINISH SAVES ROOM
          </Caption>
        </g>
      )}
    </g>
  );
}

function SlidingWindowScene({ revealed }: SceneProps) {
  const values = ['A', 'B', 'C', 'A', 'D', 'B', 'C'];
  const left = revealed ? 2 : 0;
  const right = revealed ? 5 : 6;
  return (
    <g data-scene-content="sliding-window">
      <Critter x={92} y={113} ears="round" />
      {values.map((value, index) => (
        <g key={`${value}-${index}`} transform={`translate(${164 + index * 51} 101)`}>
          <rect
            width="40"
            height="42"
            rx="6"
            fill={index >= left && index <= right ? PAPER : SOFT}
            stroke={INK}
            strokeWidth="2"
          />
          <text
            x="20"
            y="27"
            fill={INK}
            fontFamily="ui-monospace, monospace"
            fontSize="15"
            fontWeight="850"
            textAnchor="middle"
          >
            {value}
          </text>
        </g>
      ))}
      <rect
        x={156 + left * 51}
        y="91"
        width={(right - left + 1) * 51}
        height="63"
        rx="10"
        fill="none"
        stroke={INK}
        strokeWidth="4"
      />
      <path
        d={`M${166 + right * 51} 75h28m-8-8 8 8-8 8`}
        fill="none"
        stroke={INK}
        strokeWidth="3"
      />
      {revealed ? (
        <path
          d={`M${156 + left * 51} 174h-28m8-8-8 8 8 8`}
          fill="none"
          stroke={INK}
          strokeWidth="3"
          data-reveal-only=""
        />
      ) : null}
      <Caption x={327} y={210}>
        {revealed ? 'GROW → VALID → SHRINK' : 'CARRY THE WINDOW'}
      </Caption>
    </g>
  );
}

function SortingScene({ revealed }: SceneProps) {
  const before = [4, 1, 5, 2, 3];
  const values = revealed ? [...before].sort((a, b) => a - b) : before;
  return (
    <g data-scene-content="sorting">
      <Critter x={91} y={110} ears="round" />
      {values.map((value, index) => (
        <g
          key={`${value}-${index}`}
          transform={`translate(${174 + index * 67} ${159 - value * 17})`}
        >
          <rect
            width="45"
            height={value * 17}
            rx="5"
            fill={revealed ? (index === values.length - 1 ? INK : PAPER) : PAPER}
            stroke={INK}
            strokeWidth="3"
          />
          <text
            x="22.5"
            y={value * 17 - 8}
            fill={revealed && index === values.length - 1 ? PAPER : INK}
            fontSize="13"
            fontWeight="850"
            textAnchor="middle"
          >
            {value}
          </text>
        </g>
      ))}
      {!revealed ? (
        <>
          <path
            d="M182 63Q249 19 316 63"
            fill="none"
            stroke={INK}
            strokeDasharray="6 6"
            strokeWidth="2"
          />
          <Caption x={320} y={210}>
            FIND THE INVERSION
          </Caption>
        </>
      ) : (
        <g data-reveal-only>
          <path d="M182 177H489" stroke={INK} strokeWidth="4" />
          <path d="M450 62l8 8 17-22" fill="none" stroke={INK} strokeWidth="4" />
          <Caption x={320} y={210}>
            ORDER RESTORES THE RULE
          </Caption>
        </g>
      )}
    </g>
  );
}

function IntervalsScene({ revealed }: SceneProps) {
  return (
    <g data-scene-content="intervals">
      <Critter x={89} y={95} ears="pointed" tall />
      <path d="M162 174H520" stroke={INK} strokeWidth="3" />
      {[0, 1, 2, 3, 4, 5, 6].map((tick) => (
        <path key={tick} d={`M${170 + tick * 55} 166v16`} stroke={INK} strokeWidth="2" />
      ))}
      {!revealed ? (
        <>
          <rect
            x="176"
            y="72"
            width="132"
            height="30"
            rx="15"
            fill={PAPER}
            stroke={INK}
            strokeWidth="3"
          />
          <rect
            x="269"
            y="111"
            width="124"
            height="30"
            rx="15"
            fill={SOFT}
            stroke={INK}
            strokeWidth="3"
          />
          <rect
            x="422"
            y="72"
            width="83"
            height="30"
            rx="15"
            fill={PAPER}
            stroke={INK}
            strokeWidth="3"
          />
          <path d="M292 104v34" stroke={INK} strokeDasharray="4 4" strokeWidth="2" />
          <Caption x={336} y={211}>
            DO THE TICKETS TOUCH?
          </Caption>
        </>
      ) : (
        <g data-reveal-only>
          <rect
            x="176"
            y="92"
            width="217"
            height="40"
            rx="20"
            fill={INK}
            stroke={INK}
            strokeWidth="3"
          />
          <rect
            x="422"
            y="92"
            width="83"
            height="40"
            rx="20"
            fill={PAPER}
            stroke={INK}
            strokeWidth="3"
          />
          <path d="M201 112h164M340 104l25 8-25 8" fill="none" stroke={PAPER} strokeWidth="3" />
          <Caption x={336} y={211}>
            OVERLAP BECOMES ONE
          </Caption>
        </g>
      )}
    </g>
  );
}

function PrefixSumScene({ revealed }: SceneProps) {
  const values = [3, 1, 4, 2, 5];
  const prefix = [0, 3, 4, 8, 10, 15];
  return (
    <g data-scene-content="prefix-sum">
      <Critter x={91} y={112} ears="round" />
      {(revealed ? prefix : values).map((value, index) => (
        <g
          key={`${value}-${index}`}
          transform={`translate(${166 + index * 58} ${revealed ? 82 - Math.min(value, 10) * 2 : 103})`}
        >
          <rect
            width="45"
            height="42"
            rx="6"
            fill={revealed && [1, 4].includes(index) ? INK : PAPER}
            stroke={INK}
            strokeWidth="3"
          />
          <text
            x="22.5"
            y="27"
            fill={revealed && [1, 4].includes(index) ? PAPER : INK}
            fontFamily="ui-monospace, monospace"
            fontSize="13"
            fontWeight="850"
            textAnchor="middle"
          >
            {value}
          </text>
        </g>
      ))}
      {!revealed ? (
        <>
          <Arrow from={[190, 157]} to={[402, 157]} dashed />
          <Caption x={330} y={208}>
            REMEMBER EVERY TOTAL
          </Caption>
        </>
      ) : (
        <g data-reveal-only>
          <path d="M211 142Q296 188 385 142" fill="none" stroke={INK} strokeWidth="3" />
          <text
            x="299"
            y="178"
            fill={INK}
            fontFamily="ui-monospace, monospace"
            fontSize="16"
            fontWeight="900"
            textAnchor="middle"
          >
            10 − 3 = 7
          </text>
          <Caption x={330} y={208}>
            RIGHT POST − LEFT POST
          </Caption>
        </g>
      )}
    </g>
  );
}

function MathScene({ revealed }: SceneProps) {
  return (
    <g data-scene-content="math">
      <Critter x={91} y={108} ears="long" />
      {!revealed ? (
        <>
          <text
            x="316"
            y="112"
            fill={INK}
            fontFamily="ui-monospace, monospace"
            fontSize="54"
            fontWeight="900"
            textAnchor="middle"
          >
            x¹³
          </text>
          <path
            d="M205 145q111 43 222 0M220 155q95 37 190 0M240 165q75 29 150 0"
            fill="none"
            stroke={INK}
            strokeDasharray="5 6"
            strokeWidth="2"
          />
          <Caption x={316} y={208}>
            TOO MANY MULTIPLIES
          </Caption>
        </>
      ) : (
        <g data-reveal-only>
          {[
            ['x', 188, 130],
            ['x²', 267, 100],
            ['x⁴', 346, 70],
            ['x⁸', 425, 40],
          ].map(([label, x, y]) => (
            <g key={String(label)}>
              <circle
                cx={Number(x)}
                cy={Number(y)}
                r="27"
                fill={label === 'x²' ? PAPER : INK}
                stroke={INK}
                strokeWidth="3"
              />
              <text
                x={Number(x)}
                y={Number(y) + 6}
                fill={label === 'x²' ? INK : PAPER}
                fontFamily="ui-monospace, monospace"
                fontSize="16"
                fontWeight="900"
                textAnchor="middle"
              >
                {label}
              </text>
            </g>
          ))}
          <Arrow from={[215, 120]} to={[239, 109]} bold />
          <Arrow from={[294, 90]} to={[318, 79]} bold />
          <Arrow from={[373, 60]} to={[397, 49]} bold />
          <text
            x="317"
            y="158"
            fill={INK}
            fontFamily="ui-monospace, monospace"
            fontSize="16"
            fontWeight="900"
            textAnchor="middle"
          >
            13 = 8 + 4 + 1
          </text>
          <Caption x={316} y={208}>
            SQUARE · HALVE · SELECT
          </Caption>
        </g>
      )}
    </g>
  );
}

function StreamsScene({ revealed }: SceneProps) {
  const records = ['A', 'B', 'C', 'D', 'E'];
  return (
    <g data-scene-content="streams-io">
      <Critter x={90} y={111} ears="round" />
      <path d="M160 134C242 85 392 179 516 107" fill="none" stroke={INK} strokeWidth="4" />
      {records.map((record, index) => (
        <g key={record} transform={`translate(${171 + index * 72} ${110 + (index % 2) * 28})`}>
          <circle
            r="18"
            fill={revealed && index === 2 ? INK : PAPER}
            stroke={INK}
            strokeDasharray={revealed && index < 2 ? '4 5' : undefined}
            strokeWidth="3"
          />
          <text
            y="5"
            fill={revealed && index === 2 ? PAPER : INK}
            fontFamily="ui-monospace, monospace"
            fontSize="13"
            fontWeight="850"
            textAnchor="middle"
          >
            {revealed && index < 2 ? '·' : record}
          </text>
        </g>
      ))}
      {!revealed ? (
        <>
          <path
            d="M159 68q176-49 351 0"
            fill="none"
            stroke={INK}
            strokeDasharray="7 7"
            strokeWidth="2"
          />
          <Caption x={332} y={211}>
            THE RIVER NEVER ENDS
          </Caption>
        </>
      ) : (
        <g data-reveal-only>
          <path d="M289 75h48l-5 76h-38Z" fill={PAPER} stroke={INK} strokeWidth="4" />
          <path d="M302 62v-9h22v9M301 163q12 13 24 0" fill="none" stroke={INK} strokeWidth="3" />
          <Arrow from={[228, 75]} to={[286, 83]} />
          <Arrow from={[342, 83]} to={[399, 75]} />
          <Caption x={332} y={211}>
            READ · PROCESS · RELEASE
          </Caption>
        </g>
      )}
    </g>
  );
}

const SCENES: Record<AlgorithmMemoryFamilyId, (props: SceneProps) => ReactNode> = {
  backtracking: BacktrackingScene,
  graphs: GraphScene,
  'binary-search': BinarySearchScene,
  greedy: GreedyScene,
  'sliding-window': SlidingWindowScene,
  sorting: SortingScene,
  intervals: IntervalsScene,
  'prefix-sum': PrefixSumScene,
  math: MathScene,
  'streams-io': StreamsScene,
};

function compactTitle(title: string) {
  return title.length > 34 ? `${title.slice(0, 31).trimEnd()}…` : title;
}

function AlgorithmMemorySceneBody({
  item,
  familyId,
  revealed = false,
  phase,
  guided = false,
  decorative = false,
  districtLabel,
}: AlgorithmMemorySceneProps) {
  const accessibleId = useId().replace(/:/g, '');
  const titleId = `${accessibleId}-title`;
  const descriptionId = `${accessibleId}-description`;
  const meta = ALGORITHM_MEMORY_SCENE_META[familyId];
  const Scene = SCENES[familyId];
  const resolvedPhase = phase ?? (revealed ? 'reveal' : 'spot');
  const isRevealed = resolvedPhase === 'reveal';
  const scratchTarget = ALGORITHM_MEMORY_SCRATCH_TARGETS[familyId];
  const phaseDescription =
    resolvedPhase === 'reveal'
      ? meta.reveal
      : resolvedPhase === 'predict'
        ? `${meta.cue} Predict the next move before revealing it.`
        : meta.cue;
  const description = [
    phaseDescription,
    districtLabel ? `District: ${districtLabel}.` : '',
    guided ? `Guided focus: ${scratchTarget.label} is circled.` : '',
  ]
    .filter(Boolean)
    .join(' ');
  const phaseTitle =
    resolvedPhase === 'reveal'
      ? 'memory revealed'
      : resolvedPhase === 'predict'
        ? 'predict the move'
        : 'spot the important part';

  return (
    <svg
      viewBox="0 0 640 240"
      width="100%"
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative ? true : undefined}
      aria-labelledby={decorative ? undefined : `${titleId} ${descriptionId}`}
      focusable="false"
      data-algorithm-memory-scene={familyId}
      data-scene-key={meta.key}
      data-problem-id={item.id}
      data-district-label={districtLabel}
      data-memory-phase={resolvedPhase}
      data-guided={guided ? 'true' : 'false'}
      style={{ display: 'block', height: 'auto', color: INK }}
    >
      {!decorative ? <title id={titleId}>{`${item.title}: ${phaseTitle}`}</title> : null}
      {!decorative ? <desc id={descriptionId}>{description}</desc> : null}
      <rect
        x="2"
        y="2"
        width="636"
        height="236"
        rx="22"
        fill={PAPER}
        stroke={INK}
        strokeWidth="4"
      />
      <path d="M24 28q18-13 36 0t36 0" fill="none" stroke={INK} strokeWidth="2" />
      <path d="M544 28q18-13 36 0t36 0" fill="none" stroke={INK} strokeWidth="2" />
      <g
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        data-revealed={isRevealed ? 'true' : 'false'}
      >
        <Scene revealed={isRevealed} />
      </g>
      {guided ? <ScratchFocus familyId={familyId} phase={resolvedPhase} /> : null}
      <g transform="translate(24 18)">
        <rect width="170" height="27" rx="13.5" fill={INK} />
        <text
          x="85"
          y="18"
          fill={PAPER}
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          fontSize="10"
          fontWeight="800"
          letterSpacing="0.06em"
          textAnchor="middle"
        >
          {compactTitle(item.title).toUpperCase()}
        </text>
      </g>
      <g
        className={`algorithm-memory-phase-badge algorithm-memory-phase-badge--${resolvedPhase}`}
        transform="translate(526 199)"
        data-phase-badge={resolvedPhase}
        data-reveal-badge={resolvedPhase}
      >
        <circle
          cx="31"
          cy="15"
          r="15"
          fill={isRevealed ? INK : PAPER}
          stroke={INK}
          strokeWidth="3"
        />
        {resolvedPhase === 'reveal' ? (
          <path d="M23 15l6 6 11-13" fill="none" stroke={PAPER} strokeWidth="3" />
        ) : (
          <text
            x="31"
            y="20"
            fill={INK}
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            fontSize="16"
            fontWeight="900"
            textAnchor="middle"
          >
            {resolvedPhase === 'predict' ? '→' : '?'}
          </text>
        )}
      </g>
    </svg>
  );
}

/** Memoized: the hub's note composer re-renders its page on every keystroke. */
export const AlgorithmMemoryScene = memo(AlgorithmMemorySceneBody);

export type { AlgorithmMemorySceneProps };
