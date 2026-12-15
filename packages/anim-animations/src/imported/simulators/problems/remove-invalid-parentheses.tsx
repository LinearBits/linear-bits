import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface ParenInput {
  s: string;
}

interface Candidate {
  str: string;
  valid: boolean;
}

interface DecisionTrailNode {
  id: string;
  parentId: string | null;
  label: string;
  depth: number;
  status: 'active' | 'explored' | 'accepted' | 'rejected';
}

interface ParenState {
  input: string;
  removals: number; // how many chars removed at this BFS level
  level: Candidate[]; // candidate strings at the current level
  results: string[]; // valid answers (fewest removals), once found
  decisionTrail: DecisionTrailNode[];
  done: boolean;
}

function isValid(s: string): boolean {
  let cnt = 0;
  for (const ch of s) {
    if (ch === '(') cnt++;
    else if (ch === ')') cnt--;
    if (cnt < 0) return false;
  }
  return cnt === 0;
}

function record({ s }: ParenInput): Frame<ParenState>[] {
  const rootId = 'root';
  const decisionTrail: DecisionTrailNode[] = [
    { id: rootId, parentId: null, label: s, depth: 0, status: 'active' },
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
  const trailByCandidate = new Map<string, string>([[s, rootId]]);
  const setTrailStatus = (id: string, status: DecisionTrailNode['status']) => {
    const item = trailById.get(id);
    if (item && item.status !== 'accepted' && item.status !== 'rejected') item.status = status;
  };
  const { emit, frames } = createRecorder<ParenState>(() => ({
    input: s,
    removals: 0,
    level: [],
    results: [],
    decisionTrail: decisionTrail.map((node) => ({ ...node })),
    done: false,
  }));

  emit(
    'INIT',
    `"${s}"`,
    `Delete the fewest parentheses (letters stay) so the string balances; return every distinct result. BFS by removal count: the queue starts with s itself. The first level holding a valid string holds all the answers.`,
    { removals: 0, level: [], results: [] },
  );

  const vis = new Set<string>([s]);
  let queue: { str: string; id: string }[] = [{ str: s, id: rootId }];
  let removals = 0;
  let answers: string[] = [];

  while (queue.length > 0) {
    // Build this level's candidate list with validity flags for the View.
    const level: Candidate[] = queue.map(({ str }) => ({ str, valid: isValid(str) }));
    const valid = level.filter((c) => c.valid).map((c) => c.str);
    queue.forEach(({ str, id }) => setTrailStatus(id, isValid(str) ? 'accepted' : 'rejected'));

    emit(
      'LEVEL',
      `level ${removals} · ${level.length} candidate${level.length === 1 ? '' : 's'}`,
      `Level ${removals} (${removals} char${removals === 1 ? '' : 's'} removed): ${level.length} candidate string${level.length === 1 ? '' : 's'}. Check each for balance.`,
      { removals: removals, level: level, results: [] },
    );

    if (valid.length > 0) {
      answers = valid;
      emit(
        'FOUND',
        `${valid.length} valid at level ${removals}`,
        `Found ${valid.length} balanced string${valid.length === 1 ? '' : 's'} at level ${removals}. This is the minimum number of removals, so these are the answers — stop here.`,
        { removals: removals, level: level, results: answers },
      );
      break;
    }

    // No valid string yet — expand: remove one paren from each candidate.
    const next: { str: string; id: string }[] = [];
    for (const current of queue) {
      for (let j = 0; j < current.str.length; j++) {
        const ch = current.str[j];
        if (ch !== '(' && ch !== ')') continue;
        const cand = current.str.slice(0, j) + current.str.slice(j + 1);
        if (!vis.has(cand)) {
          vis.add(cand);
          const id = `candidate-${vis.size - 1}`;
          trailByCandidate.set(cand, id);
          pushTrail({
            id,
            parentId: current.id,
            label: cand || 'empty string',
            depth: removals + 1,
            status: 'active',
          });
          next.push({ str: cand, id });
        }
      }
      setTrailStatus(current.id, 'explored');
    }
    emit(
      'EXPAND',
      `→ level ${removals + 1}`,
      `Nothing balanced at level ${removals}. Remove one more parenthesis from each candidate, giving ${next.length} new string${next.length === 1 ? '' : 's'} for level ${removals + 1}.`,
      { removals: removals, level: level, results: [] },
    );
    queue = next;
    removals++;
  }

  answers.forEach((answer) => {
    const id = trailByCandidate.get(answer);
    if (id) setTrailStatus(id, 'accepted');
  });

  emit(
    'DONE',
    answers.length ? `[${answers.map((a) => `"${a}"`).join(', ')}]` : 'no result',
    answers.length
      ? `Answer (fewest removals = ${removals}): ${answers.map((a) => `"${a}"`).join(', ')}.`
      : `No balanced string was found.`,
    { removals: removals, level: [], results: answers, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<ParenState>) {
  const s = frame.state;
  const ansLine = s.results.length
    ? s.results.map((r) => `"${r}"`).join(', ')
    : s.done
      ? '—'
      : '…searching';
  return (
    <div className="board-area board-area--text">
      <div className={cn(vizText.sm, 'text-ink3')}>
        input <span className="font-mono text-ink">"{s.input}"</span> · removal level{' '}
        <span className="font-mono text-ink">{s.removals}</span>
      </div>
      <div
        className="flex flex-wrap gap-2 rounded-md border border-[var(--line)] p-3"
        style={{ minHeight: 56 }}
      >
        {s.level.length === 0 ? (
          <span className={cn(vizText.sm, 'text-ink3')}>
            {s.done ? 'search complete' : '(no candidates)'}
          </span>
        ) : (
          s.level.map((c, i) => (
            <span
              key={`${c.str}-${i}`}
              className={cn('rounded px-2 py-1 font-mono', vizText.base)}
              style={{
                background: c.valid ? 'var(--good-bg)' : 'var(--surface-2)',
                color: c.valid ? 'var(--good)' : 'var(--text)',
                border: c.valid ? '1px solid var(--good)' : '1px solid transparent',
              }}
            >
              {c.str === '' ? 'ε' : c.str}
            </span>
          ))
        )}
      </div>
      <div className={cn(vizText.sm, 'text-ink3')}>
        valid answers = <span className="font-mono text-ink">{ansLine}</span>
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<ParenState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="removal level" v={s.removals} />
      <VizStatRow k="candidates" v={s.level.length} />
      <VizStatRow k="valid this level" v={s.level.filter((c) => c.valid).length} />
      <VizStatRow
        k="answers"
        v={s.results.length ? s.results.map((r) => `"${r}"`).join(', ') : '—'}
      />
    </VizInspector>
  );
}

export const manifestId = 'imp-3-remove-invalid-parentheses';
export const title = 'Remove Invalid Parentheses';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'p1', label: '"()())()" → 1 removal', value: { s: '()())()' } },
    { id: 'p2', label: '"(a)())()" → 1 removal', value: { s: '(a)())()' } },
    {
      id: 'p3',
      label: '")(" → 2 removals',
      value: { s: ')(' },
      hint: 'Returns [""] — the closer has no opener before it and the opener is never closed, so both must go and the empty string is the only balanced result.',
    },
  ] satisfies SampleInput<ParenInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as ParenState | undefined;
    const r = s?.results ?? [];
    return r.length
      ? { ok: true, label: `[${r.map((a) => `"${a}"`).join(', ')}]` }
      : { ok: false, label: 'no result' };
  },
};
