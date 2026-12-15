import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { cn } from '@linear-anim/runtime';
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
} from '@linear-anim/runtime';

interface DecodeInput {
  digits: string;
}

interface DecisionTrailNode {
  id: string;
  parentId: string | null;
  label: string;
  depth: number;
  status: 'active' | 'explored' | 'accepted' | 'rejected';
}

interface DecodeState {
  digits: string;
  idx: number | null; // position currently being decoded
  span: number | null; // how many digits the active key consumes (1 or 2)
  path: string; // decoded letters so far
  results: string[];
  decisionTrail: DecisionTrailNode[];
  done: boolean;
}

// Keys "1".."26" map to 'a'..'z' (the reference output is lowercase). No key starts with 0.
function letterFor(code: string): string | null {
  if (code.length === 0 || code[0] === '0') return null;
  const n = Number(code);
  if (n < 1 || n > 26) return null;
  return String.fromCharCode(96 + n);
}

function record({ digits }: DecodeInput): Frame<DecodeState>[] {
  const results: string[] = [];
  const decisionTrail: DecisionTrailNode[] = [
    { id: 'root', parentId: null, label: digits || 'empty input', depth: 0, status: 'active' },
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
  const setTrailStatus = (id: string, status: DecisionTrailNode['status']) => {
    const item = trailById.get(id);
    if (item && item.status !== 'accepted' && item.status !== 'rejected') item.status = status;
  };

  const { emit, frames } = createRecorder<DecodeState>(() => ({
    digits: digits,
    results: results.slice(),
    decisionTrail: decisionTrail.map((node) => ({ ...node })),
    idx: null,
    span: null,
    path: '',
    done: false,
  }));

  emit(
    'INIT',
    `"${digits}"`,
    'At each index try the one-digit key and, when the two digits are from 10 through 26, the two-digit key. A key never starts with 0. Record a decoding when the digits are consumed.',
    { idx: 0, span: null, path: '' },
  );

  const decode = (idx: number, path: string, parentId: string) => {
    if (idx === digits.length) {
      results.push(path);
      setTrailStatus(parentId, 'accepted');
      emit(
        'RECORD',
        `+"${path}"`,
        `Reached the end of the string — record the decoding "${path}" (${results.length} so far).`,
        { idx: null, span: null, path: path },
        'good',
      );
      return;
    }
    for (const len of [1, 2]) {
      if (idx + len > digits.length) continue;
      const code = digits.slice(idx, idx + len);
      const letter = letterFor(code);
      const id = `${parentId}/${idx}-${len}`;
      if (letter === null) {
        pushTrail({
          id,
          parentId,
          label: `${code} invalid`,
          depth: path.length + 1,
          status: 'rejected',
        });
        emit(
          'SKIP',
          `${code} ✗`,
          code[0] === '0'
            ? `Try "${code}" at position ${idx}: no key starts with 0, so it maps to no letter — skip this branch.`
            : `Try "${code}" at position ${idx}: ${code} is past the last key, 26, so it maps to no letter — skip this branch.`,
          { idx: idx, span: len, path: path },
          'bad',
        );
        continue;
      }
      setTrailStatus(parentId, 'explored');
      pushTrail({
        id,
        parentId,
        label: `${code} → ${letter}`,
        depth: path.length + 1,
        status: 'active',
      });
      emit(
        'CHOOSE',
        `${code}→${letter}`,
        `Take ${len} digit${len > 1 ? 's' : ''} "${code}" at position ${idx} → "${letter}". Decoded prefix is now "${path + letter}"; recurse on the remaining "${digits.slice(idx + len) || '∅'}".`,
        { idx: idx, span: len, path: path + letter },
      );
      decode(idx + len, path + letter, id);
      setTrailStatus(id, 'explored');
      emit(
        'BACKTRACK',
        `undo ${letter}`,
        len === 1 && idx + 2 <= digits.length
          ? `Backtrack: drop "${letter}" so position ${idx} can try its two-digit key next. Prefix is back to "${path || '∅'}".`
          : `Backtrack: drop "${letter}" — position ${idx} has no other key to try. Prefix is back to "${path || '∅'}".`,
        { idx: idx, span: len, path: path },
      );
    }
  };

  decode(0, '', 'root');
  setTrailStatus('root', 'explored');
  emit(
    'DONE',
    `${results.length} decoding${results.length === 1 ? '' : 's'}`,
    results.length === 0
      ? `All branches explored — "${digits}" has no decoding.`
      : `All branches explored — "${digits}" has ${results.length} decoding${results.length === 1 ? '' : 's'}: ${results.map((r) => `"${r}"`).join(', ')}.`,
    { idx: null, span: null, path: '', done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<DecodeState>) {
  const s = frame.state;
  const chars = s.digits.split('');
  const rail = (
    <>
      <RailGroup label="scan">
        <RailStat k="prefix" v={s.path || '∅'} tone="accent" />
        <RailStat k="remaining" v={s.idx !== null ? s.digits.slice(s.idx) || '∅' : '—'} />
      </RailGroup>
      <RailStack label="decodings" items={s.results.map((r) => `"${r}"`)} topLabel="latest" />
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
      <div className="flex flex-wrap items-center gap-1">
        {chars.map((c, i) => {
          const active = s.idx !== null && s.span !== null && i >= s.idx && i < s.idx + s.span;
          const consumed = s.idx !== null && i < s.idx;
          return (
            <span
              key={i}
              className={cn(
                'inline-flex h-7 w-7 items-center justify-center rounded font-mono',
                vizText.base,
              )}
              style={{
                background: active ? 'var(--accent-bg)' : 'var(--surface-2)',
                color: consumed ? 'var(--text-3)' : 'var(--text)',
                outline: active ? '1px solid var(--accent)' : 'none',
              }}
            >
              {c}
            </span>
          );
        })}
      </div>
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<DecodeState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="digits" v={`"${s.digits}"`} />
      <VizStatRow k="position" v={s.idx ?? '—'} />
      <VizStatRow k="prefix" v={`"${s.path}"`} />
      <VizStatRow k="remaining" v={s.idx !== null ? `"${s.digits.slice(s.idx)}"` : '—'} />
      <VizStatRow k="found" v={s.results.length} />
    </VizInspector>
  );
}

export const manifestId = 'imp-30-decode-numbers';
export const title = 'Decode Numbers';

export const simulator: ProblemSimulator = {
  inputs: [
    {
      id: '12',
      label: '"12"',
      value: { digits: '12' },
      hint: '2 decodings: "ab" (1, 2) and "l" (12), in any order.',
    },
    {
      id: '226',
      label: '"226"',
      value: { digits: '226' },
      hint: '3 decodings: "bbf" (2, 2, 6), "bz" (2, 26) and "vf" (22, 6), in any order.',
    },
    {
      id: '106',
      label: '"106"',
      value: { digits: '106' },
      hint: '1 decoding, "jf" (10, 6): no key starts with 0, so neither "0" nor "06" can be taken.',
    },
    {
      id: '30',
      label: '"30"',
      value: { digits: '30' },
      hint: 'No decoding, so the answer is an empty list: 30 is past the last key, 26, and 0 alone is not a key.',
    },
  ] satisfies SampleInput<DecodeInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as DecodeState | undefined;
    const count = s ? s.results.length : 0;
    return { ok: true, label: `${count} decoding${count === 1 ? '' : 's'}` };
  },
};
