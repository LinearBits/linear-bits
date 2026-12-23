/**
 * Recursion tree card — call-tree exploration and memoized DP pruning for
 * recursive algorithms (Fibonacci, climbing stairs, coin change).
 *
 * Problem, N and memo mode are the card's settings (one undo step each); the
 * frame being inspected is this viewer's own and never leaves the browser.
 */
import { memo, useMemo, useState, type KeyboardEvent } from 'react';
import {
  LayersIcon,
  MinusIcon,
  NetworkIcon,
  PlusIcon,
  ScissorsIcon,
  SparklesIcon,
  XIcon,
  ZapIcon,
} from 'lucide-react';
import { AlgoButton, AlgoFar, AlgoSelect, commitMeta } from './ideaAlgorithmKit';
import type { IdeaNote } from './ideaBoardDocument';
import type { IdeaNodeBodyProps, IdeaNodeKindModule } from './ideaNodeTypes';
import {
  SettingsNumber,
  SettingsRow,
  SettingsSelect,
  SettingsSwitch,
} from './IdeaSettingsControls';

type RecProblem = 'fib' | 'climb' | 'coin';

/** Coin Change denominations (minimum coins for amount N). */
const COINS = [1, 2, 5] as const;

interface ProblemDef {
  label: string;
  fn: string;
  /** Sub-calls of f(n); none at a base case. */
  calls: (n: number) => number[];
  /** f(n) from the sub-calls' results. */
  combine: (n: number, results: number[]) => number;
}

const PROBLEMS: Record<RecProblem, ProblemDef> = {
  fib: {
    label: 'Fibonacci',
    fn: 'fib',
    calls: (n) => (n <= 1 ? [] : [n - 1, n - 2]),
    combine: (n, [a = 0, b = 0]) => (n <= 1 ? n : a + b),
  },
  climb: {
    label: 'Climbing Stairs (1 or 2)',
    fn: 'ways',
    calls: (n) => (n <= 1 ? [] : [n - 1, n - 2]),
    combine: (n, [a = 0, b = 0]) => (n <= 1 ? 1 : a + b),
  },
  coin: {
    label: `Coin Change {${COINS.join(', ')}}`,
    fn: 'coins',
    calls: (n) => COINS.filter((coin) => coin <= n).map((coin) => n - coin),
    combine: (n, results) => (n === 0 ? 0 : 1 + Math.min(...results)),
  },
};

const PROBLEM_OPTIONS = (Object.keys(PROBLEMS) as RecProblem[]).map((value) => ({
  value,
  label: PROBLEMS[value].label,
}));

const MIN_N = 2;
const MAX_N = 6;

const isProblem = (value: unknown): value is RecProblem =>
  value === 'fib' || value === 'climb' || value === 'coin';

function readSettings(note: IdeaNote) {
  const problem = isProblem(note.meta.recProblem) ? note.meta.recProblem : 'fib';
  const raw = note.meta.depthN;
  let n = 4;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    n = Math.round(raw);
  } else if (typeof raw === 'string') {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isFinite(parsed)) n = parsed;
  }
  return {
    problem,
    n: Math.min(MAX_N, Math.max(MIN_N, n)),
    memo: typeof note.meta.memoMode === 'boolean' ? note.meta.memoMode : true,
  };
}

export interface CallNode {
  id: string;
  name: string;
  arg: number;
  val: number;
  /** Answered from the memo table (a cache hit, not expanded). */
  cached: boolean;
  children: CallNode[];
}

/** The call tree of `problem(n)`, with memo hits pruned when `memo` is on. */
export function buildCallTree(problem: RecProblem, n: number, memo: boolean) {
  const clampedN = Math.min(MAX_N, Math.max(MIN_N, Number.isFinite(n) ? Math.round(n) : 4));
  const def = PROBLEMS[problem] ?? PROBLEMS.fib;
  const table = new Map<number, number>();
  let calls = 0;
  const build = (arg: number, id: string): CallNode => {
    calls++;
    const name = `${def.fn}(${arg})`;
    const hit = table.get(arg);
    if (memo && hit !== undefined) return { id, name, arg, val: hit, cached: true, children: [] };
    const children = def.calls(arg).map((sub, index) => build(sub, `${id}-${index}`));
    const val = def.combine(
      arg,
      children.map((child) => child.val),
    );
    table.set(arg, val);
    return { id, name, arg, val, cached: false, children };
  };
  const root = build(clampedN, '0');
  return {
    root,
    calls,
    unique: table.size,
    pruned: calls > table.size ? Math.round(((calls - table.size) / calls) * 100) : 0,
  };
}

interface LaidNode extends CallNode {
  x: number;
  y: number;
}

const LEVEL = 50;
const SLOT = 40;

/** Leaves get equal slots; a parent sits over its children. */
function layout(root: CallNode) {
  const nodes: LaidNode[] = [];
  const edges: { from: LaidNode; to: LaidNode }[] = [];
  let leaf = 0;
  let depth = 0;
  const place = (node: CallNode, level: number, parent: LaidNode | null): LaidNode => {
    depth = Math.max(depth, level);
    const laid: LaidNode = { ...node, x: 0, y: 24 + level * LEVEL };
    nodes.push(laid);
    if (parent) edges.push({ from: parent, to: laid });
    if (!node.children.length) {
      laid.x = 24 + leaf++ * SLOT;
    } else {
      const kids = node.children.map((child) => place(child, level + 1, laid));
      laid.x = (kids[0]!.x + kids[kids.length - 1]!.x) / 2;
    }
    return laid;
  };
  place(root, 0, null);
  return {
    nodes,
    edges,
    width: Math.max(200, 48 + (leaf - 1) * SLOT),
    height: 48 + depth * LEVEL,
  };
}

function pressKey(event: KeyboardEvent, run: () => void) {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  run();
}

const IdeaRecursionTreeCardBody = memo(function IdeaRecursionTreeCardBody({
  note,
  board,
  far,
}: IdeaNodeBodyProps) {
  const { problem, n, memo: memoMode } = readSettings(note);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const tree = useMemo(() => buildCallTree(problem, n, memoMode), [problem, n, memoMode]);
  const laid = useMemo(() => layout(tree.root), [tree]);
  const canEdit = board.canEdit;
  const def = PROBLEMS[problem];

  if (far) {
    return (
      <AlgoFar
        icon={NetworkIcon}
        title={`${def.fn}(${n}) = ${tree.root.val}`}
        detail={`${tree.calls} calls · ${memoMode ? 'memoized' : 'pure recursion'}`}
      />
    );
  }

  const selected = laid.nodes.find((node) => node.id === selectedId) ?? null;
  const set = (patch: Parameters<typeof commitMeta>[2]) => {
    setSelectedId(null);
    commitMeta(board, note.id, patch);
  };

  return (
    <div className="idea-algo idea-rec">
      <div className="idea-algo__bar">
        <AlgoSelect
          label="Recursive problem"
          value={problem}
          options={PROBLEM_OPTIONS}
          disabled={!canEdit}
          onChange={(recProblem) => set({ recProblem })}
        />
        <div className="idea-algo__row" role="group" aria-label="Input N">
          <AlgoButton
            icon={MinusIcon}
            label="Decrease N"
            disabled={!canEdit || n <= MIN_N}
            onClick={() => set({ depthN: n - 1 })}
          />
          <span className="idea-algo__mono" aria-live="polite">
            N={n}
          </span>
          <AlgoButton
            icon={PlusIcon}
            label="Increase N"
            disabled={!canEdit || n >= MAX_N}
            onClick={() => set({ depthN: n + 1 })}
          />
        </div>
        <AlgoButton
          icon={memoMode ? ScissorsIcon : LayersIcon}
          pressed={memoMode}
          disabled={!canEdit}
          onClick={() => set({ memoMode: !memoMode })}
        >
          {memoMode ? 'Memoized' : 'Pure'}
        </AlgoButton>
      </div>

      <p className="idea-rec__stats">
        <span>
          Calls <b className="idea-algo__mono">{tree.calls}</b>
        </span>
        <span>
          States <b className="idea-algo__mono">{tree.unique}</b>
        </span>
        <span>
          Answer <b className="idea-algo__mono">{tree.root.val}</b>
        </span>
        {!memoMode ? (
          <span className="idea-algo__chip" data-tone="warn">
            Exponential
          </span>
        ) : tree.pruned > 0 ? (
          <span className="idea-algo__chip" data-tone="good">
            <ZapIcon size={10} aria-hidden /> {tree.pruned}% pruned
          </span>
        ) : null}
      </p>

      <div className="idea-algo__stage">
        <svg
          className="idea-algo__svg"
          viewBox={`0 0 ${laid.width} ${laid.height}`}
          preserveAspectRatio="xMidYMid meet"
          role="group"
          aria-label={`Call tree of ${def.fn}(${n})`}
        >
          {laid.edges.map(({ from, to }) => (
            <line
              key={to.id}
              className="idea-algo__vedge"
              data-state={to.cached ? 'cached' : undefined}
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
            />
          ))}
          {laid.nodes.map((node) => {
            const isSelected = node.id === selectedId;
            const pick = () => setSelectedId(isSelected ? null : node.id);
            return (
              <g
                key={node.id}
                role="button"
                tabIndex={0}
                aria-label={`${node.name} returns ${node.val}${node.cached ? ', memo hit' : ''}`}
                aria-pressed={isSelected}
                className="idea-algo__vnode"
                data-state={isSelected ? 'active' : node.cached ? 'cached' : undefined}
                transform={`translate(${node.x} ${node.y})`}
                onClick={pick}
                onKeyDown={(event) => pressKey(event, pick)}
              >
                <circle r={17} />
                <text dy="-1.5" className="idea-rec__name">
                  {node.name}
                </text>
                <text dy="9" className="idea-rec__val">
                  → {node.val}
                </text>
              </g>
            );
          })}
        </svg>

        {selected ? (
          <div className="idea-rec__frame" role="status">
            <SparklesIcon size={11} aria-hidden className="idea-algo__ink" />
            <b className="idea-algo__mono">{selected.name}</b>
            <span className="idea-algo__mono">returns {selected.val}</span>
            {selected.cached ? (
              <span className="idea-algo__chip" data-tone="good">
                O(1) memo hit
              </span>
            ) : null}
            <AlgoButton icon={XIcon} label="Close frame" onClick={() => setSelectedId(null)} />
          </div>
        ) : null}
      </div>
    </div>
  );
});

function IdeaRecursionTreeSettings({ note, board }: IdeaNodeBodyProps) {
  const { problem, n, memo: memoMode } = readSettings(note);
  const disabled = !board.canEdit;
  return (
    <>
      <SettingsRow label="Problem" hint="Coin Change finds the fewest coins for amount N">
        <SettingsSelect
          label="Recursive problem"
          value={problem}
          options={PROBLEM_OPTIONS}
          disabled={disabled}
          onChange={(recProblem) => commitMeta(board, note.id, { recProblem })}
        />
      </SettingsRow>
      <SettingsRow label="N" hint={`${MIN_N}–${MAX_N}; the pure tree grows exponentially`}>
        <SettingsNumber
          label="Input N"
          value={n}
          min={MIN_N}
          max={MAX_N}
          disabled={disabled}
          onCommit={(depthN) => commitMeta(board, note.id, { depthN })}
        />
      </SettingsRow>
      <SettingsRow label="Memoize" hint="Prune calls already in the memo table">
        <SettingsSwitch
          label="Memoize"
          checked={memoMode}
          disabled={disabled}
          onChange={(memoMode) => commitMeta(board, note.id, { memoMode })}
        />
      </SettingsRow>
    </>
  );
}

export const RECURSION_TREE_NODE: IdeaNodeKindModule = {
  kind: 'recursion-tree',
  label: 'Recursion tree',
  icon: NetworkIcon,
  size: { width: 440, height: 350 },
  minSize: { width: 340, height: 260 },
  Body: IdeaRecursionTreeCardBody,
  Settings: IdeaRecursionTreeSettings,
  edit: 'none',
  summary: (note) => {
    const { problem, n, memo: memoMode } = readSettings(note);
    const tree = buildCallTree(problem, n, memoMode);
    return `Recursion tree: ${PROBLEMS[problem].fn}(${n}) = ${tree.root.val}, ${tree.calls} calls${memoMode ? ' (memoized)' : ''}`;
  },
  actions: ({ note, board }) => {
    const { memo: memoMode } = readSettings(note);
    return [
      {
        id: 'recursion-memo',
        label: memoMode ? 'Show pure recursion' : 'Memoize calls',
        icon: ScissorsIcon,
        group: 'edit',
        active: memoMode,
        disabled: !board.canEdit,
        run: () => commitMeta(board, note.id, { memoMode: !memoMode }),
      },
    ];
  },
};
