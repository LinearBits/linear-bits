import type { DataStructureMemorySceneModel } from './dataStructureMemoryVisualRegistry';
import { Arrow, BoxNode, Label } from './dataStructureSceneMarks';
import { type SceneEdge, sceneToken } from './dataStructureSceneShared';

export function TreesScene({ model }: { model: DataStructureMemorySceneModel | undefined }) {
  const variant = model?.variant;
  const tokenInitials = model?.tokens.map((token) => token.slice(0, 1)) ?? ['N', 'L', 'R'];
  const values =
    variant === 'bst-orchard'
      ? ['8', '4', '12', '2', '6', '10', '14']
      : Array.from({ length: 7 }, (_, index) => `${tokenInitials[index % 3]}${index + 1}`);
  const nodes = [
    { x: 160, y: 48, value: values[0], active: true },
    { x: 91, y: 96, value: values[1] },
    { x: 229, y: 96, value: values[2] },
    { x: 54, y: 146, value: values[3] },
    { x: 125, y: 146, value: values[4] },
    { x: 195, y: 146, value: values[5] },
    { x: 266, y: 146, value: values[6] },
  ];
  const edges: readonly SceneEdge[] = [
    [160, 48, 91, 96],
    [160, 48, 229, 96],
    [91, 96, 54, 146],
    [91, 96, 125, 146],
    [229, 96, 195, 146],
    [229, 96, 266, 146],
  ];

  return (
    <g data-scene-structure="rooted-tree" data-scene-variant={variant}>
      {edges.map(([x1, y1, x2, y2], index) => {
        const highlighted =
          (variant === 'traversal-trails' && [0, 2].includes(index)) ||
          (variant === 'ancestry-court' && [0, 1, 3].includes(index)) ||
          (variant === 'shape-clinic' && [1, 0, 2, 5].includes(index));
        return (
          <path
            key={`${x1}-${y1}-${x2}-${y2}`}
            d={`M${x1} ${y1 + 15} L${x2} ${y2 - 15}`}
            className={
              highlighted
                ? 'ds-memory-scene__line ds-memory-scene__line--accent'
                : 'ds-memory-scene__line'
            }
          />
        );
      })}
      {nodes.map((node) => (
        <g key={node.value}>
          <circle
            cx={node.x}
            cy={node.y}
            r="17"
            className={
              node.active
                ? 'ds-memory-scene__node ds-memory-scene__node--active'
                : 'ds-memory-scene__node'
            }
          />
          <text x={node.x} y={node.y + 4.5} textAnchor="middle" className="ds-memory-scene__value">
            {node.value}
          </text>
        </g>
      ))}
      <Label x={160} y={22} accent small>
        {model?.familyLabel.toUpperCase() ?? 'ROOT'}
      </Label>
      <Label x={160} y={181} small>
        {variant === 'level-view-balcony'
          ? 'freeze level size → drain'
          : variant === 'bst-orchard'
            ? 'LOW < NODE < HIGH'
            : variant === 'ancestry-court'
              ? 'child reports → parent joins'
              : variant === 'shape-clinic'
                ? 'height + diameter + balance'
                : variant === 'conversion-workshop'
                  ? 'inorder → ordered chain'
                  : variant === 'codec-vault'
                    ? 'value · null · value · null'
                    : 'visit → mark → return'}
      </Label>
      {variant === 'level-view-balcony' ? (
        <path d="M60 96 H260" className="ds-memory-scene__line ds-memory-scene__line--accent" />
      ) : null}
      {variant === 'bst-orchard' ? (
        <>
          <Label x={124} y={51} anchor="end" accent small>
            LOW
          </Label>
          <Label x={196} y={51} anchor="start" accent small>
            HIGH
          </Label>
        </>
      ) : null}
      {variant === 'ancestry-court' ? (
        <circle
          cx="91"
          cy="96"
          r="23"
          className="ds-memory-scene__line ds-memory-scene__line--accent"
        />
      ) : null}
      {variant === 'conversion-workshop' ? (
        <path d="M180 167 H284" className="ds-memory-scene__line ds-memory-scene__line--accent" />
      ) : null}
      {variant === 'codec-vault' ? (
        <>
          <circle cx="93" cy="178" r="3" className="ds-memory-scene__node--active" />
          <circle cx="227" cy="178" r="3" className="ds-memory-scene__node--active" />
        </>
      ) : null}
    </g>
  );
}

export function TriesScene({ model }: { model: DataStructureMemorySceneModel | undefined }) {
  const variant = model?.variant;
  const firstToken = sceneToken(model, 0, 'CART').toLowerCase().padEnd(4, 'x');
  const secondToken = sceneToken(model, 1, 'DOG').toLowerCase().padEnd(3, 'y');
  const nodes = [
    { x: 160, y: 41, label: '•', active: true },
    { x: 105, y: 83, label: firstToken[0] },
    { x: 215, y: 83, label: secondToken[0] },
    { x: 78, y: 127, label: firstToken[1] },
    { x: 132, y: 127, label: firstToken[1] },
    { x: 215, y: 127, label: secondToken[1] },
    { x: 55, y: 166, label: firstToken[2], terminal: true },
    { x: 101, y: 166, label: firstToken[3], terminal: true },
    { x: 132, y: 166, label: secondToken[2], terminal: true },
    { x: 215, y: 166, label: secondToken[2], terminal: true },
  ];
  const edges: readonly SceneEdge[] = [
    [160, 41, 105, 83],
    [160, 41, 215, 83],
    [105, 83, 78, 127],
    [105, 83, 132, 127],
    [78, 127, 55, 166],
    [78, 127, 101, 166],
    [132, 127, 132, 166],
    [215, 83, 215, 127],
    [215, 127, 215, 166],
  ];

  return (
    <g data-scene-structure="prefix-tree" data-scene-variant={variant}>
      {edges.map(([x1, y1, x2, y2]) => (
        <path
          key={`${x1}-${y1}-${x2}-${y2}`}
          d={`M${x1} ${y1 + 13} L${x2} ${y2 - 13}`}
          className="ds-memory-scene__line"
        />
      ))}
      {nodes.map((node) => (
        <g key={`${node.x}-${node.label}`}>
          <circle
            cx={node.x}
            cy={node.y}
            r={node.terminal ? 14 : 15}
            className={
              node.active || node.terminal
                ? 'ds-memory-scene__node ds-memory-scene__node--active'
                : 'ds-memory-scene__node'
            }
          />
          {node.terminal ? (
            <circle cx={node.x} cy={node.y} r="10" className="ds-memory-scene__line" />
          ) : null}
          <text x={node.x} y={node.y + 4.5} textAnchor="middle" className="ds-memory-scene__value">
            {node.label}
          </text>
        </g>
      ))}
      <Label x={270} y={56} accent small>
        {variant === 'suffix-observatory' ? 'SHARED SUFFIX PATH' : 'SHARED PREFIX'}
      </Label>
      <path
        d="M258 61 C225 67 174 74 119 82"
        className="ds-memory-scene__line ds-memory-scene__line--accent"
      />
      {variant === 'suffix-observatory' ? (
        <>
          <Label x={29} y={87} anchor="start" accent small>
            s0
          </Label>
          <Label x={29} y={132} anchor="start" accent small>
            s1
          </Label>
          <path
            d="M43 84 H89 M43 129 H63"
            className="ds-memory-scene__line ds-memory-scene__line--accent"
          />
        </>
      ) : null}
    </g>
  );
}

export function HeapsScene({ model }: { model: DataStructureMemorySceneModel | undefined }) {
  const heapValues = [2, 5, 7, 9, 11, 10, 14] as const;
  const heap = [
    { x: 119, y: 48, value: heapValues[0], active: true },
    { x: 75, y: 92, value: heapValues[1] },
    { x: 163, y: 92, value: heapValues[2] },
    { x: 48, y: 134, value: heapValues[3] },
    { x: 98, y: 134, value: heapValues[4] },
    { x: 146, y: 134, value: heapValues[5] },
    { x: 190, y: 134, value: heapValues[6] },
  ];
  const edges: readonly SceneEdge[] = [
    [119, 48, 75, 92],
    [119, 48, 163, 92],
    [75, 92, 48, 134],
    [75, 92, 98, 134],
    [163, 92, 146, 134],
    [163, 92, 190, 134],
  ];

  return (
    <g data-scene-structure="heap-tree-and-array" data-scene-variant={model?.variant}>
      <Label x={119} y={22} accent small>
        MIN AT ROOT
      </Label>
      {edges.map(([x1, y1, x2, y2]) => (
        <path
          key={`${x1}-${y1}-${x2}-${y2}`}
          d={`M${x1} ${y1 + 12} L${x2} ${y2 - 12}`}
          className="ds-memory-scene__line"
        />
      ))}
      {heap.map((node) => (
        <g key={node.value} data-heap-tree-node={node.value}>
          <circle
            cx={node.x}
            cy={node.y}
            r="14"
            className={
              node.active
                ? 'ds-memory-scene__node ds-memory-scene__node--active'
                : 'ds-memory-scene__node'
            }
          />
          <text x={node.x} y={node.y + 4} textAnchor="middle" className="ds-memory-scene__label">
            {node.value}
          </text>
        </g>
      ))}
      <path d="M220 39 V164" className="ds-memory-scene__line ds-memory-scene__line--muted" />
      <Label x={260} y={47} accent small>
        ARRAY
      </Label>
      {heapValues.map((value, index) => (
        <g key={value} data-heap-array-cell={value}>
          <BoxNode
            x={238 + (index % 2) * 34}
            y={56 + Math.floor(index / 2) * 27}
            width={29}
            height={22}
            label={value}
            active={index === 0}
          />
        </g>
      ))}
      <Label x={260} y={174} small>
        i → 2i+1 · 2i+2
      </Label>
    </g>
  );
}

export function MatricesScene({
  markerId,
  model,
}: {
  markerId: string;
  model: DataStructureMemorySceneModel | undefined;
}) {
  const cells = Array.from({ length: 24 }, (_, index) => index);
  const variant = model?.variant;
  let activeCells = [0, 1, 7, 13, 14, 20, 21, 22, 23];
  let routePath = 'M69 62 H105 V91 V120 H141 V149 H177 H213 H249';
  let arrowPath = 'M249 149 H267';
  if (variant === 'search-staircase') {
    activeCells = [5, 11, 10, 16, 15, 14];
    routePath = 'M249 62 V91 H213 V120 H177 H141';
    arrowPath = 'M141 120 H126';
  } else if (variant === 'boundary-walk') {
    activeCells = [0, 1, 2, 3, 4, 5, 11, 17, 23, 22, 21, 20, 18, 12, 6, 7, 8];
    routePath = 'M69 62 H249 V149 H69 V91 H177';
    arrowPath = 'M177 91 H195';
  } else if (variant === 'matrix-transform') {
    activeCells = [2, 17];
    routePath = 'M141 62 C205 56 238 84 249 120';
    arrowPath = 'M249 120 V137';
  } else if (variant === 'flood-field') {
    activeCells = [7, 8, 12, 13, 14, 19, 20];
    routePath = 'M105 91 H141 M69 120 H141 M105 149 H141';
    arrowPath = 'M141 120 H159';
  }
  const route = new Set(activeCells);

  return (
    <g data-scene-structure="matrix-grid" data-scene-variant={variant}>
      <Label x={160} y={31} accent>
        {model?.familyLabel.toUpperCase() ?? 'ROW × COLUMN'}
      </Label>
      {cells.map((cell) => {
        const row = Math.floor(cell / 6);
        const column = cell % 6;
        const active = route.has(cell);
        return (
          <rect
            key={cell}
            x={55 + column * 36}
            y={51 + row * 29}
            width="29"
            height="22"
            rx="5"
            className={
              active
                ? 'ds-memory-scene__node ds-memory-scene__node--active'
                : 'ds-memory-scene__node'
            }
          />
        );
      })}
      <path d={routePath} className="ds-memory-scene__line ds-memory-scene__line--accent" />
      <Arrow d={arrowPath} markerId={markerId} accent />
      <Label x={43} y={66} anchor="end" small>
        r0
      </Label>
      <Label x={43} y={153} anchor="end" small>
        r3
      </Label>
      <Label x={70} y={181} small>
        c0
      </Label>
      <Label x={250} y={181} small>
        c5
      </Label>
      {model ? (
        <Label x={160} y={181} accent small>
          {variant === 'search-staircase'
            ? 'ELIMINATE'
            : variant === 'boundary-walk'
              ? 'SHRINK'
              : variant === 'matrix-transform'
                ? 'MAP'
                : variant === 'flood-field'
                  ? 'MARK'
                  : 'CACHE'}
        </Label>
      ) : null}
    </g>
  );
}
