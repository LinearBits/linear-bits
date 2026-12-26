import { useId } from 'react';
import type { PracticeExample, ExampleRow } from './practiceExample';
import './practice-example.css';
import { mathDiagrams } from './mathDiagrams';

function Mirror() {
  const pairs = ['mint', 'blue', 'gold'];
  return (
    <>
      {pairs.map((tone, index) => {
        const x = 65 + 46 * index;
        const top = 18 + 22 * index;
        return (
          <path
            key={tone}
            className={tone}
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            d={`M${x} 88 V${top + 9} q0 -9 9 -9 H${351 - x} q9 0 9 9 V88`}
          />
        );
      })}
      {Array.from('ABCCBA', (letter, index) => (
        <g
          key={index}
          transform={`translate(${65 + index * 46} 107)`}
          className={pairs[Math.min(index, 5 - index)]}
        >
          <rect x="-20" y="-20" width="40" height="40" rx="8" className="tile" />
          <text className="value" fontSize="23">
            {letter}
          </text>
          <text y="34" fontSize="14">
            {index}
          </text>
        </g>
      ))}
    </>
  );
}

function Gap() {
  return (
    <>
      <path
        d="M48 87H312 M48 79V95 M312 79V95"
        stroke="currentColor"
        strokeWidth="2.5"
        className="mint"
      />
      <path d="M165 81V93" stroke="currentColor" strokeWidth="2" />
      <text x="165" y="109">
        0
      </text>
      <text x="48" y="112" className="value">
        −12
      </text>
      <text x="312" y="112" className="value">
        15
      </text>
      <text x="180" y="48" className="value" fontSize="22">
        |−12 − 15| = 27
      </text>
    </>
  );
}

function Compass() {
  return (
    <>
      <circle cx="88" cy="79" r="44" stroke="currentColor" strokeWidth="1.5" fill="none" />
      <path className="mint" d="M88 115 L75 76 H101Z" fill="currentColor" />
      <path d="M88 43 L75 76 H101Z" fill="currentColor" opacity=".2" />
      <text x="88" y="20">
        N
      </text>
      <text x="148" y="79">
        E
      </text>
      <text x="88" y="138" className="value">
        S
      </text>
      <text x="28" y="79">
        W
      </text>
      <text x="253" y="57" className="value">
        L L U R R
      </text>
      <text x="258" y="99" className="value" fontSize="14">
        N → W → S → N → E → S
      </text>
    </>
  );
}

function Intervals() {
  const spans = [
    [1, 4],
    [3, 6],
    [8, 10],
    [12, 15],
    [1, 6],
    [8, 10],
    [12, 15],
  ] as const;
  return (
    <>
      <text x="46" y="46">
        Input
      </text>
      <text x="46" y="111">
        Merged
      </text>
      {spans.map(([start, end], index) => {
        const y = index === 1 ? 64 : index < 4 ? 28 : 111;
        const left = 98 + (start - 1) * 16;
        const right = 98 + (end - 1) * 16;
        return (
          <g key={index} className={start < 8 ? 'mint' : 'blue'}>
            <rect
              className="tile"
              x={left - 10}
              y={y - 14}
              width={right - left + 20}
              height="28"
              rx="9"
            />
            <text x={left} y={y}>
              {start}
            </text>
            <text x={right} y={y}>
              {end}
            </text>
            <path d={`M${left + 10} ${y}H${right - 12}`} stroke="currentColor" strokeWidth="2" />
          </g>
        );
      })}
    </>
  );
}

function Nodes({
  points,
  active,
  links,
  directed = false,
}: {
  points: [number, number, string][];
  active: number[];
  links: [number, number][];
  directed?: boolean;
}) {
  const arrowId = useId().replace(/:/g, '');
  return (
    <>
      {directed && (
        <defs>
          <marker
            id={arrowId}
            markerWidth="12"
            markerHeight="12"
            refX="30"
            refY="6"
            markerUnits="userSpaceOnUse"
            orient="auto"
            overflow="visible"
          >
            <path d="M0 1L11 6L0 11Z" fill="context-stroke" />
          </marker>
        </defs>
      )}
      {links.map(([from, to]) => {
        const start = points[from];
        const end = points[to];
        if (!start || !end) return null;
        return (
          <line
            key={`${from}-${to}`}
            x1={start[0]}
            y1={start[1]}
            x2={end[0]}
            y2={end[1]}
            strokeWidth="3"
            markerEnd={directed ? `url(#${arrowId})` : undefined}
            className={active.includes(from) && active.includes(to) ? 'mint' : undefined}
            stroke="currentColor"
          />
        );
      })}
      {points.map(([x, y, label], index) => (
        <g
          key={index}
          transform={`translate(${x} ${y})`}
          className={active.includes(index) ? 'mint' : undefined}
        >
          <circle r="18" className="tile" />
          <text className="value">{label}</text>
        </g>
      ))}
    </>
  );
}

function Tree() {
  return (
    <Nodes
      points={[
        [180, 25, '50'],
        [112, 75, '30'],
        [248, 75, '70'],
        [67, 124, '20'],
        [157, 124, '40'],
        [204, 124, '60'],
      ]}
      active={[0, 1, 4]}
      links={[
        [0, 1],
        [0, 2],
        [1, 3],
        [1, 4],
        [2, 5],
      ]}
    />
  );
}

function Roads() {
  const points: [number, number, string][] = [
    [40, 55, '0'],
    [95, 55, '1'],
    [150, 55, '2'],
    [205, 55, '3'],
    [265, 55, '4'],
    [320, 55, '5'],
  ];
  return (
    <>
      <Nodes
        points={points}
        active={[0, 3]}
        links={[
          [0, 1],
          [1, 2],
          [2, 3],
          [4, 5],
        ]}
      />
      {['0', '1', '1', '0', '−1', '−1'].map((value, index) => (
        <text key={index} x={points[index]?.[0]} y="105" className="value">
          {value}
        </text>
      ))}
      <text x="180" y="135" fontSize="14">
        Distance to the nearest station
      </text>
    </>
  );
}

function Critical() {
  return (
    <>
      <Nodes
        directed
        points={[
          [63, 74, '0'],
          [172, 23, '1'],
          [172, 74, '2'],
          [297, 74, '3'],
          [172, 127, '4'],
        ]}
        active={[0, 2, 3]}
        links={[
          [0, 1],
          [0, 2],
          [1, 3],
          [2, 3],
          [4, 3],
        ]}
      />
      <text x="63" y="104">
        3 min
      </text>
      <text x="297" y="104">
        1 min
      </text>
      <text x="172" y="100" fontSize="14">
        4 min
      </text>
    </>
  );
}

const diagrams = {
  ...mathDiagrams,
  mirror: Mirror,
  gap: Gap,
  compass: Compass,
  intervals: Intervals,
  tree: Tree,
  roads: Roads,
  critical: Critical,
};

function Rows({ rows }: { rows: ExampleRow[] }) {
  const hasLabels = rows.some((row) => row.label);
  const columns = Math.max(...rows.map((row) => row.values.length));
  const width = hasLabels ? 246 : 312;
  const cell = Math.min(width / columns, 52);
  const needsWideCells = rows.some((row) => row.values.some((entry) => entry.length > 4));
  return (
    <>
      {rows.map(({ label, values, focus, muted }, index) => {
        const size = needsWideCells ? Math.min(width / values.length, 116) : cell;
        const start = hasLabels ? 101 : (360 - size * values.length) / 2;
        return (
          <g key={index} transform={`translate(0 ${80 + (index - (rows.length - 1) / 2) * 43})`}>
            {label && (
              <text x="91" textAnchor="end" fontSize="15">
                {label}
              </text>
            )}
            {values.map((value, i) => {
              const selected = focus.includes(i);
              const tone = muted.includes(i) ? 'muted' : selected ? 'mint' : undefined;
              const operator = ['+', '−', '×', '÷', '=', '≡', '→', '↔', '|'].includes(value);
              const offset = start + size * i;
              return (
                <g key={i} className={tone} transform={`translate(${offset + size / 2} 0)`}>
                  {!operator && (
                    <rect
                      x={-size / 2 + 2}
                      y="-17"
                      width={size - 4}
                      height="34"
                      rx="7"
                      className="tile"
                    />
                  )}
                  <text
                    className="value"
                    fontSize={Math.min(17, (size - 8) / (value.length * 0.64))}
                  >
                    {value}
                  </text>
                </g>
              );
            })}
          </g>
        );
      })}
    </>
  );
}

export function PracticeIllustration({
  example,
  title,
  titleId,
}: {
  example: PracticeExample;
  title: string;
  titleId: string;
}) {
  const Diagram = example.diagram && diagrams[example.diagram];
  return (
    <svg className="practice-example" viewBox="0 0 360 210" role="img" aria-labelledby={titleId}>
      <title id={titleId}>
        {title}. {example.caption} Output {example.result}
      </title>
      {Diagram ? <Diagram /> : example.rows && <Rows rows={example.rows} />}
      <text x="180" y="163" fontSize="13">
        {example.caption}
      </text>
      <g className="mint">
        <rect className="tile" x="16" y="177" width="328" height="29" rx="14.5" />
        <text x="180" y="192" className="value" fontSize="16">
          {example.display ?? example.result.replaceAll('\n', '  ·  ')}
        </text>
      </g>
    </svg>
  );
}
