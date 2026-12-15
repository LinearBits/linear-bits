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

interface ParenInput {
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

interface ParenState {
  n: number;
  path: string; // current partial string of parentheses
  open: number; // count of '(' placed
  close: number; // count of ')' placed
  results: string[];
  decisionTrail: DecisionTrailNode[];
  done: boolean;
}

// Catalan(k) = C(2k, k) / (k + 1), built up exactly for the small n used here.
function catalan(k: number): number {
  let c = 1;
  for (let i = 0; i < k; i++) c = (c * 2 * (2 * i + 1)) / (i + 2);
  return Math.round(c);
}

function record({ n }: ParenInput): Frame<ParenState>[] {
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

  const { emit, frames } = createRecorder<ParenState>(() => ({
    n: n,
    results: results.slice(),
    path: '',
    open: 0,
    close: 0,
    decisionTrail: decisionTrail.map((node) => ({ ...node })),
    done: false,
  }));

  emit(
    'INIT',
    `n=${n}`,
    `Build every valid string of ${n} pairs of parentheses. Two choices at each step: add '(' while open < ${n}, or add ')' while close < open (closing only what is already open keeps the string valid). There are Catalan(${n}) = ${catalan(n)} results.`,
    { path: '', open: 0, close: 0 },
  );

  const bt = (
    path: string,
    open: number,
    close: number,
    parentId: string,
    depth: number,
  ) => {
    if (path.length === 2 * n) {
      results.push(path);
      settleDecision(parentId, 'accepted');
      emit(
        'RECORD',
        `+"${path}"`,
        `Length reached ${2 * n} with open=close=${n} — record the valid string "${path}" (${results.length} so far).`,
        { path: path, open: open, close: close },
        'good',
      );
      return;
    }
    if (open < n) {
      const openPath = path + '(';
      const openId = addDecision(parentId, openPath, depth + 1);
      emit(
        'OPEN',
        `add '('`,
        `open=${open} < ${n}, so we may add '('. Now open=${open + 1}, close=${close}. path = "${path}(".`,
        { path: openPath, open: open + 1, close: close },
      );
      bt(openPath, open + 1, close, openId, depth + 1);
      settleDecision(openId, 'explored');
    }
    if (close < open) {
      const closePath = path + ')';
      const closeId = addDecision(parentId, closePath, depth + 1);
      emit(
        'CLOSE',
        `add ')'`,
        `close=${close} < open=${open}, so we may add ')' to match an open bracket. Now open=${open}, close=${close + 1}. path = "${path})".`,
        { path: closePath, open: open, close: close + 1 },
      );
      bt(closePath, open, close + 1, closeId, depth + 1);
      settleDecision(closeId, 'explored');
    }
  };

  bt('', 0, 0, 'root', 0);
  settleDecision('root', 'explored');
  emit(
    'DONE',
    `${results.length} strings`,
    `All branches explored — ${results.length} valid parenthesizations of ${n} pairs.`,
    { path: '', open: 0, close: 0, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<ParenState>) {
  const s = frame.state;
  const slots = 2 * s.n;
  const chars = s.path.split('');
  return (
    <VizStage
      compact
      rail={
        <>
          <RailStack label="results" items={s.results} highlightEnd="bottom" topLabel="latest" />
          <RailGroup label="counters">
            <RailStat k="open" v={s.open} tone="accent" />
            <RailStat k="close" v={s.close} />
            <RailStat k="n" v={s.n} />
          </RailGroup>
          {s.done && <RailResult label="found" value={s.results.length} tone="good" />}
        </>
      }
    >
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-1">
          {Array.from({ length: slots }, (_, i) => {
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
        {s.results.length > 0 ? (
          <div className="flex max-w-[22rem] flex-wrap gap-1">
            {s.results.map((r) => (
              <span
                key={r}
                className="rounded border border-edge bg-panel2 px-1.5 py-0.5 font-mono text-[length:var(--fs-2xs)] text-ink2"
              >
                {r}
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<ParenState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="n (pairs)" v={s.n} />
      <VizStatRow k="path" v={`"${s.path}"`} />
      <VizStatRow k="open / close" v={`${s.open} / ${s.close}`} />
      <VizStatRow k="found" v={s.results.length} />
      <VizStatRow k="target C(n)" v={catalan(s.n)} />
    </VizInspector>
  );
}

export const manifestId = 'imp-34-generate-parentheses';
export const title = 'Generate Parentheses';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'n3', label: 'n = 3', value: { n: 3 } },
    { id: 'n2', label: 'n = 2', value: { n: 2 } },
  ] satisfies SampleInput<ParenInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as ParenState | undefined;
    return { ok: true, label: `${s ? s.results.length : 0} strings` };
  },
};
