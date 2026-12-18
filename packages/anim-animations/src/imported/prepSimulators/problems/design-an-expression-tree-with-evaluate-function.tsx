import practiceQuiz from '@linearbits/course-design/problem-quizzes/design-an-expression-tree-with-evaluate-function' with { type: 'json' };
import {
  type QuizQuestion,
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import { Pane, TokenRow, type TokenSpec } from './hash-family-kit';
import { OpBanner, dkMeta, dkSteps } from './design-family-kit';

interface ExprInput {
  postfix: string[];
}

interface ExprNode {
  val: string;
  left: ExprNode | null;
  right: ExprNode | null;
}

interface ExprState {
  stack: string[];
  tree: ExprNode | null;
  op: string;
  result: number | null;
  done: boolean;
}

function evaluate(n: ExprNode | null): number {
  if (!n) return 0;
  if (!n.left) return parseInt(n.val, 10);
  const l = evaluate(n.left);
  const r = evaluate(n.right);
  switch (n.val) {
    case '+':
      return l + r;
    case '-':
      return l - r;
    case '*':
      return l * r;
    case '/':
      return Math.trunc(l / r);
    default:
      return 0;
  }
}

function treeLabel(n: ExprNode | null): string {
  if (!n) return '—';
  if (!n.left) return n.val;
  return `(${treeLabel(n.left)} ${n.val} ${treeLabel(n.right)})`;
}

function record({ postfix }: ExprInput): Frame<ExprState>[] {
  const nodeStack: ExprNode[] = [];
  const labelStack: string[] = [];

  const { emit, frames } = createPrepRecorder<ExprState>(() => ({
    stack: labelStack.slice(),
    tree: nodeStack[nodeStack.length - 1]! ?? null,
    op: '',
    result: null,
    done: false,
  }));

  emit(
    'INIT',
    postfix.join(' '),
    'A number pushes a leaf. An operator pops the right child, then the left, and pushes that subtree.',
    {},
  );

  for (const tok of postfix) {
    if (tok === '+' || tok === '-' || tok === '*' || tok === '/') {
      const r = nodeStack.pop()!;
      const l = nodeStack.pop()!;
      nodeStack.push({ val: tok, left: l, right: r });
      const rl = labelStack.pop() ?? '?';
      const ll = labelStack.pop() ?? '?';
      labelStack.push(`(${ll}${tok}${rl})`);
      emit(
        'OP',
        tok,
        `Operator "${tok}": pop ${rl} as the right child, then ${ll} as the left child, and push the subtree (${ll}${tok}${rl}).`,
        {
          op: tok,
          stack: labelStack.slice(),
          tree: nodeStack[nodeStack.length - 1]!,
        },
      );
    } else {
      nodeStack.push({ val: tok, left: null, right: null });
      labelStack.push(tok);
      emit('PUSH', tok, `Operand "${tok}": push leaf node.`, {
        op: tok,
        stack: labelStack.slice(),
      });
    }
  }

  const tree = nodeStack[0]! ?? null;
  const result = evaluate(tree);
  emit(
    'EVAL',
    `=${result}`,
    `Evaluate tree ${treeLabel(tree)} → ${result}${postfix.includes('/') ? ' (division truncates toward zero)' : ''}.`,
    { op: 'evaluate', tree, result, done: true },
    'good',
  );
  return frames;
}

interface FlatAstNode {
  id: string;
  role: string;
  expr: string;
  val: string;
  evalVal: number;
  isOp: boolean;
}

function flattenAst(
  n: ExprNode | null,
  role = 'ROOT',
  path = 'r',
  acc: FlatAstNode[] = [],
): FlatAstNode[] {
  if (!n) return acc;
  const isOp = Boolean(n.left && n.right);
  acc.push({
    id: path,
    role,
    expr: treeLabel(n),
    val: n.val,
    evalVal: evaluate(n),
    isOp,
  });
  if (n.left) flattenAst(n.left, `${n.val}.left`, `${path}L`, acc);
  if (n.right) flattenAst(n.right, `${n.val}.right`, `${path}R`, acc);
  return acc;
}

function View({ frame }: PluginViewProps<ExprState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;

  const isOperator = s.op === '+' || s.op === '-' || s.op === '*' || s.op === '/';
  const step = s.done ? 3 : isOperator ? 2 : s.op ? 1 : 0;

  const stackTokens: TokenSpec[] = s.stack.map((frag, i) => ({
    id: `stk-${i}`,
    text: frag,
    idx: i,
    sub: i === s.stack.length - 1 ? 'TOP' : `depth ${i}`,
    state: i === s.stack.length - 1 ? (s.done ? 'hit' : 'active') : 'stored',
  }));

  const astNodes = flattenAst(s.tree);

  return (
    <ArrayCanvas
      className="hk-board dk-board"
      steps={dkSteps(
        'operand pushes leaf',
        'operator pops R then L',
        'push combined subtree (L op R)',
        'root.evaluate() post-order',
      )}
      step={step}
      story={frame.move.caption}
      meta={dkMeta([
        { k: 'token', v: s.op || 'init', tone: 'now' },
        { k: 'stack', v: s.stack.length, tone: 'mem' },
        ...(s.result !== null ? [{ k: 'evaluate()', v: s.result, tone: 'good' as const }] : []),
      ])}
    >
      <div className="hk-split">
        <OpBanner
          badge={s.done ? 'EVALUATE' : isOperator ? 'COMBINE OP' : s.op ? 'PUSH LEAF' : 'INIT'}
          sig={
            s.done
              ? `root.evaluate() = ${s.result}`
              : isOperator
                ? `operator "${s.op}" → pop right, pop left, push ${s.stack[s.stack.length - 1] ?? ''}`
                : s.op
                  ? `push operand leaf "${s.op}"`
                  : 'TreeBuilder.buildTree(postfix)'
          }
          tone={s.done ? 'good' : isOperator ? 'look' : 'now'}
          pills={[
            { label: 'stack depth', value: s.stack.length, tone: 'mem' },
            ...(s.tree
              ? [
                  {
                    label: 'top subtree',
                    value: `${treeLabel(s.tree)} = ${evaluate(s.tree)}`,
                    tone: 'look' as const,
                  },
                ]
              : []),
            ...(s.result !== null
              ? [{ label: 'result', value: s.result, tone: 'good' as const }]
              : []),
          ]}
        />

        <Pane
          label="Subtree Stack — Unfinished Postfix Fragments (Top is Rightmost Operand)"
          tag={`${s.stack.length} on stack`}
          tagTone={s.done ? 'good' : 'now'}
        >
          {stackTokens.length === 0 ? (
            <span className="hk-empty">stack empty — awaiting postfix tokens</span>
          ) : (
            <TokenRow tokens={stackTokens} />
          )}
        </Pane>

        <Pane
          label="Active Expression Tree Nodes — Post-Order Evaluation"
          tag={s.tree ? `infix: ${treeLabel(s.tree)}` : 'awaiting first operator'}
          tagTone={s.done ? 'good' : 'look'}
        >
          {astNodes.length === 0 ? (
            <span className="hk-empty">no composite operator subtree built yet</span>
          ) : (
            <div className="dk-tree-grid">
              {astNodes.map((n, idx) => (
                <div
                  key={n.id}
                  className="dk-tree-node"
                  data-tone={idx === 0 ? (s.done ? 'good' : 'now') : n.isOp ? 'look' : 'mem'}
                >
                  <span className="dk-pill__k">{n.role}</span>
                  <strong>{n.isOp ? `op "${n.val}" → ${n.expr}` : `leaf ${n.val}`}</strong>
                  <span className="dk-pill__k">eval = {n.evalVal}</span>
                </div>
              ))}
            </div>
          )}
        </Pane>
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<ExprState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="op" v={s.op || '—'} />
      <VizStatRow k="stack depth" v={s.stack.length} />
      <VizStatRow k="result" v={s.result ?? '—'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-design-design-an-expression-tree-with-evaluate-function';
export const title = 'Design an Expression Tree With Evaluate Function';

export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz as QuizQuestion[] },
  inputs: [
    {
      id: 'expr1',
      label: '3 4 + 2 *',
      value: { postfix: ['3', '4', '+', '2', '*'] },
    },
    {
      id: 'expr2',
      label: '10 2 / 3 +',
      value: { postfix: ['10', '2', '/', '3', '+'] },
    },
    {
      id: 'expr3',
      label: '7 10 - 2 / 4 0 * +',
      hint: 'Returns -1. 7 − 10 = −3, and −3 / 2 truncates toward zero to −1 (floor division would give −2). 4 × 0 then adds 0: a zero operand is fine anywhere except as a divisor.',
      value: { postfix: ['7', '10', '-', '2', '/', '4', '0', '*', '+'] },
    },
  ] satisfies SampleInput<ExprInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as ExprState | undefined;
    return s?.result != null
      ? { ok: true, label: `${s.result}` }
      : { ok: false, label: 'incomplete' };
  },
};
