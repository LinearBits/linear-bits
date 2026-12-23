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

export function SequenceScene({ variant }: { variant: number }) {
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

export function PointerScene({ variant }: { variant: number }) {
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

export function PrefixScene({ variant }: { variant: number }) {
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

export function CycleScene({ variant }: { variant: number }) {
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

export function TokenScene({ variant }: { variant: number }) {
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

export function WindowScene({ variant }: { variant: number }) {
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

export function StackScene({ variant }: { variant: number }) {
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

export function SplitScene({ variant }: { variant: number }) {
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

export function HashScene({ variant }: { variant: number }) {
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

export function LinkScene({ variant }: { variant: number }) {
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

export function RaceScene({ variant }: { variant: number }) {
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

export function QueueScene({ variant }: { variant: number }) {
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
