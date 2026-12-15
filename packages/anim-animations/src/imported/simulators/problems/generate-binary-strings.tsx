import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import {
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
  RailStack,
  VizStatRow,
  VizInspector,
  VizEmpty,
  CharCell,
} from '@linear-anim/runtime';

interface BinInput {
  n: number;
}

type DecisionTrailStatus = 'active' | 'explored' | 'accepted' | 'rejected';

interface DecisionTrailNode {
  id: string;
  parentId: string | null;
  label: string;
  depth: number;
  status: DecisionTrailStatus;
}

interface BinState {
  n: number;
  path: string; // current partial binary string
  results: string[];
  decisionTrail: DecisionTrailNode[];
  done: boolean;
}

function record({ n }: BinInput): Frame<BinState>[] {
  const results: string[] = [];
  const decisionTrail: DecisionTrailNode[] = [
    { id: 'root', parentId: null, label: 'start', depth: 0, status: 'active' },
  ];
  // Settling a decision looks it up by id; a scan per settle made recording quadratic.
  const trailById = new Map<string, DecisionTrailNode>();
  for (const node of decisionTrail) {
    if (!trailById.has(node.id)) trailById.set(node.id, node);
  }
  const pushTrail = (node: DecisionTrailNode) => {
    decisionTrail.push(node);
    if (!trailById.has(node.id)) trailById.set(node.id, node);
  };
  const addDecision = (parentId: string, label: string, depth: number) => {
    const id = `decision-${decisionTrail.length}`;
    pushTrail({ id, parentId, label, depth, status: 'active' });
    return id;
  };
  const settleDecision = (id: string, status: Exclude<DecisionTrailStatus, 'active'>) => {
    const node = trailById.get(id);
    if (node?.status === 'active') node.status = status;
  };

  const { emit, frames } = createRecorder<BinState>(() => ({
    n: n,
    results: results.slice(),
    path: '',
    decisionTrail: decisionTrail.map((node) => ({ ...node })),
    done: false,
  }));

  emit(
    'INIT',
    `n=${n}`,
    `Generate every binary string of length ${n}. At each position there are no constraints — branch on '0' first, then '1', and record once the string reaches length ${n}. There are 2^${n} = ${2 ** n} strings.`,
    { path: '' },
  );

  const bt = (path: string, parentId: string, depth: number) => {
    if (path.length === n) {
      results.push(path);
      settleDecision(parentId, 'accepted');
      emit(
        'RECORD',
        `+"${path}"`,
        `Length reached ${n} — record the binary string "${path}" (${results.length} so far).`,
        { path: path },
        'good',
      );
      return;
    }
    const zeroPath = path + '0';
    const zeroId = addDecision(parentId, zeroPath, depth + 1);
    emit(
      'ZERO',
      `add '0'`,
      `Position ${path.length}: append '0' first and recurse. path = "${path}0".`,
      { path: zeroPath },
    );
    bt(zeroPath, zeroId, depth + 1);
    settleDecision(zeroId, 'explored');
    const onePath = path + '1';
    const oneId = addDecision(parentId, onePath, depth + 1);
    emit(
      'ONE',
      `add '1'`,
      `Position ${path.length}: now append '1' and recurse. path = "${path}1".`,
      { path: onePath },
    );
    bt(onePath, oneId, depth + 1);
    settleDecision(oneId, 'explored');
  };

  bt('', 'root', 0);
  settleDecision('root', 'explored');
  emit(
    'DONE',
    `${results.length} strings`,
    `All branches explored — ${results.length} binary strings of length ${n}.`,
    { path: '', done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<BinState>) {
  const s = frame.state;
  const chars = s.path.split('');
  return (
    <VizStage
      compact
      rail={
        <>
          <RailStack label="found" items={s.results} />
          <RailGroup label="path">
            <RailStat k="bits" v={`${s.path.length} / ${s.n}`} />
          </RailGroup>
          {s.done && <RailResult label="total" value={s.results.length} tone="good" />}
        </>
      }
    >
      <div className="flex flex-wrap gap-1">
        {Array.from({ length: s.n }, (_, i) => {
          const ch = chars[i];
          const filled = ch != null && ch !== '';
          const active = filled && i === chars.length - 1 && !s.done;
          return (
            <CharCell key={i} active={active} className={filled ? undefined : 'opacity-35'}>
              {filled ? ch : '·'}
            </CharCell>
          );
        })}
      </div>
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<BinState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="length n" v={s.n} />
      <VizStatRow k="path" v={`"${s.path}"`} />
      <VizStatRow k="found" v={s.results.length} />
      <VizStatRow k="target 2^n" v={2 ** s.n} />
    </VizInspector>
  );
}

export const manifestId = 'imp-32-generate-binary-strings';
export const title = 'Generate Binary Strings';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'n3', label: 'n = 3', value: { n: 3 } },
    { id: 'n2', label: 'n = 2', value: { n: 2 } },
  ] satisfies SampleInput<BinInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as BinState | undefined;
    return { ok: true, label: `${s ? s.results.length : 0} strings` };
  },
};
