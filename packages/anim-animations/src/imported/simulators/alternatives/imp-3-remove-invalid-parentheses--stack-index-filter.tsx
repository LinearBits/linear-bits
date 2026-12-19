import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { cn, createRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';
import type { AlternativeSimulator } from '../types';

interface ParenInput {
  s: string;
}

type Choice = 'keep' | 'drop' | null;

interface SearchState {
  input: string;
  /** Per character: kept on the current path, dropped, or not decided yet. */
  choice: Choice[];
  index: number | null;
  balance: number;
  /** Removals still owed on this path. */
  left: number;
  right: number;
  removeLeft: number;
  removeRight: number;
  calls: number;
  results: string[];
  done: boolean;
  answer: string[] | null;
}

const q = (str: string) => `"${str}"`;

function record({ s }: ParenInput): Frame<SearchState>[] {
  const n = s.length;
  const choice: Choice[] = new Array<Choice>(n).fill(null);
  let index: number | null = null;
  let balance = 0;
  let left = 0;
  let right = 0;
  let removeLeft = 0;
  let removeRight = 0;
  let calls = 0;
  const results: string[] = [];
  let answer: string[] | null = null;

  const { emit, frames } = createRecorder<SearchState>(() => ({
    input: s,
    choice: choice.slice(),
    index,
    balance,
    left,
    right,
    removeLeft,
    removeRight,
    calls,
    results: results.slice(),
    done: answer !== null,
    answer,
  }));

  emit(
    'INIT',
    q(s),
    `Count first, search second: one scan works out exactly how many '(' and ')' must go (removeLeft, removeRight = 0, 0), then a DFS only tries deletions that spend that budget.`,
  );

  for (let i = 0; i < n; i++) {
    index = i;
    const ch = s[i];
    if (ch === '(') {
      removeLeft++;
      emit(
        'OPEN',
        `'(' → removeLeft ${removeLeft}`,
        `s[${i}] = '(' opens: removeLeft = ${removeLeft} (unmatched openers so far).`,
      );
    } else if (ch === ')') {
      if (removeLeft > 0) {
        removeLeft--;
        emit(
          'MATCH',
          `')' matches → ${removeLeft}`,
          `s[${i}] = ')' closes an open '(': removeLeft drops to ${removeLeft}.`,
        );
      } else {
        removeRight++;
        emit(
          'EXTRA',
          `')' extra → removeRight ${removeRight}`,
          `s[${i}] = ')' has no open '(' before it, so it must be deleted: removeRight = ${removeRight}.`,
        );
      }
    }
  }
  index = null;
  left = removeLeft;
  right = removeRight;
  emit(
    'START',
    `search(0, 0, ${removeLeft}, ${removeRight})`,
    `The scan says the fewest deletions are ${removeLeft} '(' and ${removeRight} ')'. Start search at index 0 with balance 0 and that budget; every finished path that spends it exactly is an answer.`,
  );

  const path = () =>
    s
      .split('')
      .filter((_, i) => choice[i] === 'keep')
      .join('');
  const search = (at: number, bal: number, l: number, r: number): void => {
    calls++;
    index = at < n ? at : null;
    balance = bal;
    left = l;
    right = r;
    if (l + r > n - at) {
      emit(
        'PRUNE',
        `prune at ${at}`,
        `Still owe ${l + r} deletion${l + r === 1 ? '' : 's'} but only ${n - at} character${n - at === 1 ? '' : 's'} remain — this path can never spend its budget. Return.`,
        {},
        'bad',
      );
      return;
    }
    if (at === n) {
      const str = path();
      if (bal === 0 && l === 0 && r === 0) {
        const fresh = !results.includes(str);
        if (fresh) results.push(str);
        emit(
          'ADD',
          `+ ${q(str)}`,
          `End of s with balance 0 and no deletions owed: ${q(str)} is balanced${fresh ? ' — add it to results' : ', but results already holds it (a set keeps one copy)'}.`,
          {},
          'good',
        );
      } else {
        emit(
          'DEAD',
          `${q(str)} rejected`,
          `End of s, but ${bal !== 0 ? `balance is ${bal}` : `${l + r} deletion${l + r === 1 ? ' is' : 's are'} still owed`} — ${q(str)} is not an answer. Return.`,
          {},
          'bad',
        );
      }
      return;
    }
    const ch = s[at]!;
    if (ch === '(') {
      if (l > 0) {
        choice[at] = 'drop';
        emit(
          'DROP',
          `drop '(' at ${at}`,
          `s[${at}] = '(' and removeLeft = ${l} > 0: try deleting it — recurse with removeLeft ${l - 1}.`,
        );
        search(at + 1, bal, l - 1, r);
      }
      choice[at] = 'keep';
      index = at;
      balance = bal;
      left = l;
      right = r;
      emit(
        'KEEP',
        `keep '(' at ${at}`,
        `Keep s[${at}] = '(' on the path: balance ${bal} → ${bal + 1}.`,
      );
      search(at + 1, bal + 1, l, r);
      choice[at] = null;
      return;
    }
    if (ch === ')') {
      if (r > 0) {
        choice[at] = 'drop';
        emit(
          'DROP',
          `drop ')' at ${at}`,
          `s[${at}] = ')' and removeRight = ${r} > 0: try deleting it — recurse with removeRight ${r - 1}.`,
        );
        search(at + 1, bal, l, r - 1);
      }
      choice[at] = null;
      index = at;
      balance = bal;
      left = l;
      right = r;
      if (bal > 0) {
        choice[at] = 'keep';
        emit(
          'KEEP',
          `keep ')' at ${at}`,
          `balance ${bal} > 0, so s[${at}] = ')' can close an open '(': keep it, balance ${bal} → ${bal - 1}.`,
        );
        search(at + 1, bal - 1, l, r);
        choice[at] = null;
      } else {
        emit(
          'BLOCK',
          `can't keep ')' at ${at}`,
          `balance is 0, so keeping s[${at}] = ')' would close nothing — that branch is never tried. Return.`,
          {},
          'bad',
        );
      }
      return;
    }
    choice[at] = 'keep';
    emit(
      'KEEP',
      `keep letter '${ch}'`,
      `s[${at}] = '${ch}' is a letter — letters always stay. Append it and move on.`,
    );
    search(at + 1, bal, l, r);
    choice[at] = null;
  };

  search(0, 0, removeLeft, removeRight);

  answer = results.slice().sort();
  index = null;
  emit(
    'DONE',
    answer.length ? `[${answer.map(q).join(', ')}]` : 'no result',
    `Copy the ${answer.length} distinct result${answer.length === 1 ? '' : 's'} out of the set and sort: [${answer.map(q).join(', ')}] — each removes exactly ${removeLeft + removeRight} parenthes${removeLeft + removeRight === 1 ? 'is' : 'es'}, after ${calls} search calls.`,
    {},
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<SearchState>) {
  const s = frame.state;
  const type = frame.move.type;
  const ansLine = s.answer
    ? s.answer.map((r) => q(r)).join(', ') || '—'
    : s.results.length
      ? s.results.map((r) => q(r)).join(', ')
      : '…searching';
  return (
    <div className="board-area board-area--text">
      <div className={cn(vizText.sm, 'text-ink3')}>
        input <span className="font-mono text-ink">"{s.input}"</span> · owe{' '}
        <span className="font-mono text-ink">
          {s.left}×'(' {s.right}×')'
        </span>{' '}
        · balance <span className="font-mono text-ink">{s.balance}</span> · calls{' '}
        <span className="font-mono text-ink">{s.calls}</span>
      </div>
      <div
        className="flex flex-wrap gap-2 rounded-md border border-[var(--line)] p-3"
        style={{ minHeight: 56 }}
      >
        {s.input.split('').map((ch, i) => {
          const c = s.choice[i];
          const now = s.index === i;
          const bad = now && (type === 'BLOCK' || type === 'PRUNE');
          return (
            <span
              key={i}
              className={cn('rounded px-2 py-1 font-mono', vizText.base)}
              style={{
                background: bad
                  ? 'var(--bad-bg)'
                  : c === 'keep'
                    ? 'var(--good-bg)'
                    : 'var(--surface-2)',
                color: bad ? 'var(--bad)' : c === 'keep' ? 'var(--good)' : 'var(--text)',
                border: now ? '1px solid var(--accent)' : '1px solid transparent',
                opacity: c === 'drop' ? 0.35 : 1,
                textDecoration: c === 'drop' ? 'line-through' : undefined,
              }}
            >
              {ch}
            </span>
          );
        })}
      </div>
      <div className={cn(vizText.sm, 'text-ink3')}>
        budget from the scan: removeLeft ={' '}
        <span className="font-mono text-ink">{s.removeLeft}</span>, removeRight ={' '}
        <span className="font-mono text-ink">{s.removeRight}</span>
      </div>
      <div className={cn(vizText.sm, 'text-ink3')}>
        {s.answer ? 'answer' : 'results'} = <span className="font-mono text-ink">{ansLine}</span>
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<SearchState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="index" v={s.index ?? '—'} />
      <VizStatRow k="balance" v={s.balance} />
      <VizStatRow k="owe ( / )" v={`${s.left} / ${s.right}`} />
      <VizStatRow k="calls" v={s.calls} />
      <VizStatRow k="results" v={s.results.length ? s.results.map(q).join(', ') : '—'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-3-remove-invalid-parentheses';
export const approachId = 'stack-index-filter';

export const simulator: AlternativeSimulator = {
  time: 'O(n²·2^p)',
  space: 'O(n·R)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const r = (frames[frames.length - 1]?.state as SearchState | undefined)?.answer ?? [];
    return r.length
      ? { ok: true, label: `[${r.map(q).join(', ')}]` }
      : { ok: false, label: 'no result' };
  },
};
