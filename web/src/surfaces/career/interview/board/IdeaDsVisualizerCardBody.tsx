/**
 * Data structure card — a binary search tree, an array with two pointers and
 * a graph's adjacency matrix for algorithm interviews and design sessions.
 *
 * The structures (tree values, array, target, node labels, edges) are content:
 * one undo step per edit. The open mode, the highlighted node and the pointers
 * are walkthrough state the room shares outside undo.
 */
import { memo, useMemo, useState, type KeyboardEvent } from 'react';
import { countLabel } from '@/lib/utils/plural';
import {
  BinaryIcon,
  BoxesIcon,
  GitBranchIcon,
  NetworkIcon,
  PlusIcon,
  RotateCcwIcon,
  StepForwardIcon,
  Trash2Icon,
} from 'lucide-react';
import {
  AlgoButton,
  AlgoEmpty,
  AlgoFar,
  AlgoInput,
  AlgoTabs,
  commitJsonMeta,
  commitMeta,
  isNumberList,
  parseNumberList,
  readJsonListSafe,
  setRoomMeta,
} from './ideaAlgorithmKit';
import type { IdeaNote } from './ideaBoardDocument';
import { focusCard, useSharedNoteMeta } from './ideaCardBodyKit';
import type { IdeaNodeAction, IdeaNodeBodyProps, IdeaNodeKindModule } from './ideaNodeTypes';
import {
  SettingsNumber,
  SettingsRow,
  SettingsSegmented,
  SettingsText,
} from './IdeaSettingsControls';

type DsMode = 'bst' | 'two-pointers' | 'graph';

const MODES: readonly { value: DsMode; label: string; icon: typeof GitBranchIcon }[] = [
  { value: 'bst', label: 'BST', icon: GitBranchIcon },
  { value: 'two-pointers', label: '2-Ptr', icon: BinaryIcon },
  { value: 'graph', label: 'Graph', icon: NetworkIcon },
];

const DEFAULT_ARRAY = [-4, -1, -1, 0, 1, 2];
const DEFAULT_BST = [15, 10, 20, 8, 12, 17, 25];
const DEFAULT_LABELS = ['A', 'B', 'C', 'D', 'E'];
const DEFAULT_GRAPH_EDGES: [number, number][] = [
  [0, 1],
  [0, 2],
  [1, 3],
  [2, 3],
  [3, 4],
];
const MAX_BST = 15;
const MAX_ARRAY = 12;
const MAX_NODES = 8;

const isMode = (value: unknown): value is DsMode =>
  value === 'bst' || value === 'two-pointers' || value === 'graph';
const isPointer = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= -1;
const isNodeIndex = isPointer;
const isText = (value: unknown): value is string => typeof value === 'string';

function readDs(note: { meta: Readonly<Record<string, IdeaNote['meta'][string] | undefined>> }) {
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

/**
 * Edges between two real nodes, each once. A peer's fractional index would
 * print as "undefined–B" and no matrix button could remove it; a duplicate
 * would need two clicks.
 */
function cleanEdges(edges: readonly [number, number][], nodes: number): [number, number][] {
  const isNode = (index: number) => Number.isInteger(index) && index >= 0 && index < nodes;
  return edges.filter(
    ([u, v], index) =>
      u !== v &&
      isNode(u) &&
      isNode(v) &&
      edges.findIndex((edge) => sameEdge(edge, u, v)) === index,
  );
}

/**
 * The card's structures, parsed once per change of their own meta values (not
 * on every render), so the tree layout below memoises on stable arrays.
 */
function useDs(note: IdeaNote) {
  const { bstValues, twoPointerArray, targetSum, graphLabels, graphEdges } = note.meta;
  return useMemo(
    () => readDs({ meta: { bstValues, twoPointerArray, targetSum, graphLabels, graphEdges } }),
    [bstValues, twoPointerArray, targetSum, graphLabels, graphEdges],
  );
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
  const labels = parseLabels(raw);
  return labels ?? DEFAULT_LABELS;
}

/** "A, B, C" → labels; null unless 2–8 distinct, non-empty labels. */
function parseLabels(text: string): string[] | null {
  const labels = text
    .split(',')
    .map((label) => label.trim().slice(0, 6))
    .filter(Boolean);
  if (labels.length < 2 || labels.length > MAX_NODES) return null;
  return new Set(labels).size === labels.length ? labels : null;
}

const sameEdge = (a: [number, number], i: number, j: number) =>
  (a[0] === i && a[1] === j) || (a[0] === j && a[1] === i);

interface Laid {
  val: number;
  x: number;
  y: number;
}

/** Each value in its in-order column, one row per depth: never overlaps. */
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

/** Enter / Space on an SVG `role=button`. */
function pressKey(event: KeyboardEvent, run: () => void) {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  run();
}

function BstView(props: IdeaNodeBodyProps & { values: number[] }) {
  const { note, board, values } = props;
  const [draft, setDraft] = useState('');
  const [active, setActive] = useSharedNoteMeta(note, board, 'activeBstVal', '', isText);
  const tree = useMemo(() => layoutBst(values), [values]);
  // A value a peer removed (or a stale pick) highlights nothing and removes nothing.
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
                // Nothing to save: Escape just hands the keyboard back to the card.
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

function PointerView(props: IdeaNodeBodyProps & { array: number[]; target: number }) {
  const { note, board, array, target } = props;
  const [storedLeft, setLeft] = useSharedNoteMeta(note, board, 'leftPtr', 0, isPointer);
  const [storedRight, setRight] = useSharedNoteMeta(note, board, 'rightPtr', -1, isPointer);
  const last = Math.max(0, array.length - 1);
  const right = array.length ? (storedRight < 0 || storedRight > last ? last : storedRight) : 0;
  const left = array.length ? Math.min(Math.max(0, storedLeft), right) : 0;
  const sum = (array[left] ?? 0) + (array[right] ?? 0);
  const tone = sum === target ? 'good' : 'warn';
  const sorted = array.every((value, index) => index === 0 || array[index - 1]! <= value);

  const reset = () => {
    setLeft(0);
    setRight(-1);
  };

  return (
    <>
      {board.canEdit ? (
        <div className="idea-algo__bar">
          <AlgoInput
            label="Array values"
            value={array.join(', ')}
            mono
            placeholder="-4, -1, 0, 2"
            className="idea-ds__array"
            onCommit={(next) => {
              const values = parseNumberList(next, MAX_ARRAY);
              if (!values) {
                props.env.notify(`Enter 1–${MAX_ARRAY} whole numbers, comma separated`);
                return false;
              }
              if (commitJsonMeta(props, 'twoPointerArray', values)) reset();
              return true;
            }}
          />
          <span className="idea-algo__label">Target</span>
          <AlgoInput
            label="Target sum"
            value={String(target)}
            mono
            maxLength={10}
            className="idea-ds__target"
            onCommit={(next) => {
              const value = Number.parseInt(next, 10);
              if (!Number.isFinite(value)) {
                props.env.notify('Enter the target as a whole number');
                return false;
              }
              commitMeta(board, note.id, { targetSum: value });
              return true;
            }}
          />
        </div>
      ) : null}
      {array.length === 0 ? (
        <AlgoEmpty>
          {board.canEdit ? 'Type numbers in the array field above to start.' : 'No numbers yet.'}
        </AlgoEmpty>
      ) : (
        <>
          <p className="idea-ds__sum" data-tone={tone} aria-live="polite">
            <span className="idea-algo__mono">
              nums[{left}] + nums[{right}] = {array[left]} + {array[right]} = {sum}
            </span>
            <strong>
              {sum === target
                ? 'Target hit'
                : sum < target
                  ? '< target: move L'
                  : '> target: move R'}
            </strong>
          </p>
          <ol className="idea-ds__cells" aria-label="Array">
            {array.map((value, index) => {
              const state =
                index === left || index === right
                  ? 'pointer'
                  : index > left && index < right
                    ? 'window'
                    : 'out';
              return (
                <li key={index} data-state={state}>
                  <span className="idea-ds__tag">
                    {index === left ? 'L' : ''}
                    {index === right ? (index === left ? '/R' : 'R') : ''}
                  </span>
                  <span className="idea-ds__cell">{value}</span>
                  <span className="idea-ds__index">{index}</span>
                </li>
              );
            })}
          </ol>
          {!sorted ? (
            <p className="idea-algo__foot" data-tone="warn">
              Not sorted — two pointers expects a sorted array.
            </p>
          ) : null}
          <div className="idea-algo__bar idea-algo__bar--foot">
            <AlgoButton disabled={left >= right} onClick={() => setLeft(left + 1)}>
              L++
            </AlgoButton>
            <AlgoButton icon={RotateCcwIcon} label="Reset pointers" onClick={reset} />
            <AlgoButton disabled={right <= left} onClick={() => setRight(right - 1)}>
              R--
            </AlgoButton>
          </div>
        </>
      )}
    </>
  );
}

function GraphView(props: IdeaNodeBodyProps & { labels: string[]; edges: [number, number][] }) {
  const { note, board, labels, edges } = props;
  const [active, setActive] = useSharedNoteMeta(note, board, 'activeGraphNode', -1, isNodeIndex);
  const activeNode = active < labels.length ? active : -1;
  const canEdit = board.canEdit;
  const neighbours = new Set(
    edges.flatMap(([u, v]) => (u === activeNode ? [v] : v === activeNode ? [u] : [])),
  );

  const toggle = (i: number, j: number) => {
    const next = edges.some((edge) => sameEdge(edge, i, j))
      ? edges.filter((edge) => !sameEdge(edge, i, j))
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
              const parsed = parseLabels(next);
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
                  const on = edges.some((edge) => sameEdge(edge, r, c));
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

const IdeaDsVisualizerCardBody = memo(function IdeaDsVisualizerCardBody(props: IdeaNodeBodyProps) {
  const { note, board, far } = props;
  const [mode, setMode] = useSharedNoteMeta(note, board, 'dsMode', 'bst', isMode);
  const ds = useDs(note);
  const modeInfo = MODES.find((item) => item.value === mode) ?? MODES[0]!;

  if (far) {
    const detail =
      mode === 'bst'
        ? countLabel(ds.bst.length, 'node')
        : mode === 'graph'
          ? `${countLabel(ds.labels.length, 'node')} · ${countLabel(ds.edges.length, 'edge')}`
          : `${countLabel(ds.array.length, 'item')} · target ${ds.target}`;
    return <AlgoFar icon={modeInfo.icon} title={modeInfo.label} detail={detail} />;
  }

  return (
    <div className="idea-algo idea-ds" data-mode={mode}>
      <AlgoTabs label="Structure" value={mode} options={MODES} onChange={setMode} />
      {mode === 'bst' ? <BstView {...props} values={ds.bst} /> : null}
      {mode === 'two-pointers' ? (
        <PointerView {...props} array={ds.array} target={ds.target} />
      ) : null}
      {mode === 'graph' ? <GraphView {...props} labels={ds.labels} edges={ds.edges} /> : null}
    </div>
  );
});

function IdeaDsVisualizerSettings(props: IdeaNodeBodyProps) {
  const { note, board, env } = props;
  const disabled = !board.canEdit;
  const ds = readDs(note);
  const mode = isMode(note.meta.dsMode) ? note.meta.dsMode : 'bst';
  return (
    <>
      <SettingsRow label="Structure">
        <SettingsSegmented
          label="Structure"
          value={mode}
          options={MODES}
          disabled={disabled}
          // The open structure is walkthrough state, as on the card: shared, not undoable.
          onChange={(next) => setRoomMeta(board, note.id, { dsMode: next })}
        />
      </SettingsRow>
      <SettingsRow label="Tree values" hint={`Inserted in order, up to ${MAX_BST}`}>
        <SettingsText
          label="Tree values"
          value={ds.bst.join(', ')}
          disabled={disabled}
          onCommit={(next) => {
            const values = parseNumberList(next, MAX_BST);
            if (!values) return env.notify(`Enter 1–${MAX_BST} whole numbers`);
            commitJsonMeta(props, 'bstValues', [...new Set(values)]);
          }}
        />
      </SettingsRow>
      <SettingsRow label="Array" hint={`Two-pointer array, up to ${MAX_ARRAY} numbers`}>
        <SettingsText
          label="Array"
          value={ds.array.join(', ')}
          disabled={disabled}
          onCommit={(next) => {
            const values = parseNumberList(next, MAX_ARRAY);
            if (!values) return env.notify(`Enter 1–${MAX_ARRAY} whole numbers`);
            commitJsonMeta(props, 'twoPointerArray', values);
          }}
        />
      </SettingsRow>
      <SettingsRow label="Target sum">
        <SettingsNumber
          label="Target sum"
          value={ds.target}
          min={-1e6}
          max={1e6}
          disabled={disabled}
          onCommit={(targetSum) => commitMeta(board, note.id, { targetSum })}
        />
      </SettingsRow>
      <SettingsRow label="Graph nodes" hint={`2–${MAX_NODES} labels, comma separated`}>
        <SettingsText
          label="Graph nodes"
          value={ds.labels.join(', ')}
          disabled={disabled}
          onCommit={(next) => {
            const labels = parseLabels(next);
            if (!labels) return env.notify(`Enter 2–${MAX_NODES} distinct labels`);
            commitJsonMeta(
              props,
              'graphEdges',
              ds.edges.filter(([u, v]) => u < labels.length && v < labels.length),
              { graphLabels: labels.join(',') },
            );
          }}
        />
      </SettingsRow>
    </>
  );
}

/**
 * The tree's own buttons, so the toolbar, ⋯ and right-click menus reach them
 * too. Stepping and pointers stay in the body: a viewer who cannot edit walks
 * them locally.
 */
function dsVisualizerActions(props: IdeaNodeBodyProps): IdeaNodeAction[] {
  const { note, board } = props;
  if ((isMode(note.meta.dsMode) ? note.meta.dsMode : 'bst') !== 'bst') return [];
  const canEdit = board.canEdit;
  const values = readDs(note).bst;
  const raw = note.meta.activeBstVal;
  const active = typeof raw === 'string' && raw !== '' ? Number(raw) : null;
  return [
    {
      id: 'insert-value',
      label: 'Insert a value',
      icon: PlusIcon,
      group: 'edit',
      primary: true,
      // The value is typed in the tree's own field, which a zoomed-out summary doesn't show.
      disabled: !canEdit || props.far,
      // The action takes you to that field.
      run: () =>
        document
          .querySelector<HTMLInputElement>(
            `[data-note-id="${CSS.escape(note.id)}"] .idea-ds__insert`,
          )
          ?.focus({ preventScroll: true }),
    },
    {
      id: 'remove-value',
      label: 'Remove highlighted value',
      icon: Trash2Icon,
      group: 'edit',
      disabled: !canEdit || active === null || !values.includes(active),
      run: () => {
        commitJsonMeta(
          props,
          'bstValues',
          values.filter((value) => value !== active),
        );
        setRoomMeta(board, note.id, { activeBstVal: '' });
      },
    },
    {
      id: 'reset-tree',
      label: 'Reset tree',
      icon: RotateCcwIcon,
      group: 'edit',
      disabled: !canEdit,
      run: () => {
        commitJsonMeta(props, 'bstValues', DEFAULT_BST);
        setRoomMeta(board, note.id, { activeBstVal: '' });
      },
    },
  ];
}

export const DS_VISUALIZER_NODE: IdeaNodeKindModule = {
  kind: 'ds-visualizer',
  label: 'Data structure',
  icon: BoxesIcon,
  size: { width: 340, height: 270 },
  minSize: { width: 260, height: 200 },
  Body: IdeaDsVisualizerCardBody,
  Settings: IdeaDsVisualizerSettings,
  actions: dsVisualizerActions,
  edit: 'none',
  summary: (note) => {
    const ds = readDs(note);
    const mode = isMode(note.meta.dsMode) ? note.meta.dsMode : 'bst';
    if (mode === 'two-pointers')
      return `Two pointers over [${ds.array.join(', ')}], target ${ds.target}`;
    if (mode === 'graph')
      return `Graph ${ds.labels.join(', ')}: ${ds.edges.map(([u, v]) => `${ds.labels[u]}-${ds.labels[v]}`).join(', ')}`;
    return `BST of ${ds.bst.join(', ')}`;
  },
};
