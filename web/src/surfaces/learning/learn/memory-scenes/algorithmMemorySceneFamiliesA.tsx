import { INK, PAPER, SOFT, type SceneProps } from './algorithmMemorySceneMeta';
import { Arrow, Caption, Critter } from './algorithmMemoryScenePrimitives';

export function BacktrackingScene({ revealed }: SceneProps) {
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

export function GraphScene({ revealed }: SceneProps) {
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

export function BinarySearchScene({ revealed }: SceneProps) {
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

export function GreedyScene({ revealed }: SceneProps) {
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

export function SlidingWindowScene({ revealed }: SceneProps) {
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
