/**
 * Data structure card — a binary search tree, an array with two pointers and
 * a graph's adjacency matrix for algorithm interviews and design sessions.
 *
 * The structures (tree values, array, target, node labels, edges) are content:
 * one undo step per edit. The open mode, the highlighted node and the pointers
 * are walkthrough state the room shares outside undo.
 */
import { memo, useMemo } from 'react';
import { countLabel } from '@/lib/utils/plural';
import {
  BinaryIcon,
  BoxesIcon,
  GitBranchIcon,
  NetworkIcon,
  PlusIcon,
  RotateCcwIcon,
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
  parseNumberList,
  setRoomMeta,
} from './ideaAlgorithmKit';
import type { IdeaNote } from './ideaBoardDocument';
import { useSharedNoteMeta } from './ideaCardBodyKit';
import type { IdeaNodeAction, IdeaNodeBodyProps, IdeaNodeKindModule } from './ideaNodeTypes';
import {
  SettingsNumber,
  SettingsRow,
  SettingsSegmented,
  SettingsText,
} from './IdeaSettingsControls';
import {
  BstView,
  DEFAULT_BST,
  GraphView,
  MAX_ARRAY,
  MAX_BST,
  MAX_NODES,
  parseDsLabels,
  readDs,
} from './IdeaDsVisualizerViews';

type DsMode = 'bst' | 'two-pointers' | 'graph';

const MODES: readonly { value: DsMode; label: string; icon: typeof GitBranchIcon }[] = [
  { value: 'bst', label: 'BST', icon: GitBranchIcon },
  { value: 'two-pointers', label: '2-Ptr', icon: BinaryIcon },
  { value: 'graph', label: 'Graph', icon: NetworkIcon },
];

const isMode = (value: unknown): value is DsMode =>
  value === 'bst' || value === 'two-pointers' || value === 'graph';
const isPointer = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= -1;
const parseLabels = parseDsLabels;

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
