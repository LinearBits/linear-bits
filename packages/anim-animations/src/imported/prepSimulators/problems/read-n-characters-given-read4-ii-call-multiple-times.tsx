import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { designPracticeQuiz } from '../designPracticeQuizzes';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import { OutputPill, type OutputItem, Pane, TokenRow, type TokenSpec } from './hash-family-kit';
import { OpBanner, dkMeta, dkSteps } from './design-family-kit';

interface Read4Input {
  /**
   * The file's contents, given in pieces. read4 reads the joined text at most
   * four characters per call (fewer only at the end of the file), exactly like
   * the judge's read4.
   */
  chunks: string[];
  reads: number[];
}

interface Read4State {
  file: string;
  /** read4's own file pointer: characters of `file` already delivered. */
  pos: number;
  buf4: string;
  i4: number;
  n4: number;
  readN: number;
  out: string;
  outs: [number, string][];
  op: string;
  done: boolean;
}

function record({ chunks, reads }: Read4Input): Frame<Read4State>[] {
  const file = chunks.join('');
  let pos = 0;
  let buf4 = '';
  let i4 = 0;
  let n4 = 0;
  const outs: [number, string][] = [];

  const read4 = (): number => {
    buf4 = file.slice(pos, pos + 4);
    pos += buf4.length;
    return buf4.length;
  };

  const { emit, frames } = createPrepRecorder<Read4State>(() => ({
    file,
    pos,
    buf4,
    i4,
    n4,
    readN: 0,
    out: '',
    outs: outs.slice(),
    op: '',
    done: false,
  }));

  emit(
    'INIT',
    `file "${file}"`,
    `Read4 II over the file "${file}": keep buf4 (up to 4 chars), n4 = chars read4 last returned, i4 = chars already handed out. Each Read(buf, n) drains buf4 first, calls read4 only when i4 == n4, and stops at n chars or when read4 returns 0.`,
    {},
  );

  const chars = (count: number) => `${count} char${count === 1 ? '' : 's'}`;
  for (const n of reads) {
    let total = 0;
    const outChars: string[] = [];
    while (total < n) {
      if (i4 === n4) {
        n4 = read4();
        i4 = 0;
        emit(
          'REFILL',
          n4 === 0 ? 'EOF' : `buf4 "${buf4}"`,
          n4 === 0
            ? `Read(buf, ${n}): buf4 is empty and read4() returns 0 — end of file, so this call stops at ${total}.`
            : `Read(buf, ${n}): buf4 is empty → read4() returns ${chars(n4)} "${buf4}".`,
          { op: `read(${n})`, buf4, i4, n4, pos, readN: n, out: outChars.join('') },
        );
        if (n4 === 0) break;
      }
      // The reference copies one character per loop turn; one frame per buf4 run.
      const take = Math.min(n - total, n4 - i4);
      const piece = buf4.slice(i4, i4 + take);
      outChars.push(...piece.split(''));
      i4 += take;
      total += take;
      emit(
        'COPY',
        `+"${piece}"`,
        `Read(buf, ${n}): copy "${piece}" from buf4 → ${total} of ${n} written; ${i4 < n4 ? `"${buf4.slice(i4, n4)}" still unread in buf4` : 'buf4 is now drained'}.`,
        { op: `read(${n})`, buf4, i4, n4, readN: n, out: outChars.join('') },
      );
    }
    outs.push([total, outChars.join('')]);
    const kept = buf4.slice(i4, n4);
    emit(
      'READ',
      chars(total),
      `Read(buf, ${n}) returns ${total} ("${outChars.join('')}")${kept ? ` — "${kept}" stays in buf4 for the next call` : ''}.`,
      { op: `read(${n})`, readN: n, out: outChars.join(''), i4, n4, buf4 },
      'good',
    );
  }

  const shown = outs.map(([count, text]) => `[${count}, "${text}"]`).join(', ');
  emit(
    'DONE',
    `[${shown}]`,
    `Reads of ${reads.join(', ')} return [${shown}]; every character of "${file}" was handed out once, in order.`,
    { op: 'done', done: true },
    'good',
  );
  return frames;
}

function View({ frame, previousFrame }: PluginViewProps<Read4State>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const prev = previousFrame?.state;

  const isRefill = frame.move.type === 'REFILL';
  const isCopy = frame.move.type === 'COPY';
  const step = s.done ? 3 : isCopy ? 2 : isRefill ? 1 : 0;

  const fileTokens: TokenSpec[] = s.file.split('').map((ch, i) => ({
    id: `f-${i}`,
    text: ch,
    idx: i,
    sub: i < s.pos ? 'read4✓' : i === s.pos ? 'pos→' : 'unread',
    state: i < s.pos && (prev?.pos ?? 0) <= i ? 'active' : i < s.pos ? 'visited' : 'stored',
  }));

  const buf4Tokens: TokenSpec[] = [0, 1, 2, 3].map((slot) => {
    const ch = slot < s.n4 ? (s.buf4[slot] ?? '·') : '∅';
    const isDrained = slot < s.i4 && slot < s.n4;
    const isUnread = slot >= s.i4 && slot < s.n4;
    return {
      id: `b4-${slot}`,
      text: ch,
      idx: slot,
      sub:
        slot === s.i4 && slot < s.n4
          ? 'i4 cursor'
          : isDrained
            ? 'copied'
            : isUnread
              ? 'queued'
              : 'empty',
      state:
        slot === s.i4 && slot < s.n4 ? 'hit' : isUnread ? 'active' : isDrained ? 'visited' : 'idle',
    };
  });

  const outItems: OutputItem[] = s.outs.map(([cnt, txt], i) => ({
    text: `[${cnt}, "${txt}"]`,
    fresh: i === s.outs.length - 1 && prev?.outs.length !== s.outs.length,
  }));

  return (
    <ArrayCanvas
      className="hk-board dk-board"
      steps={dkSteps(
        'drain leftover buf4[i4..n4)',
        'if i4 == n4: call read4() to refill buf4',
        'copy min(need, n4 - i4) chars & advance i4',
        'return total chars read',
      )}
      step={step}
      story={frame.move.caption}
      meta={dkMeta([
        { k: 'i4 / n4', v: `${s.i4}/${s.n4}`, tone: 'now' },
        { k: 'file pos', v: `${s.pos}/${s.file.length}`, tone: 'look' },
        ...(s.out ? [{ k: 'buf out', v: `"${s.out}"`, tone: 'good' as const }] : []),
      ])}
    >
      <div className="hk-split">
        <OpBanner
          badge={
            s.done
              ? 'DONE'
              : isRefill
                ? 'READ4 REFILL'
                : isCopy
                  ? 'COPY BUF4'
                  : s.op
                    ? 'READ'
                    : 'INIT'
          }
          sig={s.op ? `${s.op} → out="${s.out}"` : `Solution(file = "${s.file}")`}
          tone={s.done || frame.move.type === 'READ' ? 'good' : 'now'}
          pills={[
            { label: 'buf4[i4..n4)', value: `"${s.buf4.slice(s.i4, s.n4)}"`, tone: 'now' },
            { label: 'i4 / n4', value: `${s.i4} / ${s.n4}`, tone: 'look' },
            { label: 'file pos', value: `${s.pos}/${s.file.length}`, tone: 'mem' },
          ]}
        />

        <div className="hk-row">
          <Pane
            label="Persistent 4-Char Staging Buffer — buf4[0..3] (Carries Over Across Calls)"
            tag={`i4=${s.i4}, n4=${s.n4}`}
            tagTone={s.i4 < s.n4 ? 'good' : 'now'}
          >
            <TokenRow tokens={buf4Tokens} />
          </Pane>
          <Pane
            label={`Underlying File Stream — "${s.file}"`}
            tag={`read4 cursor pos = ${s.pos}`}
            tagTone="look"
          >
            <TokenRow tokens={fileTokens} />
          </Pane>
        </div>

        <OutputPill
          label="read(buf, n) Call Results — [charsRead, content]"
          items={outItems}
          tone="good"
          emptyText="no read() calls completed yet"
        />
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<Read4State>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="read n" v={s.readN || '—'} />
      <VizStatRow k="output" v={s.out || '—'} />
      <VizStatRow k="i4 / n4" v={`${s.i4} / ${s.n4}`} />
      <VizStatRow k="read4 at" v={`${s.pos} / ${s.file.length}`} />
    </VizInspector>
  );
}

export const manifestId = 'prep-design-read-n-characters-given-read4-ii-call-multiple-times';
export const title = 'Read N Characters Given read4 II Call Multiple Times';

const practiceQuiz: QuizQuestion[] = designPracticeQuiz(
  'read-n-characters-given-read4-ii-call-multiple-times',
);
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'r4a',
      label: 'abc · read 1,3,1',
      value: { chunks: ['abc'], reads: [1, 3, 1] },
    },
    {
      id: 'r4b',
      label: 'abcd · read 3,2',
      value: { chunks: ['abcd'], reads: [3, 2] },
    },
    {
      id: 'r4c',
      label: 'abcde · read 3,3',
      value: { chunks: ['abcd', 'e'], reads: [3, 3] },
      hint: 'Read(3) takes "abc" from the first read4 and keeps "d"; the next Read(3) drains "d", refills with "e", and stops when read4 returns 0 → [[3, "abc"], [2, "de"]]',
    },
  ] satisfies SampleInput<Read4Input>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as Read4State | undefined;
    return s?.done
      ? {
          ok: true,
          label: `[${s.outs.map(([count, text]) => `[${count}, "${text}"]`).join(', ')}]`,
        }
      : { ok: false, label: 'incomplete' };
  },
};
