import { useMemo, useState, type KeyboardEvent } from 'react';
import { PlusIcon, RotateCcwIcon, StepForwardIcon, Trash2Icon } from 'lucide-react';
import { AlgoButton, AlgoEmpty, AlgoInput, commitJsonMeta } from './ideaAlgorithmKit';
import type { IdeaNote } from './ideaBoardDocument';
import { isNumberList, readJsonListSafe } from './ideaAlgorithmKit';
import { focusCard, useSharedNoteMeta } from './ideaCardBodyKit';
import type { IdeaNodeBodyProps } from './ideaNodeTypes';

export const DEFAULT_ARRAY = [-4, -1, -1, 0, 1, 2];
export const DEFAULT_BST = [15, 10, 20, 8, 12, 17, 25];
export const DEFAULT_LABELS = ['A', 'B', 'C', 'D', 'E'];
export const DEFAULT_GRAPH_EDGES: [number, number][] = [
  [0, 1],
  [0, 2],
  [1, 3],
  [2, 3],
  [3, 4],
];
export const MAX_BST = 15;
export const MAX_ARRAY = 12;
export const MAX_NODES = 8;

const isText = (value: unknown): value is string => typeof value === 'string';

export const sameDsEdge = (a: [number, number], i: number, j: number) =>
  (a[0] === i && a[1] === j) || (a[0] === j && a[1] === i);

export function parseDsLabels(text: string): string[] | null {
  const labels = text
    .split(',')
    .map((label) => label.trim().slice(0, 6))
    .filter(Boolean);
  if (labels.length < 2 || labels.length > MAX_NODES) return null;
  return new Set(labels).size === labels.length ? labels : null;
}

function readLabels(raw: unknown): string[] {
  if (typeof raw !== 'string') return DEFAULT_LABELS;
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const items = parsed
        .map((item) => (typeof item === 'string' ? item.trim().slice(0, 6) : ''))
        .filter(Boolean);
      if (items.length >= 2 && items.length <= MAX_NODES && new Set(items).size === items.length) {
        return items;
      }
    }
  } catch {
    // Malformed stored labels fall back to the parsed or default list.
  }
  return parseDsLabels(raw) ?? DEFAULT_LABELS;
}

function cleanEdges(edges: readonly [number, number][], nodes: number): [number, number][] {
  const isNode = (index: number) => Number.isInteger(index) && index >= 0 && index < nodes;
  return edges.filter(
    ([u, v], index) =>
      u !== v &&
      isNode(u) &&
      isNode(v) &&
      edges.findIndex((edge) => sameDsEdge(edge, u, v)) === index,
  );
}

export function readDs(note: {
  meta: Readonly<Record<string, IdeaNote['meta'][string] | undefined>>;
}) {
  const bst = readJsonListSafe<number>(note.meta.bstValues, DEFAULT_BST, (item) =>
    typeof item === 'number' && Number.isFinite(item) ? Math.round(item) : null,
  ).slice(0, MAX_BST);

  const array = readJsonListSafe<number>(note.meta.twoPointerArray, DEFAULT_ARRAY, (item) =>
    typeof item === 'number' && Number.isFinite(item) ? Math.round(item) : null,
  ).slice(0, MAX_ARRAY);

  const target = typeof note.meta.targetSum === 'number' ? note.meta.targetSum : 0;
  const labels = readLabels(note.meta.graphLabels);

  const rawEdges = readJsonListSafe<[number, number]>(
    note.meta.graphEdges,
    DEFAULT_GRAPH_EDGES,
    (edge) => {
      if (Array.isArray(edge) && edge.length === 2 && isNumberList(edge)) {
        return [edge[0], edge[1]] as [number, number];
      }
      return null;
    },
  );
  const edges = cleanEdges(rawEdges, labels.length);
  return { bst: [...new Set(bst)], array, target, labels, edges };
}

interface Laid {
  val: number;
  x: number;
  y: number;
}

function layoutBst(values: readonly number[]) {
  type Node = { val: number; depth: number; left?: Node; right?: Node };
  let root: Node | undefined;
  for (const val of values) {
    if (!root) {
      root = { val, depth: 0 };
      continue;
    }
    let at = root;
    for (;;) {
      const side = val < at.val ? 'left' : 'right';
      const next = at[side];
      if (!next) {
        at[side] = { val, depth: at.depth + 1 };
        break;
      }
      at = next;
    }
  }
  const sorted = [...values].sort((a, b) => a - b);
  const nodes: Laid[] = [];
  const edges: { from: Laid; to: Laid }[] = [];
  let depth = 0;
  const visit = (node: Node | undefined, parent: Laid | null) => {
    if (!node) return;
    const laid = { val: node.val, x: 22 + sorted.indexOf(node.val) * 34, y: 20 + node.depth * 40 };
    depth = Math.max(depth, node.depth);
    nodes.push(laid);
    if (parent) edges.push({ from: parent, to: laid });
    visit(node.left, laid);
    visit(node.right, laid);
  };
  visit(root, null);
  return {
    nodes,
    edges,
    width: Math.max(160, 44 + (sorted.length - 1) * 34),
    height: 40 + depth * 40,
    sorted,
  };
}

function pressKey(event: KeyboardEvent, run: () => void) {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  run();
}

export function BstView(props: IdeaNodeBodyProps & { values: number[] }) {
  const { note, board, values } = props;
  const [draft, setDraft] = useState('');
  const [active, setActive] = useSharedNoteMeta(note, board, 'activeBstVal', '', isText);
  const tree = useMemo(() => layoutBst(values), [values]);
  const activeVal = active !== '' && values.includes(Number(active)) ? Number(active) : null;
  const canEdit = board.canEdit;

  const insert = () => {
    const n = Number.parseInt(draft, 10);
    if (!Number.isFinite(n)) return;
    if (values.includes(n)) return props.env.notify(`${n} is already in the tree`);
    if (values.length >= MAX_BST) return props.env.notify(`The tree holds up to ${MAX_BST} values`);
    if (commitJsonMeta(props, 'bstValues', [...values, n])) setDraft('');
  };
  const remove = () => {
    if (activeVal === null) return;
    commitJsonMeta(
      props,
      'bstValues',
      values.filter((value) => value !== activeVal),
    );
    setActive('');
  };
  const stepInorder = () => {
    const index = activeVal === null ? -1 : tree.sorted.indexOf(activeVal);
    const next = tree.sorted[(index + 1) % tree.sorted.length];
    if (next !== undefined) setActive(String(next));
  };

  return (
    <>
      <div className="idea-algo__bar">
        {canEdit ? (
          <form
            className="idea-algo__row"
            onSubmit={(event) => {
              event.preventDefault();
              insert();
            }}
          >
            <input
              type="number"
              className="idea-algo__input idea-ds__insert"
              aria-label="Value to insert"
              placeholder="Insert…"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Escape' || event.nativeEvent.isComposing) return;
                event.preventDefault();
                focusCard(event.currentTarget);
              }}
            />
            <AlgoButton icon={PlusIcon} label="Insert value" tone="accent" onClick={insert} />
          </form>
        ) : null}
        <AlgoButton icon={StepForwardIcon} disabled={!values.length} onClick={stepInorder}>
          Inorder
        </AlgoButton>
        {canEdit ? (
          <>
            <AlgoButton
              icon={Trash2Icon}
              label="Remove highlighted value"
              tone="bad"
              disabled={activeVal === null}
              onClick={remove}
            />
            <AlgoButton
              icon={RotateCcwIcon}
              label="Reset tree"
              onClick={() => {
                commitJsonMeta(props, 'bstValues', DEFAULT_BST);
                setActive('');
              }}
            />
          </>
        ) : null}
      </div>
      {values.length === 0 ? (
        <AlgoEmpty>
          {canEdit ? 'Insert a value above to grow the tree.' : 'No values yet.'}
        </AlgoEmpty>
      ) : (
        <div className="idea-algo__stage">
          <svg
            className="idea-algo__svg"
            viewBox={`0 0 ${tree.width} ${tree.height}`}
            role="group"
            aria-label="Binary search tree"
          >
            {tree.edges.map(({ from, to }) => (
              <line
                key={`${from.val}-${to.val}`}
                className="idea-algo__vedge"
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
              />
            ))}
            {tree.nodes.map((node) => {
              const isActive = activeVal === node.val;
              const pick = () => setActive(isActive ? '' : String(node.val));
              return (
                <g
                  key={node.val}
                  role="button"
                  tabIndex={0}
                  aria-label={`Node ${node.val}`}
                  aria-pressed={isActive}
                  className="idea-algo__vnode"
                  data-state={isActive ? 'active' : undefined}
                  transform={`translate(${node.x} ${node.y})`}
                  onClick={pick}
                  onKeyDown={(event) => pressKey(event, pick)}
                >
                  <circle r={13} />
                  <text dy="3.5">{node.val}</text>
                </g>
              );
            })}
          </svg>
        </div>
      )}
      <p className="idea-algo__foot idea-algo__mono">Inorder: {tree.sorted.join(' → ') || '—'}</p>
    </>
  );
}

export function GraphView(
  props: IdeaNodeBodyProps & { labels: string[]; edges: [number, number][] },
) {
  const { note, board, labels, edges } = props;
  const isNodeIndex = (value: unknown): value is number =>
    typeof value === 'number' && Number.isInteger(value) && value >= -1;
  const [active, setActive] = useSharedNoteMeta(note, board, 'activeGraphNode', -1, isNodeIndex);
  const activeNode = active < labels.length ? active : -1;
  const canEdit = board.canEdit;
  const neighbours = new Set(
    edges.flatMap(([u, v]) => (u === activeNode ? [v] : v === activeNode ? [u] : [])),
  );

  const toggle = (i: number, j: number) => {
    const next = edges.some((edge) => sameDsEdge(edge, i, j))
      ? edges.filter((edge) => !sameDsEdge(edge, i, j))
      : [...edges, [Math.min(i, j), Math.max(i, j)] as [number, number]];
    commitJsonMeta(props, 'graphEdges', next);
  };

  return (
    <>
      {canEdit ? (
        <div className="idea-algo__bar">
          <span className="idea-algo__label">Nodes</span>
          <AlgoInput
            label="Node labels"
            value={labels.join(', ')}
            mono
            placeholder="A, B, C"
            className="idea-ds__array"
            onCommit={(next) => {
              const parsed = parseDsLabels(next);
              if (!parsed) {
                props.env.notify(`Enter 2–${MAX_NODES} distinct labels, comma separated`);
                return false;
              }
              commitJsonMeta(
                props,
                'graphEdges',
                edges.filter(([u, v]) => u < parsed.length && v < parsed.length),
                { graphLabels: parsed.join(',') },
              );
              return true;
            }}
          />
        </div>
      ) : null}
      <div className="idea-ds__graph">
        <div className="idea-ds__nodes" role="group" aria-label="Nodes">
          {labels.map((label, index) => (
            <button
              tabIndex={0}
              key={label}
              type="button"
              className="idea-ds__node"
              aria-pressed={activeNode === index}
              data-state={neighbours.has(index) ? 'near' : undefined}
              onClick={() => setActive(activeNode === index ? -1 : index)}
            >
              {label}
            </button>
          ))}
          <p className="idea-algo__foot idea-algo__mono">
            {edges.length
              ? edges.map(([u, v]) => `${labels[u]}–${labels[v]}`).join(', ')
              : 'No edges'}
          </p>
        </div>
        <table className="idea-algo__table idea-ds__matrix" aria-label="Adjacency matrix">
          <thead>
            <tr>
              <td />
              {labels.map((label) => (
                <th key={label} scope="col">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {labels.map((rowLabel, r) => (
              <tr key={rowLabel} data-current={activeNode === r || undefined}>
                <th scope="row">{rowLabel}</th>
                {labels.map((colLabel, c) => {
                  const on = edges.some((edge) => sameDsEdge(edge, r, c));
                  return (
                    <td key={colLabel}>
                      <button
                        tabIndex={!canEdit || r === c ? -1 : 0}
                        type="button"
                        className="idea-ds__bit"
                        aria-label={`Edge ${rowLabel}–${colLabel}`}
                        aria-pressed={on}
                        disabled={!canEdit || r === c}
                        onClick={() => toggle(r, c)}
                      >
                        {on ? 1 : 0}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
