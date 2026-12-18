import type { DataStructureMemorySceneModel } from './dataStructureMemoryVisualRegistry';
import { Arrow, Label } from './dataStructureSceneMarks';
import { sceneToken } from './dataStructureSceneShared';

const JOIN_LEFT_ROWS = [
  ['1', 'ADA'],
  ['2', 'BEN'],
  ['3', 'CY'],
  ['4', 'DEV'],
] as const;
const JOIN_RIGHT_ROWS = [
  ['1', 'O7'],
  ['1', 'O9'],
  ['4', 'O2'],
  ['∅', 'O5'],
] as const;

/** Two tables, matched keys bridged, unmatched left rows left for the keep rule. */
function DatabaseJoinScene({
  markerId,
  model,
}: {
  markerId: string;
  model: DataStructureMemorySceneModel;
}) {
  const rowY = (index: number) => 77 + index * 26;
  const tables = [
    { x: 18, label: sceneToken(model, 0, 'LEFT').slice(0, 6), rows: JOIN_LEFT_ROWS },
    { x: 190, label: sceneToken(model, 1, 'RIGHT').slice(0, 6), rows: JOIN_RIGHT_ROWS },
  ] as const;

  return (
    <g data-scene-structure="join-bridge-tables" data-scene-variant={model.variant}>
      <Label x={160} y={25} accent>
        MATCH KEYS · KEEP RULE
      </Label>
      {tables.map((table) => (
        <g key={table.x}>
          <rect
            x={table.x}
            y="38"
            width="112"
            height="132"
            rx="10"
            className="ds-memory-scene__node"
          />
          <Label x={table.x + 56} y={56} accent small>
            {table.label}
          </Label>
          <path
            d={`M${table.x} 64 H${table.x + 112} M${table.x + 36} 64 V170`}
            className="ds-memory-scene__line"
          />
          {table.rows.map(([key, value], rowIndex) => {
            const unmatched = table.x === 18 && (rowIndex === 1 || rowIndex === 2);
            return (
              <g key={`${table.x}-${value}`}>
                {rowIndex > 0 ? (
                  <path
                    d={`M${table.x} ${64 + rowIndex * 26} H${table.x + 112}`}
                    className="ds-memory-scene__line ds-memory-scene__line--muted"
                  />
                ) : null}
                <Label x={table.x + 18} y={rowY(rowIndex) + 4} accent={unmatched} small>
                  {key}
                </Label>
                <Label x={table.x + 74} y={rowY(rowIndex) + 4} accent={unmatched} small>
                  {value}
                </Label>
              </g>
            );
          })}
        </g>
      ))}
      <Arrow d={`M131 ${rowY(0)} H188`} markerId={markerId} accent />
      <Arrow
        d={`M131 ${rowY(0)} C152 ${rowY(0)} 166 ${rowY(1)} 188 ${rowY(1)}`}
        markerId={markerId}
        accent
      />
      <Arrow
        d={`M131 ${rowY(3)} C152 ${rowY(3)} 166 ${rowY(2)} 188 ${rowY(2)}`}
        markerId={markerId}
        accent
      />
      {[1, 2].map((rowIndex) => (
        <g key={rowIndex}>
          <path
            d={`M131 ${rowY(rowIndex)} H148`}
            className="ds-memory-scene__line ds-memory-scene__line--muted"
          />
          <Label x={160} y={rowY(rowIndex) + 4} accent small>
            ∅
          </Label>
        </g>
      ))}
      <Label x={160} y={184} accent small>
        INNER · LEFT · ANTI
      </Label>
    </g>
  );
}

const GROUP_ROWS = [
  { key: 'A', value: '4', tray: 0 },
  { key: 'B', value: '2', tray: 1 },
  { key: 'A', value: '3', tray: 0 },
  { key: 'C', value: '5', tray: 2 },
  { key: 'B', value: '0', tray: undefined },
  { key: 'A', value: '1', tray: 0 },
] as const;
const GROUP_TRAYS = [
  { key: 'A', fold: 'COUNT 3', passes: true },
  { key: 'B', fold: 'COUNT 1', passes: false },
  { key: 'C', fold: 'COUNT 1', passes: false },
] as const;

/** Rows filtered by WHERE, folded into one tray per key, trays filtered by HAVING. */
function DatabaseGroupScene({
  markerId,
  model,
}: {
  markerId: string;
  model: DataStructureMemorySceneModel;
}) {
  const rowY = (index: number) => 40 + index * 22;
  const trayY = (index: number) => 38 + index * 46;

  return (
    <g data-scene-structure="group-having-ledger" data-scene-variant={model.variant}>
      <Label x={160} y={25} accent>
        WHERE · GROUP BY · HAVING
      </Label>
      {GROUP_ROWS.map((row, index) => {
        const filtered = row.tray === undefined;
        return (
          <g key={`${row.key}-${index}`}>
            <rect
              x="18"
              y={rowY(index)}
              width="92"
              height="18"
              rx="4"
              className={filtered ? 'ds-memory-scene__wash' : 'ds-memory-scene__node'}
            />
            <Label x={40} y={rowY(index) + 13} accent={!filtered && row.tray === 0} small>
              {row.key}
            </Label>
            <Label x={84} y={rowY(index) + 13} small>
              {row.value}
            </Label>
            {filtered ? (
              <path
                d={`M22 ${rowY(index) + 9} H106`}
                className="ds-memory-scene__line ds-memory-scene__line--muted"
              />
            ) : (
              <Arrow
                d={`M111 ${rowY(index) + 9} C150 ${rowY(index) + 9} 160 ${
                  trayY(row.tray) + 20
                } 190 ${trayY(row.tray) + 20}`}
                markerId={markerId}
                accent={row.tray === 0}
                muted={row.tray !== 0}
              />
            )}
          </g>
        );
      })}
      {GROUP_TRAYS.map((tray, index) => (
        <g key={tray.key}>
          <rect
            x="194"
            y={trayY(index)}
            width="108"
            height="40"
            rx="8"
            className={
              tray.passes
                ? 'ds-memory-scene__node ds-memory-scene__node--active'
                : 'ds-memory-scene__node'
            }
          />
          <Label x={212} y={trayY(index) + 24} accent={tray.passes}>
            {tray.key}
          </Label>
          <Label x={264} y={trayY(index) + 17} accent={tray.passes} small>
            {tray.passes ? 'KEEP' : 'DROP'}
          </Label>
          <Label x={264} y={trayY(index) + 31} small>
            {tray.fold}
          </Label>
        </g>
      ))}
      <Label x={160} y={184} accent small>
        HAVING COUNT ≥ 2
      </Label>
    </g>
  );
}

const LADDER_ROWS = [
  ['1', '0', '0'],
  ['2', '1', '1'],
  ['3', '1', '1'],
  ['4', '2', '2'],
  ['5', '2', '2'],
] as const;
const LADDER_NODES = [
  { id: '1', x: 238, y: 56 },
  { id: '2', x: 208, y: 106 },
  { id: '3', x: 274, y: 106 },
  { id: '4', x: 180, y: 154 },
  { id: '5', x: 236, y: 154 },
] as const;

/** One table aliased twice: every managerId points one level up the same rows. */
function DatabaseSelfJoinScene({
  markerId,
  model,
}: {
  markerId: string;
  model: DataStructureMemorySceneModel;
}) {
  const node = (id: string) => LADDER_NODES.find((candidate) => candidate.id === id)!;
  const pointers = LADDER_ROWS.filter(([, manager]) => manager !== '0').map(([id, manager]) => ({
    from: node(id),
    to: node(manager),
    accent: manager === '2',
  }));

  return (
    <g data-scene-structure="self-join-ladder" data-scene-variant={model.variant}>
      <Label x={160} y={25} accent>
        SELF JOIN · ONE LEVEL PER PASS
      </Label>
      <rect x="18" y="38" width="126" height="132" rx="10" className="ds-memory-scene__node" />
      <path d="M18 60 H144 M60 38 V170 M102 38 V170" className="ds-memory-scene__line" />
      {['ID', 'MGR', 'DEPTH'].map((header, index) => (
        <Label key={header} x={39 + index * 42} y={53} accent small>
          {header}
        </Label>
      ))}
      {LADDER_ROWS.map((row, rowIndex) => (
        <g key={row[0]}>
          {rowIndex > 0 ? (
            <path
              d={`M18 ${60 + rowIndex * 22} H144`}
              className="ds-memory-scene__line ds-memory-scene__line--muted"
            />
          ) : null}
          {row.map((value, columnIndex) => (
            <Label
              key={`${row[0]}-${columnIndex}`}
              x={39 + columnIndex * 42}
              y={75 + rowIndex * 22}
              accent={row[1] === '2'}
              small
            >
              {value}
            </Label>
          ))}
        </g>
      ))}
      {pointers.map(({ from, to, accent }) => {
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const length = Math.hypot(dx, dy);
        const ux = dx / length;
        const uy = dy / length;
        return (
          <Arrow
            key={`${from.id}-${to.id}`}
            d={`M${(from.x + ux * 15).toFixed(1)} ${(from.y + uy * 15).toFixed(1)} L${(
              to.x -
              ux * 19
            ).toFixed(1)} ${(to.y - uy * 19).toFixed(1)}`}
            markerId={markerId}
            accent={accent}
            muted={!accent}
          />
        );
      })}
      {LADDER_NODES.map((ladderNode) => (
        <g key={ladderNode.id}>
          <circle
            cx={ladderNode.x}
            cy={ladderNode.y}
            r="14"
            className={
              ladderNode.id === '2'
                ? 'ds-memory-scene__node ds-memory-scene__node--active'
                : 'ds-memory-scene__node'
            }
          />
          <text
            x={ladderNode.x}
            y={ladderNode.y + 4.5}
            textAnchor="middle"
            className="ds-memory-scene__value"
          >
            {ladderNode.id}
          </text>
        </g>
      ))}
      <Label x={226} y={184} accent small>
        E.MGR = M.ID
      </Label>
    </g>
  );
}

export function DatabaseScene({
  markerId,
  model,
}: {
  markerId: string;
  model: DataStructureMemorySceneModel | undefined;
}) {
  if (model?.variant === 'join-bridge')
    return <DatabaseJoinScene markerId={markerId} model={model} />;
  if (model?.variant === 'group-ledger') {
    return <DatabaseGroupScene markerId={markerId} model={model} />;
  }
  if (model?.variant === 'self-join-ladder') {
    return <DatabaseSelfJoinScene markerId={markerId} model={model} />;
  }
  const partitions = [
    {
      x: 18,
      label: sceneToken(model, 0, 'ENG').slice(0, 6),
      rows: [
        ['MIA', '140', '1'],
        ['LEO', '120', '2'],
        ['NOA', '120', '2'],
        ['ZOE', '90', '3'],
      ],
    },
    {
      x: 164,
      label: sceneToken(model, 1, 'SALES').slice(0, 6),
      rows: [
        ['ARI', '150', '1'],
        ['KAI', '125', '2'],
        ['IVA', '110', '3'],
        ['MAX', '80', '4'],
      ],
    },
  ] as const;

  return (
    <g data-scene-structure="partition-rank-table" data-scene-variant={model?.variant}>
      <Label x={160} y={25} accent>
        PARTITION · DENSE RANK · FILTER
      </Label>
      {partitions.map((partition) => (
        <g key={partition.x}>
          <rect
            x={partition.x}
            y="38"
            width="138"
            height="132"
            rx="10"
            className="ds-memory-scene__node"
          />
          <rect
            x={partition.x + 3}
            y="63"
            width="132"
            height="80"
            rx="6"
            className="ds-memory-scene__wash"
          />
          <Label x={partition.x + 69} y={56} accent small>
            {partition.label}
          </Label>
          <path
            d={`M${partition.x} 64 H${partition.x + 138} M${partition.x + 48} 38 V170 M${
              partition.x + 96
            } 38 V170`}
            className="ds-memory-scene__line"
          />
          {partition.rows.map((row, rowIndex) => (
            <g key={`${partition.x}-${row[0]}`}>
              <path
                d={`M${partition.x} ${88 + rowIndex * 26} H${partition.x + 138}`}
                className="ds-memory-scene__line ds-memory-scene__line--muted"
              />
              {row.map((value, columnIndex) => (
                <Label
                  key={`${row[0]}-${columnIndex}`}
                  x={partition.x + 24 + columnIndex * 48}
                  y={81 + rowIndex * 26}
                  accent={Number(row[2]) <= 3}
                  small
                >
                  {value}
                </Label>
              ))}
            </g>
          ))}
          <Label x={partition.x + 118} y={184} accent small>
            RANK ≤ 3
          </Label>
        </g>
      ))}
    </g>
  );
}
