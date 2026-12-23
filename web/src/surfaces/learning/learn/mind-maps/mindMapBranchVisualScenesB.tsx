import {
  Boxes,
  Chevron,
  accentFill,
  accentSoft,
  faint,
  muted,
  onAccent,
  surface,
  textStyle,
} from './mindMapBranchVisualPrimitives';

export function TreeScene({ variant }: { variant: number }) {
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

export function TrieScene({ variant }: { variant: number }) {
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

export function HeapScene({ variant }: { variant: number }) {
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

export function GridScene({ variant }: { variant: number }) {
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

export function DatabaseScene({ variant }: { variant: number }) {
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

export function BacktrackScene({ variant }: { variant: number }) {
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

export function GraphScene({ variant }: { variant: number }) {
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

export function BinaryScene({ variant }: { variant: number }) {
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

export function DpScene({ variant }: { variant: number }) {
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

export function SortScene({ variant }: { variant: number }) {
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

export function IntervalScene({ variant }: { variant: number }) {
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

export function NumberScene({ variant }: { variant: number }) {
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

export function StreamScene({ variant }: { variant: number }) {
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

export function SystemScene({ variant }: { variant: number }) {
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
