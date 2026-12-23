import { INK, PAPER, SOFT, type SceneProps } from './algorithmMemorySceneMeta';
import { Arrow, Caption, Critter } from './algorithmMemoryScenePrimitives';

export function SortingScene({ revealed }: SceneProps) {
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

export function IntervalsScene({ revealed }: SceneProps) {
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

export function PrefixSumScene({ revealed }: SceneProps) {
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

export function MathScene({ revealed }: SceneProps) {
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

export function StreamsScene({ revealed }: SceneProps) {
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
