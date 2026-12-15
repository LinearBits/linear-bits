import type { ReactNode } from 'react';
import type { MindMapAtlasTabId } from './mindMapAtlasData';

type MindMapBranchVisualKind =
  | 'sequence'
  | 'pointers'
  | 'prefix'
  | 'cycle'
  | 'tokens'
  | 'window'
  | 'stack'
  | 'split'
  | 'hash'
  | 'links'
  | 'race'
  | 'queue'
  | 'tree'
  | 'trie'
  | 'heap'
  | 'grid'
  | 'database'
  | 'backtrack'
  | 'graph'
  | 'binary'
  | 'dp'
  | 'sort'
  | 'interval'
  | 'number'
  | 'stream'
  | 'system';

export type MindMapBranchVisualSpec = {
  kind: MindMapBranchVisualKind;
  variant: 0 | 1 | 2 | 3;
};

type BranchVisualRegistry = Record<MindMapAtlasTabId, Record<string, MindMapBranchVisualSpec>>;

export const MIND_MAP_BRANCH_VISUALS = {
  arrays: {
    sweep: { kind: 'sequence', variant: 0 },
    meet: { kind: 'pointers', variant: 1 },
    accumulate: { kind: 'prefix', variant: 2 },
    place: { kind: 'cycle', variant: 3 },
  },
  strings: {
    normalize: { kind: 'tokens', variant: 0 },
    cover: { kind: 'window', variant: 1 },
    parse: { kind: 'stack', variant: 2 },
    segment: { kind: 'split', variant: 3 },
  },
  'hash-maps': {
    count: { kind: 'hash', variant: 0 },
    match: { kind: 'hash', variant: 1 },
    remember: { kind: 'links', variant: 2 },
    balance: { kind: 'prefix', variant: 3 },
  },
  'linked-lists': {
    guard: { kind: 'links', variant: 0 },
    flip: { kind: 'links', variant: 1 },
    race: { kind: 'race', variant: 2 },
    align: { kind: 'links', variant: 3 },
  },
  'stacks-queues': {
    frame: { kind: 'stack', variant: 0 },
    resolve: { kind: 'stack', variant: 1 },
    expire: { kind: 'queue', variant: 2 },
    process: { kind: 'queue', variant: 3 },
  },
  trees: {
    return: { kind: 'tree', variant: 0 },
    layer: { kind: 'tree', variant: 1 },
    order: { kind: 'tree', variant: 2 },
    relate: { kind: 'tree', variant: 3 },
  },
  tries: {
    build: { kind: 'trie', variant: 0 },
    branch: { kind: 'trie', variant: 1 },
    walk: { kind: 'trie', variant: 2 },
    augment: { kind: 'trie', variant: 3 },
  },
  heaps: {
    limit: { kind: 'heap', variant: 0 },
    merge: { kind: 'heap', variant: 1 },
    balance: { kind: 'heap', variant: 2 },
    frontier: { kind: 'heap', variant: 3 },
  },
  matrices: {
    walk: { kind: 'grid', variant: 0 },
    connect: { kind: 'grid', variant: 1 },
    transform: { kind: 'grid', variant: 2 },
    explore: { kind: 'grid', variant: 3 },
  },
  database: {
    shape: { kind: 'database', variant: 0 },
    summarize: { kind: 'database', variant: 1 },
    rank: { kind: 'database', variant: 2 },
    protect: { kind: 'database', variant: 3 },
  },
  backtracking: {
    enumerate: { kind: 'backtrack', variant: 0 },
    arrange: { kind: 'backtrack', variant: 1 },
    partition: { kind: 'backtrack', variant: 2 },
    navigate: { kind: 'backtrack', variant: 3 },
  },
  graphs: {
    reach: { kind: 'graph', variant: 0 },
    explore: { kind: 'graph', variant: 1 },
    organize: { kind: 'graph', variant: 2 },
    weigh: { kind: 'graph', variant: 3 },
  },
  'binary-search': {
    locate: { kind: 'binary', variant: 0 },
    bound: { kind: 'binary', variant: 1 },
    decode: { kind: 'binary', variant: 2 },
    answer: { kind: 'binary', variant: 3 },
  },
  'dynamic-programming': {
    line: { kind: 'dp', variant: 0 },
    choose: { kind: 'dp', variant: 1 },
    move: { kind: 'dp', variant: 2 },
    align: { kind: 'dp', variant: 3 },
  },
  greedy: {
    order: { kind: 'sort', variant: 0 },
    extend: { kind: 'graph', variant: 1 },
    pair: { kind: 'pointers', variant: 2 },
    schedule: { kind: 'heap', variant: 3 },
  },
  'sliding-window': {
    fix: { kind: 'window', variant: 0 },
    satisfy: { kind: 'window', variant: 1 },
    limit: { kind: 'window', variant: 2 },
    extreme: { kind: 'window', variant: 3 },
  },
  sorting: {
    merge: { kind: 'sort', variant: 0 },
    partition: { kind: 'sort', variant: 1 },
    prioritize: { kind: 'heap', variant: 2 },
    distribute: { kind: 'sort', variant: 3 },
  },
  intervals: {
    fold: { kind: 'interval', variant: 0 },
    choose: { kind: 'interval', variant: 1 },
    sweep: { kind: 'interval', variant: 2 },
    index: { kind: 'interval', variant: 3 },
  },
  'prefix-sum': {
    query: { kind: 'prefix', variant: 0 },
    match: { kind: 'prefix', variant: 1 },
    update: { kind: 'prefix', variant: 2 },
    expand: { kind: 'prefix', variant: 3 },
  },
  math: {
    reduce: { kind: 'number', variant: 0 },
    cycle: { kind: 'number', variant: 1 },
    bits: { kind: 'number', variant: 2 },
    digits: { kind: 'number', variant: 3 },
  },
  'streams-io': {
    summarize: { kind: 'stream', variant: 0 },
    prioritize: { kind: 'heap', variant: 1 },
    buffer: { kind: 'stream', variant: 2 },
    govern: { kind: 'stream', variant: 3 },
  },
  design: {
    contract: { kind: 'system', variant: 0 },
    index: { kind: 'database', variant: 1 },
    policy: { kind: 'system', variant: 2 },
    scale: { kind: 'system', variant: 3 },
  },
} satisfies BranchVisualRegistry;

const muted = 'var(--atlas-visual-muted, color-mix(in srgb, var(--ink) 58%, transparent))';
const faint = 'var(--atlas-visual-faint, color-mix(in srgb, var(--ink) 26%, transparent))';
const surface = 'var(--atlas-visual-surface, color-mix(in srgb, var(--surface) 78%, white))';
const accentFill =
  'var(--atlas-visual-accent-fill, color-mix(in srgb, var(--atlas-accent) 38%, var(--surface)))';
const accentSoft =
  'var(--atlas-visual-soft, color-mix(in srgb, var(--atlas-accent) 72%, var(--ink)))';
const onAccent = 'var(--atlas-on-accent, color-mix(in srgb, black 78%, var(--atlas-accent)))';
const textStyle = {
  fontFamily: 'var(--mono, ui-monospace, SFMono-Regular, Menlo, monospace)',
  fontSize: 7,
  fontWeight: 760,
} as const;

function Chevron({ x, y, direction = 1 }: { x: number; y: number; direction?: 1 | -1 }) {
  return (
    <path
      d={`M ${x - direction * 4} ${y - 3} L ${x} ${y} L ${x - direction * 4} ${y + 3}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
    />
  );
}

function Boxes({
  count,
  y,
  active,
  start = 34,
  gap = 34,
}: {
  count: number;
  y: number;
  active: number;
  start?: number;
  gap?: number;
}) {
  return (
    <>
      {Array.from({ length: count }, (_, index) => (
        <g key={index}>
          <rect
            x={start + index * gap}
            y={y}
            width="24"
            height="19"
            rx="5"
            fill={index === active ? accentFill : surface}
            stroke={index === active ? 'currentColor' : muted}
          />
          <text
            x={start + index * gap + 12}
            y={y + 12.5}
            fill={index === active ? onAccent : muted}
            textAnchor="middle"
            style={textStyle}
          >
            {index + 1}
          </text>
        </g>
      ))}
    </>
  );
}

function SequenceScene({ variant }: { variant: number }) {
  const active = variant % 5;
  return (
    <>
      <Boxes count={5} y={31} active={active} />
      <path d="M38 24 H190" fill="none" stroke={muted} strokeDasharray="3 4" />
      <circle cx={46 + active * 34} cy="24" r="3.5" fill="currentColor" />
      <Chevron x={205} y={40} />
    </>
  );
}

function PointerScene({ variant }: { variant: number }) {
  const left = variant > 1 ? 2 : 1;
  const right = variant > 1 ? 3 : 4;
  return (
    <>
      <Boxes count={6} y={31} active={left} start={19} gap={33} />
      <path d={`M${31 + left * 33} 17 V28`} stroke="currentColor" fill="none" />
      <path d={`M${31 + right * 33} 17 V28`} stroke="currentColor" fill="none" />
      <path
        d={`M${25 + left * 33} 22 L${31 + left * 33} 28 L${37 + left * 33} 22 M${
          25 + right * 33
        } 22 L${31 + right * 33} 28 L${37 + right * 33} 22`}
        fill="none"
        stroke="currentColor"
      />
      <text x="30" y="63" fill={muted} style={textStyle}>
        L
      </text>
      <text x="202" y="63" fill={muted} style={textStyle}>
        R
      </text>
    </>
  );
}

function PrefixScene({ variant }: { variant: number }) {
  const values = [11, 18, 25, 33, 41, 49];
  return (
    <>
      {values.map((height, index) => (
        <rect
          key={height}
          x={32 + index * 29}
          y={58 - height}
          width="18"
          height={height}
          rx="3"
          fill={index <= variant + 1 ? accentFill : surface}
          stroke={index <= variant + 1 ? accentSoft : faint}
        />
      ))}
      <path
        d="M41 45 L70 38 L99 31 L128 24 L157 17 L186 10"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <circle cx={99 + variant * 29} cy={31 - variant * 7} r="3" fill="currentColor" />
      <path d="M25 59 H207" stroke={muted} />
    </>
  );
}

function CycleScene({ variant }: { variant: number }) {
  return (
    <>
      <Boxes count={5} y={31} active={variant} />
      <path d="M56 25 C72 5 165 5 183 25" fill="none" stroke="currentColor" />
      <path d="M184 25 L177 23 M184 25 L181 18" stroke="currentColor" />
      <path d="M183 56 C165 68 73 68 56 56" fill="none" stroke={muted} strokeDasharray="3 3" />
      <text x="109" y="16" fill="currentColor" textAnchor="middle" style={textStyle}>
        PLACE
      </text>
    </>
  );
}

function TokenScene({ variant }: { variant: number }) {
  const tokens = ['A', 'a', '#'];
  return (
    <>
      {tokens.map((token, index) => (
        <g key={token}>
          <circle
            cx={42 + index * 34}
            cy="36"
            r="12"
            fill={index === variant % 3 ? accentFill : surface}
            stroke={index === variant % 3 ? 'currentColor' : muted}
          />
          <text
            x={42 + index * 34}
            y="39"
            fill={index === variant % 3 ? onAccent : muted}
            textAnchor="middle"
            style={textStyle}
          >
            {token}
          </text>
        </g>
      ))}
      <path d="M127 36 H158" stroke={muted} />
      <Chevron x={163} y={36} />
      <rect x="174" y="24" width="38" height="24" rx="7" fill={accentFill} stroke="currentColor" />
      <text x="193" y="39" fill={onAccent} textAnchor="middle" style={textStyle}>
        key
      </text>
    </>
  );
}

function WindowScene({ variant }: { variant: number }) {
  const start = variant % 3;
  const width = variant === 0 ? 2 : variant === 3 ? 4 : 3;
  return (
    <>
      <Boxes count={7} y={33} active={start + 1} start={11} gap={31} />
      <path
        d={`M${14 + start * 31} 27 V18 H${30 + (start + width) * 31} V27`}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <circle cx={23 + start * 31} cy="18" r="2.5" fill="currentColor" />
      <circle cx={30 + (start + width) * 31} cy="18" r="2.5" fill="currentColor" />
    </>
  );
}

function StackScene({ variant }: { variant: number }) {
  const heights = variant === 1 ? [32, 24, 16, 10] : [10, 17, 25, 33];
  return (
    <>
      {heights.map((width, index) => (
        <rect
          key={`${width}-${index}`}
          x={73 - width / 2}
          y={49 - index * 11}
          width={width}
          height="8"
          rx="3"
          fill={index === variant % 4 ? accentFill : surface}
          stroke={index === variant % 4 ? 'currentColor' : muted}
        />
      ))}
      <path d="M109 49 H181" stroke={muted} strokeDasharray="3 3" />
      <rect x="131" y="25" width="32" height="25" rx="6" fill={accentFill} stroke="currentColor" />
      <text x="147" y="40" fill={onAccent} textAnchor="middle" style={textStyle}>
        TOP
      </text>
      <path d="M91 35 H124" stroke="currentColor" />
      <Chevron x={127} y={35} />
    </>
  );
}

function SplitScene({ variant }: { variant: number }) {
  return (
    <>
      <rect x="31" y="15" width="178" height="18" rx="6" fill={surface} stroke={muted} />
      {[70, 111, 155].map((x, index) => (
        <path
          key={x}
          d={`M${x} 15 V33`}
          stroke={index === variant % 3 ? 'currentColor' : faint}
          strokeWidth={index === variant % 3 ? 2 : 1}
        />
      ))}
      <path d="M87 34 L62 55 M87 34 L111 55 M154 34 L136 55 M154 34 L180 55" stroke={muted} />
      {[62, 111, 136, 180].map((x, index) => (
        <circle
          key={x}
          cx={x}
          cy="57"
          r="6"
          fill={index === variant ? accentFill : surface}
          stroke={index === variant ? 'currentColor' : muted}
        />
      ))}
    </>
  );
}

function HashScene({ variant }: { variant: number }) {
  return (
    <>
      {['k1', 'k2', 'k3'].map((key, index) => (
        <g key={key}>
          <rect
            x="23"
            y={13 + index * 18}
            width="31"
            height="13"
            rx="4"
            fill={surface}
            stroke={muted}
          />
          <text
            x="38.5"
            y={22 + index * 18}
            fill={index === variant % 3 ? 'currentColor' : muted}
            textAnchor="middle"
            style={textStyle}
          >
            {key}
          </text>
          <path
            d={`M56 ${19 + index * 18} C80 ${19 + index * 18}, 80 ${17 + ((index + variant) % 3) * 19}, 100 ${17 + ((index + variant) % 3) * 19}`}
            fill="none"
            stroke={index === variant % 3 ? 'currentColor' : faint}
          />
        </g>
      ))}
      {[0, 1, 2].map((index) => (
        <g key={index}>
          <rect
            x="104"
            y={10 + index * 19}
            width="100"
            height="15"
            rx="4"
            fill={index === variant % 3 ? accentFill : surface}
            stroke={index === variant % 3 ? 'currentColor' : muted}
          />
          <circle
            cx={115 + index * 19}
            cy={17.5 + index * 19}
            r="2.5"
            fill="currentColor"
            opacity={0.5 + index * 0.15}
          />
        </g>
      ))}
    </>
  );
}

function LinkScene({ variant }: { variant: number }) {
  const reverse = variant === 1;
  return (
    <>
      {[42, 92, 142, 192].map((x, index) => (
        <g key={x}>
          <circle
            cx={x}
            cy="36"
            r="12"
            fill={index === variant % 4 ? accentFill : surface}
            stroke={index === variant % 4 ? 'currentColor' : muted}
          />
          <text
            x={x}
            y="39"
            fill={index === variant % 4 ? onAccent : muted}
            textAnchor="middle"
            style={textStyle}
          >
            {index}
          </text>
        </g>
      ))}
      {[54, 104, 154].map((x) => (
        <g key={x}>
          <path
            d={`M${x + (reverse ? 28 : 0)} 36 H${x + (reverse ? 0 : 28)}`}
            stroke={reverse ? 'currentColor' : muted}
          />
          <Chevron x={reverse ? x : x + 28} y={36} direction={reverse ? -1 : 1} />
        </g>
      ))}
      {variant === 0 ? (
        <rect x="22" y="18" width="18" height="10" rx="3" fill={accentFill} stroke="currentColor" />
      ) : null}
    </>
  );
}

function RaceScene({ variant }: { variant: number }) {
  return (
    <>
      <path d="M25 28 C72 4 173 4 215 28 C173 55 72 55 25 28 Z" fill="none" stroke={muted} />
      {[0, 1, 2, 3, 4, 5].map((index) => (
        <circle key={index} cx={45 + index * 30} cy={index % 2 ? 18 : 39} r="3" fill={faint} />
      ))}
      <circle cx={74 + variant * 17} cy="20" r="6" fill={accentFill} stroke="currentColor" />
      <circle cx={119 + variant * 13} cy="39" r="6" fill={surface} stroke={muted} />
      <text x="74" y="64" fill="currentColor" style={textStyle}>
        fast
      </text>
      <text x="154" y="64" fill={muted} style={textStyle}>
        slow
      </text>
    </>
  );
}

function QueueScene({ variant }: { variant: number }) {
  return (
    <>
      <path d="M21 20 H219 M21 52 H219" stroke={faint} />
      {[0, 1, 2, 3, 4].map((index) => (
        <rect
          key={index}
          x={48 + index * 30}
          y="26"
          width="22"
          height="20"
          rx="5"
          fill={index === variant ? accentFill : surface}
          stroke={index === variant ? 'currentColor' : muted}
        />
      ))}
      <path d="M20 36 H41 M199 36 H219" stroke="currentColor" />
      <Chevron x={44} y={36} />
      <Chevron x={222} y={36} />
      <text x="20" y="64" fill={muted} style={textStyle}>
        IN
      </text>
      <text x="206" y="64" fill={muted} style={textStyle}>
        OUT
      </text>
    </>
  );
}

function TreeScene({ variant }: { variant: number }) {
  const nodes: readonly (readonly [number, number])[] = [
    [120, 12],
    [73, 34],
    [167, 34],
    [48, 58],
    [96, 58],
    [144, 58],
    [192, 58],
  ];
  const active =
    variant === 0
      ? [3, 1, 4, 0]
      : variant === 1
        ? [0, 1, 2]
        : variant === 2
          ? [3, 1, 4, 0, 5, 2, 6]
          : [4, 1, 0, 2, 5];
  return (
    <>
      {[
        [120, 12, 73, 34],
        [120, 12, 167, 34],
        [73, 34, 48, 58],
        [73, 34, 96, 58],
        [167, 34, 144, 58],
        [167, 34, 192, 58],
      ].map((edge, index) => (
        <path
          key={index}
          d={`M${edge[0]} ${edge[1]} L${edge[2]} ${edge[3]}`}
          stroke={active.includes(index) ? accentSoft : faint}
        />
      ))}
      {nodes.map(([x, y], index) => (
        <circle
          key={`${x}-${y}`}
          cx={x}
          cy={y}
          r="7"
          fill={active.includes(index) ? accentFill : surface}
          stroke={active.includes(index) ? 'currentColor' : muted}
        />
      ))}
    </>
  );
}

function TrieScene({ variant }: { variant: number }) {
  return (
    <>
      <TreeScene variant={variant} />
      {['', 'c', 'a', 't', 'r', 'e', 's'].map((letter, index) => {
        const positions: readonly (readonly [number, number])[] = [
          [120, 12],
          [73, 34],
          [167, 34],
          [48, 58],
          [96, 58],
          [144, 58],
          [192, 58],
        ];
        return (
          <text
            key={`${letter}-${index}`}
            x={positions[index]![0]}
            y={positions[index]![1] + 2.5}
            fill={index === variant + 1 ? 'currentColor' : muted}
            textAnchor="middle"
            style={{ ...textStyle, fontSize: 6 }}
          >
            {letter}
          </text>
        );
      })}
    </>
  );
}

function HeapScene({ variant }: { variant: number }) {
  return (
    <>
      <TreeScene variant={variant} />
      <path d="M21 66 H219" stroke={faint} />
      {[0, 1, 2, 3, 4, 5].map((index) => (
        <rect
          key={index}
          x={45 + index * 25}
          y="62"
          width="17"
          height="7"
          rx="2"
          fill={index === variant ? accentFill : surface}
          stroke={index === variant ? 'currentColor' : muted}
        />
      ))}
    </>
  );
}

function GridScene({ variant }: { variant: number }) {
  const activeSets = [
    [0, 1, 2, 7, 12, 13, 14],
    [0, 1, 5, 8, 9, 13, 14],
    [2, 4, 6, 8, 10, 12],
    [0, 5, 6, 11, 12, 13, 14],
  ];
  const active = activeSets[variant]!;
  return (
    <>
      {Array.from({ length: 15 }, (_, index) => {
        const col = index % 5;
        const row = Math.floor(index / 5);
        return (
          <rect
            key={index}
            x={53 + col * 27}
            y={10 + row * 18}
            width="22"
            height="14"
            rx="3"
            fill={active.includes(index) ? accentFill : surface}
            stroke={active.includes(index) ? accentSoft : faint}
          />
        );
      })}
      <path d="M44 63 H196" stroke={muted} strokeDasharray="3 4" />
      <Chevron x={202} y={63} />
    </>
  );
}

function DatabaseScene({ variant }: { variant: number }) {
  return (
    <>
      {[27, 139].map((x, tableIndex) => (
        <g key={x}>
          <rect
            x={x}
            y="12"
            width="73"
            height="48"
            rx="7"
            fill={surface}
            stroke={tableIndex === variant % 2 ? 'currentColor' : muted}
          />
          {[25, 37, 49].map((y, rowIndex) => (
            <g key={y}>
              <path
                d={`M${x + 8} ${y} H${x + 65}`}
                stroke={rowIndex === variant % 3 ? accentSoft : faint}
              />
              <circle
                cx={x + 14}
                cy={y - 5}
                r="2"
                fill={rowIndex === variant % 3 ? 'currentColor' : muted}
              />
            </g>
          ))}
        </g>
      ))}
      <path d="M103 36 H132" stroke="currentColor" />
      <Chevron x={135} y={36} />
    </>
  );
}

function BacktrackScene({ variant }: { variant: number }) {
  return (
    <>
      <TreeScene variant={variant} />
      <path d="M48 58 C30 48 30 28 63 22" fill="none" stroke="currentColor" strokeDasharray="3 3" />
      <Chevron x={68} y={20} />
      <text x="18" y="65" fill="currentColor" style={textStyle}>
        undo
      </text>
    </>
  );
}

function GraphScene({ variant }: { variant: number }) {
  const nodes: readonly (readonly [number, number])[] = [
    [34, 39],
    [72, 15],
    [83, 57],
    [128, 34],
    [171, 14],
    [201, 48],
  ];
  const edges: readonly (readonly [number, number])[] = [
    [0, 1],
    [0, 2],
    [1, 3],
    [2, 3],
    [3, 4],
    [3, 5],
    [4, 5],
  ];
  return (
    <>
      {edges.map(([from, to], index) => (
        <path
          key={index}
          d={`M${nodes[from]![0]} ${nodes[from]![1]} L${nodes[to]![0]} ${nodes[to]![1]}`}
          stroke={index <= variant + 2 ? accentSoft : faint}
          strokeWidth={index === variant + 1 ? 2 : 1}
        />
      ))}
      {nodes.map(([x, y], index) => (
        <circle
          key={`${x}-${y}`}
          cx={x}
          cy={y}
          r="7"
          fill={index === variant + 1 ? accentFill : surface}
          stroke={index === variant + 1 ? 'currentColor' : muted}
        />
      ))}
    </>
  );
}

function BinaryScene({ variant }: { variant: number }) {
  const left = variant === 0 ? 2 : variant === 1 ? 3 : variant === 2 ? 1 : 4;
  const right = variant === 0 ? 5 : variant === 1 ? 6 : variant === 2 ? 4 : 7;
  return (
    <>
      <Boxes count={8} y={32} active={Math.floor((left + right) / 2)} start={5} gap={29} />
      <path
        d={`M${7 + left * 29} 27 V18 H${27 + right * 29} V27`}
        fill="none"
        stroke="currentColor"
      />
      <path d="M120 10 V29" stroke={muted} strokeDasharray="2 3" />
      <Chevron x={124} y={10} />
    </>
  );
}

function DpScene({ variant }: { variant: number }) {
  return (
    <>
      {[0, 1, 2, 3].map((index) => (
        <g key={index}>
          <rect
            x={30 + index * 52}
            y={27 + (index % 2) * 8}
            width="35"
            height="22"
            rx="6"
            fill={index === variant ? accentFill : surface}
            stroke={index === variant ? 'currentColor' : muted}
          />
          <text
            x={47.5 + index * 52}
            y={41 + (index % 2) * 8}
            fill={index === variant ? onAccent : muted}
            textAnchor="middle"
            style={textStyle}
          >
            s{index}
          </text>
          {index < 3 ? (
            <>
              <path
                d={`M${66 + index * 52} ${38 + (index % 2) * 8} L${80 + index * 52} ${38 + ((index + 1) % 2) * 8}`}
                stroke={index === variant - 1 ? 'currentColor' : faint}
              />
              <Chevron x={82 + index * 52} y={38 + ((index + 1) % 2) * 8} />
            </>
          ) : null}
        </g>
      ))}
      <path d="M30 61 H214" stroke={muted} strokeDasharray="3 4" />
    </>
  );
}

function SortScene({ variant }: { variant: number }) {
  const heights = [17, 35, 23, 43, 12, 30];
  return (
    <>
      {heights.map((height, index) => (
        <rect
          key={height}
          x={37 + index * 28}
          y={57 - height}
          width="18"
          height={height}
          rx="3"
          fill={index === variant || index === variant + 2 ? accentFill : surface}
          stroke={index === variant || index === variant + 2 ? 'currentColor' : muted}
        />
      ))}
      <path d="M30 58 H211" stroke={muted} />
      <path d="M64 12 C93 2 143 2 174 12" fill="none" stroke="currentColor" />
      <Chevron x={179} y={13} />
    </>
  );
}

function IntervalScene({ variant }: { variant: number }) {
  const intervals = [
    [27, 92, 18],
    [69, 154, 34],
    [126, 211, 50],
  ];
  return (
    <>
      {intervals.map(([start, end, y], index) => (
        <g key={start}>
          <path
            d={`M${start} ${y} H${end}`}
            stroke={index === variant % 3 ? 'currentColor' : muted}
            strokeWidth="7"
            strokeLinecap="round"
          />
          <circle cx={start} cy={y} r="3" fill={surface} stroke="currentColor" />
          <circle cx={end} cy={y} r="3" fill={surface} stroke="currentColor" />
        </g>
      ))}
      {variant >= 2 ? (
        <path d={`M${112 + variant * 9} 8 V62`} stroke="currentColor" strokeDasharray="3 3" />
      ) : null}
    </>
  );
}

function NumberScene({ variant }: { variant: number }) {
  if (variant === 2) {
    return (
      <>
        {['1', '0', '1', '1', '0', '1'].map((bit, index) => (
          <text
            key={`${bit}-${index}`}
            x={43 + index * 29}
            y="40"
            fill={index % 2 ? muted : 'currentColor'}
            textAnchor="middle"
            style={{ ...textStyle, fontSize: 14 }}
          >
            {bit}
          </text>
        ))}
        <path d="M34 49 H206" stroke={muted} />
      </>
    );
  }
  if (variant === 3) {
    return (
      <>
        {['9', '9', '+', '1'].map((digit, index) => (
          <rect
            key={`${digit}-${index}`}
            x={47 + index * 38}
            y="22"
            width="28"
            height="28"
            rx="7"
            fill={index === 3 ? accentFill : surface}
            stroke={index === 3 ? 'currentColor' : muted}
          />
        ))}
        <path d="M69 17 C86 4 111 4 126 17" fill="none" stroke="currentColor" />
        <Chevron x={130} y={18} />
      </>
    );
  }
  return (
    <>
      <circle
        cx="76"
        cy="36"
        r="22"
        fill={surface}
        stroke={variant === 0 ? 'currentColor' : muted}
      />
      <circle
        cx="161"
        cy="36"
        r="22"
        fill={surface}
        stroke={variant === 1 ? 'currentColor' : muted}
      />
      <path d="M98 36 H137" stroke="currentColor" />
      <Chevron x={142} y={36} />
      <text
        x="76"
        y="40"
        fill="currentColor"
        textAnchor="middle"
        style={{ ...textStyle, fontSize: 11 }}
      >
        gcd
      </text>
      <text
        x="161"
        y="40"
        fill="currentColor"
        textAnchor="middle"
        style={{ ...textStyle, fontSize: 11 }}
      >
        mod
      </text>
    </>
  );
}

function StreamScene({ variant }: { variant: number }) {
  return (
    <>
      {[0, 1, 2, 3, 4].map((index) => (
        <circle
          key={index}
          cx={25 + index * 19}
          cy={20 + (index % 2) * 12}
          r={index === variant ? 5 : 3}
          fill={index === variant ? 'currentColor' : muted}
        />
      ))}
      <path
        d="M24 51 C76 66 101 11 132 35"
        fill="none"
        stroke="currentColor"
        strokeDasharray="3 3"
      />
      <Chevron x={136} y={35} />
      <rect x="145" y="19" width="70" height="34" rx="9" fill={accentFill} stroke="currentColor" />
      {[160, 176, 192].map((x, index) => (
        <rect
          key={x}
          x={x}
          y={29 + (index % 2) * 7}
          width="9"
          height={14 - (index % 2) * 7}
          rx="2"
          fill="currentColor"
          opacity={0.4 + index * 0.2}
        />
      ))}
    </>
  );
}

function SystemScene({ variant }: { variant: number }) {
  return (
    <>
      <rect x="22" y="24" width="42" height="26" rx="7" fill={surface} stroke="currentColor" />
      <rect
        x="99"
        y="12"
        width="42"
        height="22"
        rx="6"
        fill={variant === 2 ? accentFill : surface}
        stroke={variant === 2 ? 'currentColor' : muted}
      />
      <rect
        x="99"
        y="43"
        width="42"
        height="22"
        rx="6"
        fill={variant === 0 ? accentFill : surface}
        stroke={variant === 0 ? 'currentColor' : muted}
      />
      {[166, 190, 214].map((x, index) => (
        <rect
          key={x}
          x={x}
          y={18 + index * 7}
          width="18"
          height="30"
          rx="5"
          fill={index === variant % 3 ? accentFill : surface}
          stroke={index === variant % 3 ? 'currentColor' : muted}
        />
      ))}
      <path d="M65 37 H92 M142 23 H159 M142 54 H159" stroke={muted} />
      <Chevron x={96} y={37} />
      <Chevron x={163} y={23} />
      <Chevron x={163} y={54} />
    </>
  );
}

function sceneFor(spec: MindMapBranchVisualSpec): ReactNode {
  switch (spec.kind) {
    case 'sequence':
      return <SequenceScene variant={spec.variant} />;
    case 'pointers':
      return <PointerScene variant={spec.variant} />;
    case 'prefix':
      return <PrefixScene variant={spec.variant} />;
    case 'cycle':
      return <CycleScene variant={spec.variant} />;
    case 'tokens':
      return <TokenScene variant={spec.variant} />;
    case 'window':
      return <WindowScene variant={spec.variant} />;
    case 'stack':
      return <StackScene variant={spec.variant} />;
    case 'split':
      return <SplitScene variant={spec.variant} />;
    case 'hash':
      return <HashScene variant={spec.variant} />;
    case 'links':
      return <LinkScene variant={spec.variant} />;
    case 'race':
      return <RaceScene variant={spec.variant} />;
    case 'queue':
      return <QueueScene variant={spec.variant} />;
    case 'tree':
      return <TreeScene variant={spec.variant} />;
    case 'trie':
      return <TrieScene variant={spec.variant} />;
    case 'heap':
      return <HeapScene variant={spec.variant} />;
    case 'grid':
      return <GridScene variant={spec.variant} />;
    case 'database':
      return <DatabaseScene variant={spec.variant} />;
    case 'backtrack':
      return <BacktrackScene variant={spec.variant} />;
    case 'graph':
      return <GraphScene variant={spec.variant} />;
    case 'binary':
      return <BinaryScene variant={spec.variant} />;
    case 'dp':
      return <DpScene variant={spec.variant} />;
    case 'sort':
      return <SortScene variant={spec.variant} />;
    case 'interval':
      return <IntervalScene variant={spec.variant} />;
    case 'number':
      return <NumberScene variant={spec.variant} />;
    case 'stream':
      return <StreamScene variant={spec.variant} />;
    case 'system':
      return <SystemScene variant={spec.variant} />;
  }
}

export function mindMapBranchVisualSpec(
  tabId: MindMapAtlasTabId,
  branchId: string,
): MindMapBranchVisualSpec {
  const tabVisuals = MIND_MAP_BRANCH_VISUALS[tabId] as Record<string, MindMapBranchVisualSpec>;
  const spec = tabVisuals[branchId];
  if (!spec) throw new Error(`Missing Mind Map Atlas branch visual: ${tabId}/${branchId}`);
  return spec;
}

export function MindMapBranchVisual({
  tabId,
  branchId,
}: {
  tabId: MindMapAtlasTabId;
  branchId: string;
}) {
  const spec = mindMapBranchVisualSpec(tabId, branchId);
  return (
    <span
      className="mind-map-branch-visual"
      data-testid="mind-map-branch-visual"
      data-visual-key={`${tabId}/${branchId}`}
      data-visual-kind={`${spec.kind}-${spec.variant}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 240 72"
        preserveAspectRatio="xMidYMid meet"
        focusable="false"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      >
        {sceneFor(spec)}
      </svg>
    </span>
  );
}
