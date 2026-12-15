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
  vizText,
  ExprToken,
} from '@linear-anim/runtime';

interface ParensInput {
  expr: string;
}

type DecisionTrailStatus = 'active' | 'explored' | 'accepted' | 'rejected';

interface DecisionTrailNode {
  id: string;
  parentId: string | null;
  label: string;
  depth: number;
  status: DecisionTrailStatus;
}

interface ParensState {
  expr: string; // the whole expression being parenthesized
  span: string; // the current substring being split
  op: string; // the operator chosen at this split (or '')
  left: string; // left substring of the current split
  right: string; // right substring of the current split
  results: number[]; // accumulating results for the whole expression
  decisionTrail: DecisionTrailNode[];
  done: boolean;
}

function record({ expr }: ParensInput): Frame<ParensState>[] {
  const results: number[] = [];
  const decisionTrail: DecisionTrailNode[] = [
    { id: 'root', parentId: null, label: expr, depth: 0, status: 'active' },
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

  const { emit, frames } = createRecorder<ParensState>(() => ({
    expr: expr,
    results: results.slice(),
    span: '',
    op: '',
    left: '',
    right: '',
    decisionTrail: decisionTrail.map((node) => ({ ...node })),
    done: false,
  }));

  emit(
    'INIT',
    `"${expr}"`,
    'Split at each operator and combine every left value with every right value. A run of digits is one number.',
    { span: expr, op: '', left: '', right: '' },
  );

  const apply = (a: number, op: string, b: number): number =>
    op === '+' ? a + b : op === '-' ? a - b : a * b;

  // Returns all values the substring can evaluate to.
  const solve = (s: string, nodeId: string, depth: number, side?: 'left' | 'right'): number[] => {
    let isNumber = true;
    const out: number[] = [];
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c === '+' || c === '-' || c === '*') {
        isNumber = false;
        const lStr = s.slice(0, i);
        const rStr = s.slice(i + 1);
        const splitId = addDecision(nodeId, `${lStr} ${c} ${rStr}`, depth + 1);
        emit(
          'SPLIT',
          `split @ ${c}`,
          `Split "${s}" at the '${c}' between "${lStr}" and "${rStr}". Recurse on each side, then combine with '${c}'.`,
          { span: s, op: c, left: lStr, right: rStr },
        );
        const leftId = addDecision(splitId, lStr, depth + 2);
        const left = solve(lStr, leftId, depth + 2, 'left');
        const rightId = addDecision(splitId, rStr, depth + 2);
        const right = solve(rStr, rightId, depth + 2, 'right');
        for (const a of left) {
          for (const b of right) {
            const v = apply(a, c, b);
            out.push(v);
            if (s === expr) {
              results.push(v);
              emit(
                'COMBINE',
                `${a}${c}${b}=${v}`,
                `Top-level combine: ${a} ${c} ${b} = ${v}. Record ${v} (${results.length} value${results.length === 1 ? '' : 's'} so far).`,
                { span: s, op: c, left: lStr, right: rStr },
                'good',
              );
            }
          }
        }
        settleDecision(splitId, 'explored');
      }
    }
    if (isNumber) {
      const v = parseInt(s, 10);
      settleDecision(nodeId, 'accepted');
      emit(
        'LEAF',
        `${s}=${v}`,
        `${side ? `The ${side} operand ` : ''}"${s}" has no operator — it evaluates to the single value ${v}.`,
        { span: s, op: '', left: '', right: '' },
      );
      return [v];
    }
    settleDecision(nodeId, 'explored');
    if (s !== expr) {
      emit(
        'EVAL',
        `${s} → [${out.join(', ')}]`,
        `"${s}" is finished: its splits give [${out.join(', ')}], and the level above combines each of these with its other side.`,
        { span: s, op: '', left: '', right: '' },
      );
    }
    return out;
  };

  solve(expr, 'root', 0);
  const sorted = results.slice().sort((a, b) => a - b);
  emit(
    'DONE',
    `${results.length} values`,
    `Every parenthesization explored — "${expr}" can evaluate to ${results.length} value${results.length === 1 ? '' : 's'}: [${sorted.join(', ')}].`,
    { span: expr, op: '', left: '', right: '', done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<ParensState>) {
  const s = frame.state;
  const sorted = s.results.slice().sort((a, b) => a - b);
  const rail = (
    <>
      <RailGroup label="split">
        <RailStat k="span" v={s.span || '—'} />
        <RailStat k="op" v={s.op || '—'} tone={s.op ? 'accent' : undefined} />
      </RailGroup>
      <RailStack
        label="results"
        items={sorted.map(String)}
        highlightEnd="bottom"
        topLabel="latest"
      />
      {s.done && <RailResult label="total" value={s.results.length} tone="good" />}
    </>
  );
  return (
    <VizStage rail={rail}>
      <div className={`${vizText.sm} text-ink3`}>
        parenthesizing <span className="font-mono text-ink">{s.expr}</span>
      </div>
      <ExprToken>
        {s.op ? (
          <>
            <span className={`chip ${vizText.expr}`}>{s.left || '·'}</span>
            <span className="text-accent">{s.op}</span>
            <span className={`chip ${vizText.expr}`}>{s.right || '·'}</span>
          </>
        ) : (
          <span>{s.span || '·'}</span>
        )}
      </ExprToken>
      <div className={`${vizText.sm} text-ink2`}>
        {s.op
          ? `splitting "${s.span}" at '${s.op}'`
          : s.done
            ? 'all splits explored'
            : `evaluating "${s.span}"`}
      </div>
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<ParensState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="expression" v={`"${s.expr}"`} />
      <VizStatRow k="current span" v={`"${s.span}"`} />
      <VizStatRow k="operator" v={s.op || '—'} />
      <VizStatRow k="left / right" v={s.op ? `"${s.left}" / "${s.right}"` : '—'} />
      <VizStatRow k="results" v={s.results.length} />
    </VizInspector>
  );
}

export const manifestId = 'imp-39-different-ways-to-add-parentheses';
export const title = 'Different Ways to Add Parentheses';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: '2-1-1', label: '"2-1-1"', value: { expr: '2-1-1' } },
    { id: '2*3-4*5', label: '"2*3-4*5"', value: { expr: '2*3-4*5' } },
    {
      id: '10+5*2',
      label: '"10+5*2" (two-digit number)',
      value: { expr: '10+5*2' },
      hint: 'Expected [20, 30]: 10+(5*2) = 20 and (10+5)*2 = 30. The 10 has two digits, so a base case that reads one character at a time breaks here.',
    },
  ] satisfies SampleInput<ParensInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as ParensState | undefined;
    return { ok: true, label: `${s ? s.results.length : 0} values` };
  },
};
