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

interface LettersInput {
  digits: string;
}

type DecisionTrailStatus = 'active' | 'explored' | 'accepted' | 'rejected';

interface DecisionTrailNode {
  id: string;
  parentId: string | null;
  label: string;
  depth: number;
  status: DecisionTrailStatus;
}

interface LettersState {
  digits: string;
  idx: number; // digit index currently being expanded
  path: string; // letters chosen so far
  results: string[];
  decisionTrail: DecisionTrailNode[];
  done: boolean;
}

const PHONE_PAD = ['0', '1', 'abc', 'def', 'ghi', 'jkl', 'mno', 'pqrs', 'tuv', 'wxyz'];

function record({ digits }: LettersInput): Frame<LettersState>[] {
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

  const { emit, frames } = createRecorder<LettersState>(() => ({
    digits: digits,
    results: results.slice(),
    idx: 0,
    path: '',
    decisionTrail: decisionTrail.map((node) => ({ ...node })),
    done: false,
  }));

  const mapping = digits
    .split('')
    .map((d) => `${d}→${PHONE_PAD[Number(d)]}`)
    .join(', ');

  const letterCount = `${digits.length} letter${digits.length === 1 ? '' : 's'}`;
  if (digits.length === 0) {
    emit(
      'INIT',
      '""',
      'No digits to press, so there is nothing to spell: the answer is an empty list. Without this guard the depth-0 base case would record the empty string as one combination.',
      { idx: 0, path: '' },
    );
  } else {
    emit(
      'INIT',
      `"${digits}"`,
      `Each digit maps to keypad letters (${mapping}). Take the Cartesian product: for each letter of the current digit, recurse to the next digit; once the path holds ${letterCount}, one per digit, record the word.`,
      { idx: 0, path: '' },
    );
  }

  const bt = (idx: number, path: string, parentId: string, depth: number) => {
    if (idx === digits.length) {
      results.push(path);
      settleDecision(parentId, 'accepted');
      emit(
        'RECORD',
        `+"${path}"`,
        `Every digit has its letter (${letterCount}) — record the combination "${path}" (${results.length} so far).`,
        { idx: idx, path: path },
        'good',
      );
      return;
    }
    const letters = PHONE_PAD[Number(digits[idx])];
    for (let i = 0; i < letters!.length; i++) {
      const ch = letters![i];
      const nextPath = path + ch;
      const branchId = addDecision(parentId, nextPath, depth + 1);
      emit(
        'CHOOSE',
        `'${ch}'`,
        `Digit ${digits[idx]} offers "${letters}". Pick '${ch}' and move to digit index ${idx + 1}. path = "${path + ch}".`,
        { idx: idx, path: nextPath },
      );
      bt(idx + 1, nextPath, branchId, depth + 1);
      settleDecision(branchId, 'explored');
    }
  };

  if (digits.length > 0) bt(0, '', 'root', 0);
  settleDecision('root', 'explored');
  emit(
    'DONE',
    `${results.length} combos`,
    digits.length === 0
      ? 'Nothing to explore — 0 combinations for "", so return [].'
      : `Every letter at every digit explored — ${results.length} combinations for "${digits}".`,
    { idx: digits.length, path: '', done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<LettersState>) {
  const s = frame.state;
  const rail = (
    <>
      <RailGroup label="scan">
        <RailStat k="idx" v={s.done ? '—' : s.idx} />
        <RailStat k="path" v={s.path ? `"${s.path}"` : '""'} tone="accent" />
      </RailGroup>
      <RailStack label="combinations" items={s.results} />
      {s.done && (
        <RailResult
          label="count"
          value={s.results.length}
          tone={s.results.length > 0 ? 'good' : 'bad'}
        />
      )}
    </>
  );
  const slots = Math.max(1, s.digits.length);
  const chars = s.path.split('');
  return (
    <VizStage compact rail={rail}>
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
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<LettersState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const target = s.digits.split('').reduce((acc, d) => acc * PHONE_PAD[Number(d)]!.length, 1);
  return (
    <VizInspector>
      <VizStatRow k="digits" v={`"${s.digits}"`} />
      <VizStatRow k="digit idx" v={s.idx} />
      <VizStatRow k="path" v={`"${s.path}"`} />
      <VizStatRow k="found" v={s.results.length} />
      <VizStatRow k="target product" v={target} />
    </VizInspector>
  );
}

export const manifestId = 'imp-36-letter-combinations-of-a-phone-number';
export const title = 'Letter Combinations of a Phone Number';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'd23', label: 'digits = "23"', value: { digits: '23' } },
    { id: 'd2', label: 'digits = "2"', value: { digits: '2' } },
    {
      id: 'd79',
      label: 'digits = "79"',
      value: { digits: '79' },
      hint: 'Expected 16 combinations, "pw" through "sz": 7 → pqrs and 9 → wxyz hold four letters each, so the count is 4 × 4, not 3 × 3.',
    },
    {
      id: 'dempty',
      label: 'digits = ""',
      value: { digits: '' },
      hint: 'Expected []: with no digits there is nothing to spell. Without the empty-input guard the base case fires at depth 0 and returns [""], one combination too many.',
    },
  ] satisfies SampleInput<LettersInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as LettersState | undefined;
    return { ok: true, label: `${s ? s.results.length : 0} combos` };
  },
};
