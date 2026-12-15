import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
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
  ExprToken,
} from '@linear-anim/runtime';

interface ExprInput {
  num: string;
  target: number;
}

type DecisionTrailStatus = 'active' | 'explored' | 'accepted' | 'rejected';

interface DecisionTrailNode {
  id: string;
  parentId: string | null;
  label: string;
  depth: number;
  status: DecisionTrailStatus;
}

interface ExprState {
  num: string;
  target: number;
  idx: number; // next digit index to consume
  path: string; // expression built so far
  evalv: number; // running value of `path`
  prev: number; // last operand (signed) for '*' precedence
  results: string[];
  decisionTrail: DecisionTrailNode[];
  done: boolean;
}

function record({ num, target }: ExprInput): Frame<ExprState>[] {
  const results: string[] = [];
  const decisionTrail: DecisionTrailNode[] = [
    { id: 'root', parentId: null, label: `${num} → ${target}`, depth: 0, status: 'active' },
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

  const { emit, frames } = createRecorder<ExprState>(() => ({
    num: num,
    target: target,
    results: results.slice(),
    idx: 0,
    path: '',
    evalv: 0,
    prev: 0,
    decisionTrail: decisionTrail.map((node) => ({ ...node })),
    done: false,
  }));

  emit(
    'INIT',
    `${num} → ${target}`,
    'Keep the previous operand so multiplication can undo it. A longer operand cannot start with 0.',
    { idx: 0, path: '', evalv: 0, prev: 0 },
  );

  // Negative operands are parenthesised so "-1 - -2" reads as "-1 - (-2)".
  const signed = (n: number) => (n < 0 ? `(${n})` : `${n}`);

  const bt = (
    idx: number,
    path: string,
    evalv: number,
    prev: number,
    parentId: string,
    depth: number,
  ) => {
    if (idx === num.length) {
      if (evalv === target) {
        results.push(path);
        settleDecision(parentId, 'accepted');
        emit(
          'RECORD',
          `+"${path}"`,
          `All digits used and "${path}" = ${evalv} = target ${target} — record it (${results.length} so far).`,
          { idx: idx, path: path, evalv: evalv, prev: prev },
          'good',
        );
      } else {
        settleDecision(parentId, 'rejected');
        emit(
          'REJECT',
          `${evalv}≠${target}`,
          `All digits used but "${path}" = ${evalv} ≠ target ${target} — discard this expression.`,
          { idx: idx, path: path, evalv: evalv, prev: prev },
        );
      }
      return;
    }
    for (let i = idx; i < num.length; i++) {
      if (i > idx && num[idx] === '0') {
        // No multi-digit operand may start with 0; the lone "0" was already tried.
        emit(
          'STOP',
          `no ${num.slice(idx, i + 1)}`,
          `Stop growing this operand: "${num.slice(idx, i + 1)}" would start with 0, so the lone "0" is the only operand that can begin at position ${idx}.`,
          { idx: idx, path: path, evalv: evalv, prev: prev },
        );
        break;
      }
      const sub = num.slice(idx, i + 1);
      const val = parseInt(sub, 10);
      if (idx === 0) {
        const branchId = addDecision(parentId, sub, depth + 1);
        emit(
          'START',
          `${sub}`,
          `Start the expression with operand ${sub}. Running value = ${val}.`,
          { idx: i + 1, path: sub, evalv: val, prev: val },
        );
        bt(i + 1, sub, val, val, branchId, depth + 1);
        settleDecision(branchId, 'explored');
      } else {
        const plusPath = path + '+' + sub;
        const plusId = addDecision(parentId, plusPath, depth + 1);
        emit(
          'PLUS',
          `+${sub}`,
          `Choose '+${sub}': running value ${evalv} + ${val} = ${evalv + val}.`,
          { idx: i + 1, path: plusPath, evalv: evalv + val, prev: val },
        );
        bt(i + 1, plusPath, evalv + val, val, plusId, depth + 1);
        settleDecision(plusId, 'explored');

        const minusPath = path + '-' + sub;
        const minusId = addDecision(parentId, minusPath, depth + 1);
        emit(
          'MINUS',
          `-${sub}`,
          `Choose '-${sub}': running value ${evalv} - ${val} = ${evalv - val}.`,
          { idx: i + 1, path: minusPath, evalv: evalv - val, prev: -val },
        );
        bt(i + 1, minusPath, evalv - val, -val, minusId, depth + 1);
        settleDecision(minusId, 'explored');

        const muled = evalv - prev + prev * val;
        const timesPath = path + '*' + sub;
        const timesId = addDecision(parentId, timesPath, depth + 1);
        emit(
          'TIMES',
          `*${sub}`,
          `Choose '*${sub}': '*' binds to the previous operand ${prev}. Undo it (${evalv} - ${signed(prev)}) then add ${signed(prev)}*${val} = ${prev * val}, giving ${muled}.`,
          { idx: i + 1, path: timesPath, evalv: muled, prev: prev * val },
        );
        bt(i + 1, timesPath, muled, prev * val, timesId, depth + 1);
        settleDecision(timesId, 'explored');
      }
    }
  };

  bt(0, '', 0, 0, 'root', 0);
  settleDecision('root', 'explored');
  emit(
    'DONE',
    `${results.length} found`,
    results.length === 0
      ? `All operator placements explored — no expression of "${num}" equals ${target}.`
      : `All operator placements explored — ${results.length} expression${results.length === 1 ? '' : 's'} of "${num}" equal${results.length === 1 ? 's' : ''} ${target}: ${results.map((r) => `"${r}"`).join(', ')}.`,
    { idx: num.length, path: '', evalv: 0, prev: 0, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<ExprState>) {
  const s = frame.state;
  const digits = num2chars(s.num);
  const pointers: ArrayPointer[] = [];
  if (!s.done && s.idx < s.num.length) {
    pointers.push({ i: s.idx, label: 'next', tone: 'warn', place: 'above' });
  }
  const tone = (i: number) => (i < s.idx ? 'match' : '');
  const rail = (
    <>
      <RailGroup label="expr">
        <RailStat k="path" v={s.path || '·'} tone="accent" />
        <RailStat k="value" v={s.evalv} />
        {!s.done && <RailStat k="prev" v={s.prev} />}
      </RailGroup>
      <RailStack label="found" items={s.results} />
      {s.done && (
        <RailResult
          label="total"
          value={s.results.length}
          tone={s.results.length > 0 ? 'good' : 'bad'}
        />
      )}
    </>
  );
  return (
    <VizStage rail={rail}>
      <ArrayRow values={digits} cellTone={tone} pointers={pointers} />
      <ExprToken>{s.path || '·'}</ExprToken>
    </VizStage>
  );
}

function num2chars(num: string): string[] {
  return num.split('');
}

function Inspector({ frame }: InspectorProps<ExprState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="num / target" v={`${s.num} / ${s.target}`} />
      <VizStatRow k="expression" v={`"${s.path}"`} />
      <VizStatRow k="value" v={s.evalv} />
      <VizStatRow k="prev operand" v={s.prev} />
      <VizStatRow k="found" v={s.results.length} />
    </VizInspector>
  );
}

export const manifestId = 'imp-31-expression-add-operators';
export const title = 'Expression Add Operators';

export const simulator: ProblemSimulator = {
  inputs: [
    {
      id: '123-6',
      label: '"123", 6',
      value: { num: '123', target: 6 },
      hint: '2 expressions: "1+2+3" and "1*2*3", in any order.',
    },
    {
      id: '232-8',
      label: '"232", 8',
      value: { num: '232', target: 8 },
      hint: '2 expressions: "2+3*2" and "2*3+2" — * binds before +, so 2+3*2 is 8, not 10.',
    },
    {
      id: '105-5',
      label: '"105", 5',
      value: { num: '105', target: 5 },
      hint: '2 expressions: "1*0+5" and "10-5". "05" can never be an operand, so "1*05" is not an answer.',
    },
    {
      id: '00-0',
      label: '"00", 0',
      value: { num: '00', target: 0 },
      hint: '3 expressions: "0+0", "0-0" and "0*0". A lone 0 is a valid operand; "00" is not.',
    },
  ] satisfies SampleInput<ExprInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as ExprState | undefined;
    return { ok: true, label: `${s ? s.results.length : 0} found` };
  },
};
