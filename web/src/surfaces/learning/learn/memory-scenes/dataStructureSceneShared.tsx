import type { CSSProperties } from 'react';
import type {
  DataStructureMemorySceneFocus,
  DataStructureMemorySceneModel,
} from './dataStructureMemoryVisualRegistry';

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

export type SceneStyle = CSSProperties & {
  '--data-structure-memory-accent': string;
};

export type SceneEdge = readonly [number, number, number, number];

export const SCENE_DESCRIPTIONS: Record<DataStructureMemorySceneKind, string> = {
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

export function sceneToken(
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

export function CardIdentityRail({ model }: { model: DataStructureMemorySceneModel }) {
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

export function GuidedFocus({ model }: { model: DataStructureMemorySceneModel }) {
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
