import { useId, type ReactNode } from 'react';

const INK = 'var(--ink, var(--text, currentColor))';
const MUTED = 'var(--ink3, color-mix(in srgb, var(--text, currentColor) 58%, transparent))';
const PANEL = 'var(--panel, var(--surface, var(--bg, transparent)))';
const SOFT =
  'color-mix(in srgb, var(--scene-accent) 14%, var(--panel, var(--surface, transparent)))';
const ACCENT = 'var(--scene-accent, var(--accent, currentColor))';
const BAD = 'var(--bad, var(--scene-accent, currentColor))';

function Label({
  x,
  y,
  children,
  anchor = 'middle',
  accent = false,
  size = 9,
}: {
  x: number;
  y: number;
  children: ReactNode;
  anchor?: 'start' | 'middle' | 'end';
  accent?: boolean;
  size?: number;
}) {
  return (
    <text
      x={x}
      y={y}
      fill={accent ? ACCENT : MUTED}
      fontFamily="inherit"
      fontSize={size}
      fontWeight={accent ? 750 : 650}
      letterSpacing={accent ? '0.02em' : undefined}
      textAnchor={anchor}
    >
      {children}
    </text>
  );
}

function Chip({
  x,
  y,
  label,
  active = false,
  width = 32,
}: {
  x: number;
  y: number;
  label: string | number;
  active?: boolean;
  width?: number;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect
        width={width}
        height="30"
        rx="8"
        fill={active ? SOFT : PANEL}
        stroke={active ? ACCENT : MUTED}
        strokeWidth={active ? 2.5 : 1.35}
      />
      <text
        x={width / 2}
        y="19"
        fill={active ? ACCENT : INK}
        fontFamily="inherit"
        fontSize="11"
        fontWeight="800"
        textAnchor="middle"
      >
        {label}
      </text>
    </g>
  );
}

function Arrow({
  x1,
  y1,
  x2,
  y2,
  markerId,
  dashed = false,
  muted = false,
  curve,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  markerId: string;
  dashed?: boolean;
  muted?: boolean;
  curve?: number;
}) {
  return (
    <path
      d={
        curve
          ? `M ${x1} ${y1} Q ${(x1 + x2) / 2} ${Math.min(y1, y2) - curve} ${x2} ${y2}`
          : `M ${x1} ${y1} L ${x2} ${y2}`
      }
      fill="none"
      markerEnd={`url(#${markerId})`}
      stroke={muted ? MUTED : ACCENT}
      strokeDasharray={dashed ? '5 5' : undefined}
      strokeWidth="2.3"
    />
  );
}

function SceneArrowMarker({ id }: { id: string }) {
  return (
    <marker
      id={id}
      markerHeight="8"
      markerWidth="8"
      orient="auto"
      refX="6"
      refY="3"
      viewBox="0 0 7 6"
    >
      <path d="M0 0 L7 3 L0 6 Z" fill={ACCENT} />
    </marker>
  );
}

const diagrams = {
  'frequency-counts-single-pass': ['ONE WALK', 'read 3, then file 3 → 1'],
  'frequency-counts-fresh-slot': ['A MISSING KEY STARTS AT ZERO', 'counts[3] = 0 + 1'],
  'frequency-counts-closed-census': ['ONE KEY PER DISTINCT VALUE', '3 + 2 + 1 = 6 sightings'],
  'top-k-frequent-six-votes': ['COUNT BEFORE RANKING', '1 appears 3 times; 2 twice; 3 once'],
  'top-k-frequent-door-numbers': ['THE COUNT PICKS THE BUCKET', 'value 1 has count 3 → bucket 3'],
  'top-k-frequent-stop-at-two': ['READ FROM HIGHEST COUNT', 'k = 2 · return [1, 2]'],
  'subarray-k-odometer-subtraction': [
    'SUBTRACT TWO PREFIXES',
    '14 − 7 = 7, the value between them',
  ],
  'subarray-k-ledger-of-readings': ['LOOK UP PREFIX − K', '14 − 7 = 7 · one earlier match'],
  'subarray-k-empty-odometer': ['SEED THE EMPTY PREFIX', 'prefix 2 needs 0 · count this span'],
  'prep-trees-path-sum-to-k-standing-prefixes': ['ONE DOWNWARD PATH', '18 − 10 = 8 · path 5 → 3'],
  'prep-trees-path-sum-to-k-undo-on-exit': [
    'REMOVE LEFT PREFIXES',
    '15 is gone before visiting 11',
  ],
  'prep-trees-path-sum-to-k-three-zeros': [
    'COUNT REPEATED PREFIXES',
    'zero appears 3 times on this path',
  ],
  'continuous-k-rungs-mod-six': ['MATCH THE REMAINDER', '5 → 1 → 5 · the middle adds 6'],
  'continuous-k-clock-of-six': ['SAME SLOT, WHOLE LAP', 'remainder 5 returns after 2 values'],
  'continuous-k-first-index-wins': ['KEEP THE FIRST INDEX', 'index 2 − index 0 = 2 · true'],
  'prep-trees-lowest-common-ancestor-of-a-binary-tree-both-hands-full': [
    'BOTH SIDES RETURN A HIT',
    '6 and 4 meet at 5 → answer 5',
  ],
  'prep-trees-lowest-common-ancestor-of-a-binary-tree-one-hand-full': [
    'PASS THE SINGLE HIT UP',
    'only node 5 has both results',
  ],
  'prep-trees-lowest-common-ancestor-of-a-binary-tree-stop-digging': [
    'RETURN AT THE TARGET',
    '5 is above 4 → answer 5',
  ],
  'strings-first-unique-census-first': [
    'COUNT THE WHOLE STRING',
    'finish the census before choosing',
  ],
  'strings-first-unique-walk-the-string': [
    'SCAN THE ORIGINAL ORDER',
    'first count 1 is w at index 1',
  ],
  'strings-first-unique-alphabet-lies': [
    'THE TABLE CANNOT PICK FIRST',
    'all counts are 1 · scan cba',
  ],
} as const;

export type TwoSumFamilySceneId = keyof typeof diagrams;

export function isTwoSumFamilySceneId(id: string): id is TwoSumFamilySceneId {
  return Object.prototype.hasOwnProperty.call(diagrams, id);
}

function Row({
  values,
  x,
  y,
  gap = 39,
  active = [],
  muted = [],
}: {
  values: readonly (string | number)[];
  x: number;
  y: number;
  gap?: number;
  active?: readonly number[];
  muted?: readonly number[];
}) {
  return (
    <g>
      {values.map((value, index) => (
        <g key={index} opacity={muted.includes(index) ? 0.42 : 1}>
          <Chip x={x + index * gap} y={y} label={value} active={active.includes(index)} />
        </g>
      ))}
    </g>
  );
}

function Box({
  x,
  y,
  width,
  height,
  title,
  rows,
  activeRow = -1,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  title: string;
  rows: readonly string[];
  activeRow?: number;
}) {
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        rx="10"
        fill={PANEL}
        stroke={ACCENT}
        strokeWidth="1.8"
      />
      <Label x={x + width / 2} y={y + 16} accent size={8}>
        {title}
      </Label>
      {rows.map((row, index) => (
        <Label
          key={index}
          x={x + width / 2}
          y={y + 31 + index * 16}
          accent={index === activeRow}
          size={9}
        >
          {row}
        </Label>
      ))}
    </g>
  );
}

function Node({
  x,
  y,
  value,
  active = false,
  faded = false,
}: {
  x: number;
  y: number;
  value: string | number;
  active?: boolean;
  faded?: boolean;
}) {
  return (
    <g opacity={faded ? 0.38 : 1}>
      <circle
        cx={x}
        cy={y}
        r="16"
        fill={active ? SOFT : PANEL}
        stroke={active ? ACCENT : MUTED}
        strokeWidth={active ? 2.4 : 1.35}
      />
      <text
        x={x}
        y={y + 4}
        textAnchor="middle"
        fill={active ? ACCENT : INK}
        fontSize="11"
        fontWeight="800"
      >
        {value}
      </text>
    </g>
  );
}

function Body({ id, arrow }: { id: TwoSumFamilySceneId; arrow: string }): ReactNode {
  switch (id) {
    case 'frequency-counts-single-pass':
      return (
        <>
          <Row values={[1, 1, 1, 2, 2, 3]} x={45} y={39} gap={38} active={[5]} />
          <Arrow x1={175} y1={73} x2={175} y2={91} markerId={arrow} />
          <Box
            x={76}
            y={93}
            width={168}
            height={44}
            title="COUNTS SO FAR"
            rows={['1×3  ·  2×2  ·  3×1']}
            activeRow={0}
          />
        </>
      );
    case 'frequency-counts-fresh-slot':
      return (
        <>
          <Chip x={44} y={75} label="3" active />
          <Label x={60} y={66}>
            read
          </Label>
          <Arrow x1={84} y1={90} x2={158} y2={90} markerId={arrow} />
          <Box
            x={168}
            y={47}
            width={118}
            height={88}
            title="COUNTS"
            rows={['1 → 3', '2 → 2', '3 → 0 + 1']}
            activeRow={2}
          />
        </>
      );
    case 'frequency-counts-closed-census':
      return (
        <>
          <Row values={[1, 1, 1, 2, 2, 3]} x={45} y={39} gap={38} active={[0, 1, 2, 3, 4, 5]} />
          <Arrow x1={160} y1={76} x2={160} y2={90} markerId={arrow} />
          <Box
            x={91}
            y={92}
            width={138}
            height={45}
            title="RETURN MAP"
            rows={['1→3  ·  2→2  ·  3→1']}
            activeRow={0}
          />
        </>
      );
    case 'top-k-frequent-six-votes':
      return (
        <>
          <Row values={[1, 1, 1, 2, 2, 3]} x={45} y={39} gap={38} active={[0, 1, 2]} />
          <Arrow x1={160} y1={74} x2={160} y2={91} markerId={arrow} />
          <Box
            x={83}
            y={93}
            width={154}
            height={44}
            title="FREQUENCY MAP"
            rows={['1×3  ·  2×2  ·  3×1']}
            activeRow={0}
          />
        </>
      );
    case 'top-k-frequent-door-numbers':
      return (
        <>
          <Label x={61} y={54}>
            value 1
          </Label>
          <Chip x={45} y={62} label="3×" active />
          <Arrow x1={85} y1={77} x2={125} y2={77} markerId={arrow} />
          <Box
            x={134}
            y={38}
            width={133}
            height={94}
            title="COUNT BUCKETS"
            rows={['3 → [1]', '2 → [2]', '1 → [3]']}
            activeRow={0}
          />
        </>
      );
    case 'top-k-frequent-stop-at-two':
      return (
        <>
          <Box
            x={42}
            y={40}
            width={106}
            height={97}
            title="BUCKETS"
            rows={['3 → [1]', '2 → [2]', '1 → [3]']}
            activeRow={0}
          />
          <Arrow x1={157} y1={88} x2={202} y2={88} markerId={arrow} />
          <Box
            x={213}
            y={64}
            width={74}
            height={48}
            title="TOP 2"
            rows={['[1, 2]']}
            activeRow={0}
          />
        </>
      );
    case 'subarray-k-odometer-subtraction':
      return (
        <>
          <Label x={136} y={48}>
            prefix 7
          </Label>
          <Label x={179} y={48} accent>
            prefix 14
          </Label>
          <Row values={[3, 4, 7, 2, -3]} x={63} y={65} gap={42} active={[2]} muted={[3, 4]} />
          <path d="M137 111V121H179V111" stroke={ACCENT} strokeWidth="2.2" />
          <Label x={158} y={136} accent>
            isolated value: 7
          </Label>
        </>
      );
    case 'subarray-k-ledger-of-readings':
      return (
        <>
          <Box
            x={33}
            y={58}
            width={95}
            height={62}
            title="CURRENT"
            rows={['prefix 14', 'need 7']}
            activeRow={1}
          />
          <Arrow x1={139} y1={89} x2={175} y2={89} markerId={arrow} />
          <Box
            x={187}
            y={43}
            width={103}
            height={94}
            title="EARLIER PREFIXES"
            rows={['0 → 1', '3 → 1', '7 → 1']}
            activeRow={2}
          />
        </>
      );
    case 'subarray-k-empty-odometer':
      return (
        <>
          <Box x={28} y={58} width={75} height={56} title="SEED" rows={['0 → 1']} activeRow={0} />
          <Arrow x1={114} y1={85} x2={150} y2={85} markerId={arrow} />
          <Row values={[1, 1, 1]} x={165} y={69} gap={40} active={[0, 1]} muted={[2]} />
          <Label x={225} y={120} accent>
            1 + 1 = 2
          </Label>
        </>
      );
    case 'prep-trees-path-sum-to-k-standing-prefixes':
      return (
        <>
          <path d="M120 47L120 73L120 106" stroke={MUTED} strokeWidth="2.2" />
          <Node x={120} y={45} value={10} />
          <Node x={120} y={84} value={5} active />
          <Node x={120} y={123} value={3} active />
          <Label x={189} y={51}>
            prefix 10
          </Label>
          <Label x={189} y={88}>
            prefix 15
          </Label>
          <Label x={189} y={127} accent>
            prefix 18
          </Label>
        </>
      );
    case 'prep-trees-path-sum-to-k-undo-on-exit':
      return (
        <>
          <path
            d="M160 48L89 84M160 48L228 84M89 93L70 120M228 93L244 120"
            stroke={MUTED}
            strokeWidth="2"
          />
          <Node x={160} y={44} value={10} />
          <Node x={88} y={86} value={5} faded />
          <Node x={70} y={122} value={3} faded />
          <Node x={228} y={86} value="−3" />
          <Node x={244} y={122} value={11} active />
          <rect
            x={18}
            y={38}
            width={105}
            height={28}
            rx="8"
            fill={PANEL}
            stroke={BAD}
            strokeWidth="1.5"
          />
          <text
            x={70}
            y={56}
            fill={BAD}
            fontFamily="inherit"
            fontSize="8"
            fontWeight="750"
            textAnchor="middle"
          >
            prefix 15 removed
          </text>
        </>
      );
    case 'prep-trees-path-sum-to-k-three-zeros':
      return (
        <>
          <Row values={[1, -1, 1, -1]} x={40} y={53} gap={44} active={[0, 1, 2, 3]} />
          <Label x={62} y={108}>
            1
          </Label>
          <Label x={106} y={108} accent>
            0
          </Label>
          <Label x={150} y={108}>
            1
          </Label>
          <Label x={194} y={108} accent>
            0
          </Label>
          <Box
            x={225}
            y={52}
            width={68}
            height={69}
            title="PREFIX 0"
            rows={['seed 1', '+ 2 hits', 'count 3']}
            activeRow={2}
          />
        </>
      );
    case 'continuous-k-rungs-mod-six':
      return (
        <>
          <Row values={[23, 2, 4]} x={74} y={69} gap={62} active={[1, 2]} />
          <Label x={90} y={57} accent>
            r5
          </Label>
          <Label x={152} y={57}>
            r1
          </Label>
          <Label x={214} y={57} accent>
            r5
          </Label>
          <path d="M140 109V119H246V109" stroke={ACCENT} strokeWidth="2.2" />
          <Label x={192} y={136} accent>
            2 + 4 = 6
          </Label>
        </>
      );
    case 'continuous-k-clock-of-six':
      return (
        <>
          {[0, 1, 2, 3, 4, 5].map((value) => {
            const angle = (value / 6) * Math.PI * 2 - Math.PI / 2;
            return (
              <Node
                key={value}
                x={158 + Math.cos(angle) * 67}
                y={80 + Math.sin(angle) * 35}
                value={value}
                active={value === 5}
              />
            );
          })}
          <path
            d="M151 75A19 19 0 1 1 170 100"
            fill="none"
            stroke={ACCENT}
            strokeWidth="2.2"
            markerEnd={`url(#${arrow})`}
          />
          <Label x={158} y={91} accent size={10}>
            +6
          </Label>
        </>
      );
    case 'continuous-k-first-index-wins':
      return (
        <>
          <Row values={[5, 0, 0]} x={43} y={70} gap={42} active={[0, 2]} />
          <Label x={59} y={59}>
            r2 @0
          </Label>
          <Label x={101} y={59}>
            r2 @1
          </Label>
          <Label x={143} y={59}>
            r2 @2
          </Label>
          <Arrow x1={177} y1={85} x2={214} y2={85} markerId={arrow} />
          <Box
            x={225}
            y={58}
            width={70}
            height={58}
            title="FIRST"
            rows={['r2 → 0']}
            activeRow={0}
          />
        </>
      );
    case 'prep-trees-lowest-common-ancestor-of-a-binary-tree-both-hands-full':
      return (
        <>
          <Node x={160} y={65} value={5} active />
          <Node x={84} y={112} value={6} />
          <Node x={236} y={112} value={4} />
          <Arrow x1={98} y1={103} x2={145} y2={73} markerId={arrow} />
          <Arrow x1={222} y1={103} x2={175} y2={73} markerId={arrow} />
          <Label x={78} y={76}>
            left hit
          </Label>
          <Label x={242} y={76}>
            right hit
          </Label>
          <Label x={160} y={120} accent>
            both non-null
          </Label>
        </>
      );
    case 'prep-trees-lowest-common-ancestor-of-a-binary-tree-one-hand-full':
      return (
        <>
          <Box
            x={18}
            y={53}
            width={82}
            height={74}
            title="NODE 2"
            rows={['L null', 'R 4', 'pass 4 ↑']}
            activeRow={2}
          />
          <Arrow x1={104} y1={91} x2={120} y2={91} markerId={arrow} />
          <Box
            x={121}
            y={53}
            width={78}
            height={74}
            title="NODE 5"
            rows={['L 6', 'R 4', 'answer 5']}
            activeRow={2}
          />
          <Arrow x1={204} y1={91} x2={220} y2={91} markerId={arrow} />
          <Box
            x={221}
            y={53}
            width={82}
            height={74}
            title="ROOT 3"
            rows={['L 5', 'R null', 'pass 5 ↑']}
            activeRow={2}
          />
        </>
      );
    case 'prep-trees-lowest-common-ancestor-of-a-binary-tree-stop-digging':
      return (
        <>
          <path d="M69 51L92 65" stroke={MUTED} strokeWidth="2" />
          <path
            d="M114 78L137 92M159 105L182 118"
            stroke={MUTED}
            strokeWidth="2"
            strokeDasharray="4 4"
          />
          <Node x={56} y={43} value={3} />
          <Node x={101} y={70} value={5} active />
          <Node x={146} y={97} value={2} faded />
          <Node x={191} y={124} value={4} faded />
          <Label x={235} y={76} accent>
            p = 5 returns
          </Label>
          <Label x={236} y={113}>
            q = 4 unseen
          </Label>
        </>
      );
    case 'strings-first-unique-census-first':
      return (
        <>
          <Row values={['s', 'w', 'i', 's', 's']} x={48} y={45} gap={48} active={[0, 1, 2, 3, 4]} />
          <Arrow x1={160} y1={80} x2={160} y2={91} markerId={arrow} />
          <Box
            x={76}
            y={92}
            width={168}
            height={44}
            title="WHOLE COUNT"
            rows={['s×3  ·  w×1  ·  i×1']}
            activeRow={0}
          />
        </>
      );
    case 'strings-first-unique-walk-the-string':
      return (
        <>
          <Box
            x={37}
            y={40}
            width={246}
            height={42}
            title="FINISHED COUNTS"
            rows={['s×3  ·  w×1  ·  i×1']}
          />
          <Row
            values={['s', 'w', 'i', 's', 's']}
            x={40}
            y={90}
            gap={52}
            active={[1]}
            muted={[2, 3, 4]}
          />
          {[0, 1, 2, 3, 4].map((index) => (
            <Label key={index} x={56 + index * 52} y={134} accent={index === 1}>
              {index}
            </Label>
          ))}
        </>
      );
    case 'strings-first-unique-alphabet-lies':
      return (
        <>
          <Label x={84} y={55} accent>
            STRING ORDER
          </Label>
          <Label x={236} y={55}>
            TABLE ORDER
          </Label>
          <Row values={['c', 'b', 'a']} x={29} y={72} gap={39} active={[0]} />
          <Row values={['a', 'b', 'c']} x={183} y={72} gap={39} />
          <Label x={84} y={127} accent>
            c @ index 0
          </Label>
          <text
            x={236}
            y={127}
            fill={BAD}
            fontFamily="inherit"
            fontSize="9"
            fontWeight="750"
            textAnchor="middle"
          >
            a @ index 2
          </text>
        </>
      );
  }
}

export function TwoSumFamilySceneArt({ id }: { id: TwoSumFamilySceneId }) {
  const instance = useId().replaceAll(':', '');
  const arrow = `family-scene-arrow-${instance}`;
  const grid = `family-scene-grid-${instance}`;
  const [heading, footer] = diagrams[id];
  return (
    <svg
      viewBox="0 0 320 168"
      preserveAspectRatio="xMidYMid meet"
      data-scene-family-art={id}
      focusable="false"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <SceneArrowMarker id={arrow} />
        <pattern id={grid} width="16" height="16" patternUnits="userSpaceOnUse">
          <path d="M16 0H0V16" fill="none" stroke={MUTED} strokeOpacity="0.16" strokeWidth="0.7" />
        </pattern>
      </defs>
      <rect width="320" height="168" fill="transparent" />
      <rect width="320" height="168" fill={`url(#${grid})`} />
      <text
        x="160"
        y="22"
        textAnchor="middle"
        fill={ACCENT}
        fontFamily="inherit"
        fontSize="9"
        fontWeight="800"
        letterSpacing="0.07em"
      >
        {heading}
      </text>
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <Body id={id} arrow={arrow} />
      </g>
      <text
        x="160"
        y="150"
        textAnchor="middle"
        fill={INK}
        fontFamily="inherit"
        fontSize="9"
        fontWeight="750"
      >
        {footer}
      </text>
    </svg>
  );
}
