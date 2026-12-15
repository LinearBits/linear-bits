import { memo, useId, type CSSProperties } from 'react';
import type {
  DataStructureMemorySceneFocus,
  DataStructureMemorySceneModel,
} from './dataStructureMemoryVisualRegistry';
import { SceneArrowMarker } from './sceneSvgMarks';
import { Arrow, BoxNode, Label } from './dataStructureSceneMarks';
import './data-structure-memory-scene.css';

export type DataStructureMemorySceneKind =
  | 'strings'
  | 'hash-maps'
  | 'linked-lists'
  | 'stacks-queues'
  | 'trees'
  | 'tries'
  | 'heaps'
  | 'matrices'
  | 'database'
  | 'graphs'
  | 'design';

export type DataStructureMemorySceneProps = {
  kind: DataStructureMemorySceneKind;
  title: string;
  accent?: string;
  decorative?: boolean;
  className?: string;
  model?: DataStructureMemorySceneModel;
  guided?: boolean;
};

type SceneStyle = CSSProperties & {
  '--data-structure-memory-accent': string;
};

type SceneEdge = readonly [number, number, number, number];

const SCENE_DESCRIPTIONS: Record<DataStructureMemorySceneKind, string> = {
  strings: 'A character rail with two cursors moving inward from opposite ends.',
  'hash-maps': 'A key passes through a hash function into one highlighted bucket.',
  'linked-lists': 'A head pointer connects a chain of nodes that ends at null.',
  'stacks-queues': 'A vertical last-in-first-out stack beside a first-in-first-out queue.',
  trees: 'A root branches into children across three levels.',
  tries: 'Shared letter prefixes branch into several completed words.',
  heaps: 'A minimum heap shown as both a tree and its compact array representation.',
  matrices: 'A highlighted route moves across a rectangular grid of cells.',
  database: 'An index lookup points to one matching row in a structured table.',
  graphs: 'Vertices and edges form a network with one highlighted traversal path.',
  design:
    'A stateful interface blueprint connects public operations, persistent state, invariants, and observable results.',
};

function sceneToken(
  model: DataStructureMemorySceneModel | undefined,
  index: number,
  fallback: string,
): string {
  return model?.tokens[index] || fallback;
}

function roughRingPath(focus: DataStructureMemorySceneFocus, inset = 0): string {
  const rx = Math.max(8, focus.rx - inset);
  const ry = Math.max(8, focus.ry - inset);
  const x0 = focus.x - rx;
  const x1 = focus.x + rx;
  const y0 = focus.y - ry;
  const y1 = focus.y + ry;
  return [
    `M ${focus.x - rx * 0.82} ${y0 + 1}`,
    `C ${x0 - 3} ${y0 + ry * 0.18}, ${x0 + 1} ${y1 - ry * 0.12}, ${focus.x - rx * 0.74} ${y1 + 1}`,
    `C ${focus.x - rx * 0.12} ${y1 + 4}, ${x1 + 4} ${y1 - ry * 0.16}, ${x1 - 1} ${
      focus.y - ry * 0.52
    }`,
    `C ${x1 + 2} ${y0 + ry * 0.1}, ${focus.x + rx * 0.2} ${y0 - 3}, ${
      focus.x - rx * 0.82
    } ${y0 + 1}`,
  ].join(' ');
}

function CardIdentityRail({ model }: { model: DataStructureMemorySceneModel }) {
  return (
    <g data-scene-card-signature={model.cardSignature}>
      <rect x="12" y="198" width="296" height="34" rx="6" className="ds-memory-scene__node" />
      <circle cx="24" cy="208" r="7" className="ds-memory-scene__guide-badge" />
      <text x="24" y="211" textAnchor="middle" className="ds-memory-scene__guide-badge-text">
        1
      </text>
      <text x="37" y="211" className="ds-memory-scene__guide-copy">
        {model.guideLabel.toUpperCase()}
      </text>
      {model.tokens.map((token, index) => {
        const x = 16 + index * 68;
        return (
          <g key={`${token}-${index}`}>
            <rect
              x={x}
              y="216"
              width="62"
              height="12"
              rx="3"
              className="ds-memory-scene__token-chip"
            />
            <text x={x + 31} y="225" textAnchor="middle" className="ds-memory-scene__token-text">
              {token}
            </text>
          </g>
        );
      })}
      <text x="302" y="225" textAnchor="end" className="ds-memory-scene__signature">
        {model.cardSignature}
      </text>
    </g>
  );
}

function GuidedFocus({ model }: { model: DataStructureMemorySceneModel }) {
  const { focus } = model;
  const transform = `rotate(${focus.rotate ?? 0} ${focus.x} ${focus.y})`;
  const connectorStartY = Math.min(190, focus.y + focus.ry + 3);
  return (
    <g data-guided-memory-focus={model.familyId}>
      <path
        d={roughRingPath(focus)}
        transform={transform}
        className="ds-memory-scene__guide-ring"
      />
      <path
        d={roughRingPath({ ...focus, x: focus.x + 1.8, y: focus.y - 1.2 }, 3)}
        transform={transform}
        className="ds-memory-scene__guide-ring-shadow"
      />
      <path
        d={`M${focus.x} ${connectorStartY} C${focus.x} 188 31 188 25 198`}
        className="ds-memory-scene__guide-line"
      />
    </g>
  );
}

function StringsScene({
  markerId,
  model,
}: {
  markerId: string;
  model: DataStructureMemorySceneModel | undefined;
}) {
  const variant = model?.variant;
  const seed = sceneToken(model, 0, 'RACECAR').toLowerCase();
  const [first = 'r', second = 'a', third = 'c', center = 'e'] = Array.from(
    seed.padEnd(4, 'x').slice(0, 4),
  );
  const characters =
    variant === 'mirror-hall'
      ? [first, second, third, center, third, second, first]
      : Array.from(seed.padEnd(7, 'x').slice(0, 7));

  return (
    <g
      data-scene-structure="character-rail"
      data-scene-variant={variant}
      data-string-rail={characters.join('')}
    >
      <Label x={160} y={38} accent>
        {model?.familyLabel.toUpperCase() ?? 'TWO CURSORS, ONE SEQUENCE'}
      </Label>
      {characters.map((character, index) => (
        <BoxNode
          key={`${character}-${index}`}
          x={31 + index * 37}
          y={76}
          width={31}
          height={34}
          label={character}
          active={index === 0 || index === characters.length - 1}
        />
      ))}
      <Arrow d="M48 63 Q76 42 103 62" markerId={markerId} accent />
      <Arrow d="M272 63 Q244 42 217 62" markerId={markerId} accent />
      <Label x={48} y={126} accent small>
        LEFT
      </Label>
      <Label x={272} y={126} accent small>
        RIGHT
      </Label>
      <path d="M47 143 H273" className="ds-memory-scene__line ds-memory-scene__line--muted" />
      <Label x={160} y={161} small>
        {variant === 'counter-vault'
          ? 'count · compare · spend'
          : variant === 'window-train'
            ? 'expand · repair · record'
            : variant === 'parser-desk'
              ? 'token · state · accept'
              : variant === 'prefix-archive'
                ? 'prefix · reuse · continue'
                : variant === 'transform-workshop'
                  ? 'read · transform · seal'
                  : 'compare · move · stop'}
      </Label>
      {variant === 'counter-vault' ? (
        <>
          <Label x={67} y={139} accent small>
            ×2
          </Label>
          <Label x={104} y={139} accent small>
            ×1
          </Label>
        </>
      ) : null}
      {variant === 'window-train' ? (
        <path
          d="M103 119 V130 H216 V119"
          className="ds-memory-scene__line ds-memory-scene__line--accent"
        />
      ) : null}
      {variant === 'parser-desk' ? (
        <Arrow d="M101 133 C116 145 126 145 142 133" markerId={markerId} accent />
      ) : null}
      {variant === 'prefix-archive' ? (
        <path d="M31 118 H142" className="ds-memory-scene__line ds-memory-scene__line--accent" />
      ) : null}
      {variant === 'transform-workshop' ? (
        <Arrow d="M181 132 H239" markerId={markerId} accent />
      ) : null}
    </g>
  );
}

function HashMapsScene({
  markerId,
  model,
}: {
  markerId: string;
  model: DataStructureMemorySceneModel | undefined;
}) {
  const buckets = ['0', '1', '2', '3'];
  const variant = model?.variant;
  const keyToken = sceneToken(model, 0, 'CAT').slice(0, 6);
  const valueToken = sceneToken(model, 1, '7').slice(0, 6);

  return (
    <g data-scene-structure="key-buckets" data-scene-variant={variant}>
      {model ? (
        <Label x={160} y={25} accent>
          {model.familyLabel.toUpperCase()}
        </Label>
      ) : null}
      <BoxNode x={24} y={71} width={66} height={38} label={keyToken} active />
      <Label x={57} y={61} small>
        {variant === 'identity-lab' ? 'CANONICAL KEY' : 'KEY'}
      </Label>
      <circle
        cx="132"
        cy="90"
        r="27"
        className="ds-memory-scene__node ds-memory-scene__node--active"
      />
      <Label x={132} y={87} accent small>
        {variant === 'complement-gate' ? 'NEED' : 'HASH'}
      </Label>
      <Label x={132} y={101} accent>
        {variant === 'complement-gate' ? 'T−X' : '2'}
      </Label>
      <Arrow d="M91 90 H103" markerId={markerId} accent />
      <Arrow d="M159 90 C177 90 177 126 195 126" markerId={markerId} accent />
      <g>
        {buckets.map((bucket, index) => {
          const active = index === 2;
          const y = 46 + index * 40;
          return (
            <g key={bucket}>
              <rect
                x="198"
                y={y}
                width="92"
                height="30"
                rx="7"
                className={
                  active
                    ? 'ds-memory-scene__node ds-memory-scene__node--active'
                    : 'ds-memory-scene__node'
                }
              />
              <Label x={211} y={y + 19} anchor="start" accent={active} small>
                {bucket}
              </Label>
              <Label x={277} y={y + 19} anchor="end" accent={active} small>
                {active
                  ? variant === 'ranking-dock'
                    ? `#1 ${valueToken}`
                    : `${keyToken} → ${valueToken}`
                  : '—'}
              </Label>
            </g>
          );
        })}
      </g>
      {variant === 'frequency-ledger' ? (
        <Label x={132} y={153} accent small>
          +1
        </Label>
      ) : null}
      {variant === 'identity-lab' ? (
        <path
          d="M31 118 C46 136 68 136 84 118"
          className="ds-memory-scene__line ds-memory-scene__line--accent"
        />
      ) : null}
    </g>
  );
}

function LinkedListsScene({
  markerId,
  model,
}: {
  markerId: string;
  model: DataStructureMemorySceneModel | undefined;
}) {
  const nodes = [
    { x: 37, value: sceneToken(model, 0, '12').slice(0, 4) },
    { x: 112, value: sceneToken(model, 1, '31').slice(0, 4) },
    { x: 187, value: sceneToken(model, 2, '48').slice(0, 4) },
  ];
  const variant = model?.variant;

  return (
    <g data-scene-structure="pointer-chain" data-scene-variant={variant}>
      {model ? (
        <Label x={160} y={28} accent>
          {model.familyLabel.toUpperCase()}
        </Label>
      ) : null}
      <Label x={37} y={49} anchor="start" accent small>
        HEAD
      </Label>
      <Arrow d="M38 55 V72" markerId={markerId} accent />
      {nodes.map((node, index) => (
        <g key={`${node.value}-${index}`}>
          <BoxNode
            x={node.x}
            y={78}
            width={54}
            height={42}
            label={node.value}
            active={index === 0}
          />
          <circle cx={node.x + 43} cy="99" r="4" className="ds-memory-scene__node--active" />
          {index < nodes.length - 1 ? (
            <Arrow d={`M${node.x + 54} 99 H${node.x + 71}`} markerId={markerId} />
          ) : null}
        </g>
      ))}
      <Arrow d="M241 99 H266" markerId={markerId} />
      <rect x="273" y="82" width="16" height="34" rx="4" className="ds-memory-scene__node" />
      <path d="M276 111 L286 87" className="ds-memory-scene__line ds-memory-scene__line--accent" />
      <Label x={281} y={135} small>
        NULL
      </Label>
      <Label x={160} y={172} accent>
        {variant === 'cycle-track'
          ? 'FAST LAPS SLOW'
          : variant === 'merge-lane'
            ? 'PICK THE SMALLER HEAD'
            : variant === 'intersection-yard'
              ? 'WALK THE SHARED TAIL'
              : variant === 'copy-shape-maze'
                ? 'IDENTITY BEFORE EDGES'
                : 'SAVE · REWIRE · ADVANCE'}
      </Label>
      {variant === 'pointer-workbench' ? (
        <Arrow d="M238 66 C190 42 92 42 45 68" markerId={markerId} accent />
      ) : null}
      {variant === 'cycle-track' ? (
        <Arrow d="M240 118 C238 151 127 157 118 122" markerId={markerId} accent />
      ) : null}
      {variant === 'merge-lane' ? (
        <>
          <BoxNode x={75} y={132} width={47} height={28} label={sceneToken(model, 2, '17')} />
          <Arrow d="M123 146 C151 145 160 126 183 111" markerId={markerId} accent />
        </>
      ) : null}
      {variant === 'intersection-yard' ? (
        <Arrow d="M118 154 C151 151 158 119 185 106" markerId={markerId} accent />
      ) : null}
      {variant === 'copy-shape-maze' ? (
        <>
          <path
            d="M64 121 C85 151 174 153 211 121"
            className="ds-memory-scene__line ds-memory-scene__line--accent ds-memory-scene__line--muted"
          />
          <Label x={139} y={149} accent small>
            RANDOM / COPY
          </Label>
        </>
      ) : null}
    </g>
  );
}

function StacksQueuesScene({
  markerId,
  model,
}: {
  markerId: string;
  model: DataStructureMemorySceneModel | undefined;
}) {
  const variant = model?.variant;
  const stackValues =
    variant === 'expression-foundry'
      ? ['3', '+', '5']
      : model
        ? model.tokens.map((token) => token.slice(0, 4))
        : ['9', '5', '2'];
  const queueValues = model
    ? [model.tokens[1], model.tokens[2], model.tokens[0]].map((token) => token.slice(0, 4))
    : ['4', '7', '8'];

  return (
    <g data-scene-structure="stack-and-queue" data-scene-variant={variant}>
      <path d="M159 38 V165" className="ds-memory-scene__line ds-memory-scene__line--muted" />
      {model ? (
        <Label x={160} y={22} accent>
          {model.familyLabel.toUpperCase()}
        </Label>
      ) : null}
      <Label x={78} y={43} accent>
        {variant === 'expression-foundry'
          ? 'VALUES · OPS'
          : variant === 'augmented-toolbox'
            ? 'VALUE · MIN'
            : 'STACK · LIFO'}
      </Label>
      {stackValues.map((value, index) => (
        <BoxNode
          key={`${value}-${index}`}
          x={51}
          y={64 + index * 34}
          width={58}
          height={28}
          label={value}
          active={index === 0}
        />
      ))}
      <path d="M42 61 V165 H118 V61" className="ds-memory-scene__line" />
      <Arrow d="M123 78 H112" markerId={markerId} accent />
      <Label x={137} y={75} anchor="end" accent small>
        TOP
      </Label>

      <Label x={240} y={43} accent>
        {variant === 'monotonic-roof'
          ? 'MONOTONIC'
          : variant === 'rolling-service-line'
            ? 'ACTIVE WINDOW'
            : 'QUEUE · FIFO'}
      </Label>
      {queueValues.map((value, index) => (
        <BoxNode
          key={`${value}-${index}`}
          x={179 + index * 38}
          y={88}
          width={32}
          height={32}
          label={value}
          active={index === 0}
        />
      ))}
      <Arrow d="M173 104 H180" markerId={markerId} accent />
      <Arrow d="M288 104 H301" markerId={markerId} />
      <Label x={180} y={137} accent small>
        FRONT
      </Label>
      <Label x={287} y={137} small>
        REAR
      </Label>
      {variant === 'monotonic-roof' ? (
        <>
          <path
            d="M181 151 V132 M218 151 V119 M255 151 V106"
            className="ds-memory-scene__line ds-memory-scene__line--accent"
          />
          <Label x={220} y={169} accent small>
            DEFEATED TOPS POP
          </Label>
        </>
      ) : null}
      {variant === 'augmented-toolbox' ? (
        <>
          <Label x={36} y={82} anchor="end" accent small>
            min
          </Label>
          <Label x={36} y={116} anchor="end" accent small>
            min
          </Label>
          <Label x={36} y={150} anchor="end" accent small>
            min
          </Label>
        </>
      ) : null}
    </g>
  );
}

function TreesScene({ model }: { model: DataStructureMemorySceneModel | undefined }) {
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

function TriesScene({ model }: { model: DataStructureMemorySceneModel | undefined }) {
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

function HeapsScene({ model }: { model: DataStructureMemorySceneModel | undefined }) {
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

function MatricesScene({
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

function DatabaseScene({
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

function GraphsScene({
  markerId,
  model,
}: {
  markerId: string;
  model: DataStructureMemorySceneModel | undefined;
}) {
  const variant = model?.variant;
  const initials = model?.tokens.map((token) => token.slice(0, 1)) ?? ['A', 'B', 'C'];
  const nodes = [
    { id: 'A', label: initials[0], x: 61, y: 75, active: true },
    { id: 'B', label: initials[1], x: 134, y: 48, active: true },
    { id: 'C', label: initials[2], x: 218, y: 61, active: true },
    { id: 'D', label: `${initials[0]}2`, x: 91, y: 139, active: false },
    { id: 'E', label: `${initials[1]}2`, x: 177, y: 136, active: true },
    { id: 'F', label: `${initials[2]}2`, x: 267, y: 126, active: false },
  ];
  const edges = [
    [61, 75, 134, 48, true],
    [61, 75, 91, 139, false],
    [134, 48, 218, 61, true],
    [134, 48, 177, 136, false],
    [91, 139, 177, 136, false],
    [218, 61, 177, 136, true],
    [218, 61, 267, 126, false],
    [177, 136, 267, 126, false],
  ] as const;

  return (
    <g data-scene-structure="vertex-edge-network" data-scene-variant={variant}>
      {model ? (
        <Label x={160} y={22} accent>
          {model.familyLabel.toUpperCase()}
        </Label>
      ) : null}
      {edges.map(([x1, y1, x2, y2, defaultActive], index) => {
        const active =
          variant === 'shortest-route'
            ? [0, 2, 5].includes(index)
            : variant === 'bridge-network-foundry'
              ? index === 6
              : variant === 'dependency-yard'
                ? [0, 2, 6].includes(index)
                : defaultActive;
        return (
          <path
            key={`${x1}-${y1}-${x2}-${y2}`}
            d={`M${x1} ${y1} L${x2} ${y2}`}
            markerEnd={variant === 'dependency-yard' ? `url(#${markerId})` : undefined}
            className={
              active
                ? 'ds-memory-scene__line ds-memory-scene__line--accent'
                : 'ds-memory-scene__line'
            }
          />
        );
      })}
      {nodes.map((node) => (
        <g key={node.id}>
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
            {node.label}
          </text>
        </g>
      ))}
      {variant !== 'dependency-yard' ? (
        <Arrow d="M227 79 C233 92 220 111 195 127" markerId={markerId} accent />
      ) : null}
      <Label x={160} y={181} accent small>
        {variant === 'shortest-route'
          ? 'RELAX · SETTLE · SKIP STALE'
          : variant === 'dependency-yard'
            ? 'INDEGREE 0 → QUEUE'
            : variant === 'component-forge'
              ? 'FIND ROOT · UNION'
              : variant === 'cycle-color-lab'
                ? 'COLOR · CHECK NEIGHBOR'
                : variant === 'bridge-network-foundry'
                  ? 'DISCOVERY · LOW-LINK'
                  : variant === 'state-expedition'
                    ? 'NODE + RESOURCE = STATE'
                    : 'VISIT · MARK · EXPLORE'}
      </Label>
      {variant === 'shortest-route' ? (
        <>
          <Label x={98} y={54} accent small>
            2
          </Label>
          <Label x={177} y={49} accent small>
            4
          </Label>
          <Label x={201} y={103} accent small>
            1
          </Label>
        </>
      ) : null}
      {variant === 'component-forge' ? (
        <>
          <ellipse
            cx="98"
            cy="97"
            rx="62"
            ry="69"
            className="ds-memory-scene__line ds-memory-scene__line--accent"
          />
          <ellipse
            cx="226"
            cy="99"
            rx="67"
            ry="66"
            className="ds-memory-scene__line ds-memory-scene__line--muted"
          />
        </>
      ) : null}
      {variant === 'cycle-color-lab' ? (
        <path
          d="M61 75 L134 48 L218 61 L177 136 L91 139 Z"
          className="ds-memory-scene__line ds-memory-scene__line--accent"
        />
      ) : null}
      {variant === 'bridge-network-foundry' ? (
        <Label x={244} y={88} accent small>
          LOW &gt; DISC
        </Label>
      ) : null}
      {variant === 'state-expedition' ? (
        <Label x={267} y={158} accent small>
          r,c,k
        </Label>
      ) : null}
    </g>
  );
}

function DesignScene({
  markerId,
  model,
}: {
  markerId: string;
  model: DataStructureMemorySceneModel | undefined;
}) {
  const variant = model?.variant;
  const first = sceneToken(model, 0, 'API');
  const second = sceneToken(model, 1, 'STATE');
  const third = sceneToken(model, 2, 'RULE');

  return (
    <g data-scene-structure="stateful-interface-blueprint" data-scene-variant={variant}>
      {model ? (
        <Label x={160} y={22} accent>
          {model.familyLabel.toUpperCase()}
        </Label>
      ) : null}

      {variant === 'hierarchy-version' ? (
        <>
          <BoxNode x={119} y={39} width={82} height={30} label={first} active />
          <Arrow d="M141 69 L86 103" markerId={markerId} accent />
          <Arrow d="M179 69 L234 103" markerId={markerId} accent />
          <BoxNode x={42} y={105} width={88} height={31} label={second} />
          <BoxNode x={190} y={105} width={88} height={31} label={third} />
          <path
            d="M66 143 H254 M78 151 H266 M90 159 H278"
            className="ds-memory-scene__line ds-memory-scene__line--muted"
          />
          <Label x={160} y={180} accent small>
            IDENTITY · VERSION · LOOKUP
          </Label>
        </>
      ) : variant === 'composite-index' ? (
        <>
          <rect x="26" y="43" width="86" height="112" rx="12" className="ds-memory-scene__node" />
          {[0, 1, 2].map((index) => (
            <g key={index}>
              <path
                d={`M34 ${72 + index * 28} H104`}
                className="ds-memory-scene__line ds-memory-scene__line--muted"
              />
              <Label x={69} y={64 + index * 28} small>
                {[first, second, third][index] ?? third}
              </Label>
            </g>
          ))}
          <BoxNode x={132} y={78} width={74} height={48} label="INDEX" active />
          <BoxNode x={236} y={78} width={58} height={48} label="O(1)" />
          <Arrow d="M112 101 H130" markerId={markerId} accent />
          <Arrow d="M206 101 H234" markerId={markerId} accent />
          <path
            d="M168 128 C168 157 68 161 68 156"
            className="ds-memory-scene__line ds-memory-scene__line--accent"
          />
          <Label x={160} y={180} accent small>
            PRIMARY STORE ↔ SECONDARY INDEX
          </Label>
        </>
      ) : variant === 'temporal-scheduler' ? (
        <>
          <path d="M35 118 H288" className="ds-memory-scene__line" />
          {[47, 91, 135, 179, 223, 267].map((x, index) => (
            <g key={x}>
              <path d={`M${x} 109 V127`} className="ds-memory-scene__line" />
              <Label x={x} y={143} small>
                {index}
              </Label>
            </g>
          ))}
          <rect x="46" y="61" width="104" height="25" rx="9" className="ds-memory-scene__node" />
          <rect
            x="112"
            y="87"
            width="112"
            height="25"
            rx="9"
            className="ds-memory-scene__node ds-memory-scene__node--active"
          />
          <rect x="202" y="43" width="66" height="25" rx="9" className="ds-memory-scene__node" />
          <Label x={98} y={78} small>
            {first}
          </Label>
          <Label x={168} y={104} accent small>
            {second}
          </Label>
          <Label x={235} y={60} small>
            {third}
          </Label>
          <Arrow d="M61 153 H253" markerId={markerId} accent />
          <Label x={160} y={180} accent small>
            RELEASE · ASSIGN · ADVANCE CLOCK
          </Label>
        </>
      ) : variant === 'stream-buffer' ? (
        <>
          {[46, 78, 110].map((x, index) => (
            <g key={x}>
              <circle cx={x} cy="96" r="15" className="ds-memory-scene__node" />
              <Label x={x} y={100} small>
                {[first, second, third][index] ?? third}
              </Label>
            </g>
          ))}
          <Arrow d="M126 96 H146" markerId={markerId} accent />
          <rect
            x="150"
            y="61"
            width="84"
            height="70"
            rx="13"
            className="ds-memory-scene__node ds-memory-scene__node--active"
          />
          <Label x={192} y={83} accent small>
            BUFFER
          </Label>
          <path d="M164 96 H220 M164 111 H204" className="ds-memory-scene__line" />
          <Arrow d="M234 96 H270" markerId={markerId} accent />
          <path d="M279 70 V123" className="ds-memory-scene__line ds-memory-scene__line--muted" />
          <Label x={160} y={180} accent small>
            CONSUME · CARRY · RESUME
          </Label>
        </>
      ) : variant === 'randomized-selector' ? (
        <>
          <path d="M42 116 H280" className="ds-memory-scene__line" />
          {[
            [42, 88, first],
            [88, 174, second],
            [174, 280, third],
          ].map(([x1, x2, label], index) => (
            <g key={String(label)}>
              <rect
                x={Number(x1)}
                y="83"
                width={Number(x2) - Number(x1)}
                height="42"
                className={
                  index === 1
                    ? 'ds-memory-scene__node ds-memory-scene__node--active'
                    : 'ds-memory-scene__node'
                }
              />
              <Label x={(Number(x1) + Number(x2)) / 2} y={108} accent={index === 1} small>
                {String(label)}
              </Label>
            </g>
          ))}
          <path
            d="M160 42 L174 73 L146 73 Z"
            className="ds-memory-scene__node ds-memory-scene__node--active"
          />
          <Arrow d="M160 70 V81" markerId={markerId} accent />
          <Label x={160} y={180} accent small>
            DRAW · MAP · RETURN ONE
          </Label>
        </>
      ) : variant === 'service-router' ? (
        <>
          {[47, 47, 47].map((x, index) => (
            <circle
              key={index}
              cx={x}
              cy={62 + index * 43}
              r="12"
              className="ds-memory-scene__node"
            />
          ))}
          <Arrow d="M62 105 H124" markerId={markerId} accent />
          <BoxNode x={125} y={72} width={76} height={66} label="ROUTE" active />
          <Arrow d="M201 91 H254" markerId={markerId} accent />
          <Arrow d="M201 119 H254" markerId={markerId} accent />
          <BoxNode x={255} y={70} width={42} height={34} label={first} />
          <BoxNode x={255} y={116} width={42} height={34} label={second} />
          <Label x={163} y={64} accent small>
            {third}
          </Label>
          <Label x={160} y={180} accent small>
            IDENTITY · POLICY · HEALTH
          </Label>
        </>
      ) : (
        <>
          <BoxNode x={28} y={82} width={76} height={42} label={first} />
          <BoxNode x={123} y={65} width={76} height={76} label={second} active />
          <BoxNode x={218} y={82} width={76} height={42} label={third} />
          <Arrow d="M104 103 H121" markerId={markerId} accent />
          <Arrow d="M199 103 H216" markerId={markerId} accent />
          <path
            d="M160 145 C160 169 65 168 65 126"
            className="ds-memory-scene__line ds-memory-scene__line--accent"
          />
          <Label x={160} y={180} accent small>
            OPERATION · MUTATION · INVARIANT
          </Label>
        </>
      )}
    </g>
  );
}

function Visual({
  kind,
  markerId,
  model,
}: {
  kind: DataStructureMemorySceneKind;
  markerId: string;
  model: DataStructureMemorySceneModel | undefined;
}) {
  switch (kind) {
    case 'strings':
      return <StringsScene markerId={markerId} model={model} />;
    case 'hash-maps':
      return <HashMapsScene markerId={markerId} model={model} />;
    case 'linked-lists':
      return <LinkedListsScene markerId={markerId} model={model} />;
    case 'stacks-queues':
      return <StacksQueuesScene markerId={markerId} model={model} />;
    case 'trees':
      return <TreesScene model={model} />;
    case 'tries':
      return <TriesScene model={model} />;
    case 'heaps':
      return <HeapsScene model={model} />;
    case 'matrices':
      return <MatricesScene markerId={markerId} model={model} />;
    case 'database':
      return <DatabaseScene markerId={markerId} model={model} />;
    case 'graphs':
      return <GraphsScene markerId={markerId} model={model} />;
    case 'design':
      return <DesignScene markerId={markerId} model={model} />;
  }
}

function DataStructureMemorySceneBody({
  kind,
  title,
  accent = 'var(--accent, #62dfad)',
  decorative = false,
  className,
  model,
  guided = false,
}: DataStructureMemorySceneProps) {
  if (model && model.kind !== kind) {
    throw new Error(`Memory scene model ${model.cardId} belongs to ${model.kind}, not ${kind}.`);
  }
  const instanceId = useId().replaceAll(':', '');
  const titleId = `data-structure-memory-scene-title-${instanceId}`;
  const descriptionId = `data-structure-memory-scene-description-${instanceId}`;
  const markerId = `data-structure-memory-scene-arrow-${instanceId}`;
  const gridId = `data-structure-memory-scene-grid-${instanceId}`;
  const style: SceneStyle = {
    '--data-structure-memory-accent': accent,
  };

  return (
    <svg
      aria-hidden={decorative || undefined}
      aria-labelledby={decorative ? undefined : `${titleId} ${descriptionId}`}
      className={['data-structure-memory-scene', className].filter(Boolean).join(' ')}
      data-data-structure-memory-card={model?.cardId}
      data-data-structure-memory-family={model?.familyId}
      data-data-structure-memory-scene={kind}
      data-data-structure-memory-variant={model?.variant}
      data-visual-language="dp-technical"
      focusable="false"
      preserveAspectRatio="xMidYMid meet"
      role={decorative ? undefined : 'img'}
      style={style}
      viewBox={model ? '0 0 320 242' : '0 0 320 200'}
      xmlns="http://www.w3.org/2000/svg"
    >
      {decorative ? null : (
        <>
          <title id={titleId}>{title}</title>
          <desc id={descriptionId}>{model?.description ?? SCENE_DESCRIPTIONS[kind]}</desc>
        </>
      )}
      <defs>
        <pattern id={gridId} width="16" height="16" patternUnits="userSpaceOnUse">
          <path d="M16 0 H0 V16" className="ds-memory-scene__grid" />
        </pattern>
        <SceneArrowMarker id={markerId} fill="var(--data-structure-memory-accent)" />
      </defs>
      <rect
        x="2"
        y="2"
        width="316"
        height={model ? 238 : 196}
        rx="20"
        className="ds-memory-scene__backdrop"
      />
      <rect x="10" y="10" width="300" height={model ? 222 : 180} rx="13" fill={`url(#${gridId})`} />
      <path
        d={
          model
            ? 'M18 34 V18 H34 M286 18 H302 V34 M18 208 V224 H34 M286 224 H302 V208'
            : 'M18 34 V18 H34 M286 18 H302 V34 M18 166 V182 H34 M286 182 H302 V166'
        }
        className="ds-memory-scene__frame-tick"
      />
      <path
        d="M18 169 C80 145 116 179 171 160 C224 142 268 159 303 135 V185 H18 Z"
        className="ds-memory-scene__wash"
      />
      <Visual kind={kind} markerId={markerId} model={model} />
      {model && guided ? <GuidedFocus model={model} /> : null}
      {model ? <CardIdentityRail model={model} /> : null}
    </svg>
  );
}

/** Memoized: the hub's note composer re-renders its page on every keystroke. */
export const DataStructureMemoryScene = memo(DataStructureMemorySceneBody);
