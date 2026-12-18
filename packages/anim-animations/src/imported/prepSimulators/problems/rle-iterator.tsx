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

interface RleInput {
  encoding: number[];
  calls: number[];
}

interface RleState {
  enc: number[];
  idx: number;
  op: string;
  n: number;
  result: number | null;
  results: number[];
  done: boolean;
}

function record({ encoding, calls }: RleInput): Frame<RleState>[] {
  const enc = [...encoding];
  let idx = 0;
  const results: number[] = [];

  const { emit, frames } = createPrepRecorder<RleState>(() => ({
    enc: enc.slice(),
    idx,
    op: '',
    n: 0,
    result: null,
    results: results.slice(),
    done: false,
  }));

  const pairs: string[] = [];
  for (let i = 0; i + 1 < encoding.length; i += 2)
    pairs.push(`${encoding[i]!} × ${encoding[i + 1]!}`);
  emit(
    'INIT',
    `${pairs.length} pairs`,
    `RLE Iterator: [${encoding.join(',')}] is the pairs ${pairs.join(', ')} (count × value). next(n) spends whole pairs while n exceeds their count, then subtracts the rest from the covering pair and returns its value; if the pairs run out first it returns -1.`,
    {},
  );

  for (const n of calls) {
    let remaining = n;
    let result = -1;
    while (idx < enc.length) {
      if (enc[idx]! >= remaining) {
        const before = enc[idx]!;
        enc[idx]! -= remaining;
        result = enc[idx + 1]!;
        emit(
          'BITE',
          `next(${n}) → ${result}`,
          `next(${n}): pair ${before} × ${result} covers the ${remaining} still owed, leaving count ${enc[idx]!} under idx=${idx} → return ${result}.`,
          { op: `next(${n})`, n, result, enc: enc.slice(), idx },
          'good',
        );
        remaining = 0;
        break;
      }
      const spent = enc[idx]!;
      emit(
        'SPEND',
        `idx ${idx}→${idx + 2}`,
        `next(${n}): ${remaining} owed > ${spent}, so spend the whole pair ${spent} × ${enc[idx + 1]!} and move idx to ${idx + 2} (${remaining - spent} still owed).`,
        { op: `next(${n})`, n, enc: enc.slice(), idx: idx + 2 },
      );
      remaining -= spent;
      idx += 2;
    }
    results.push(result);
    if (remaining > 0) {
      emit(
        'EOF',
        '-1',
        `next(${n}): the pairs ran out with ${remaining} still owed → return -1; idx stays past the end, so every later call also returns -1.`,
        { op: `next(${n})`, n, result: -1, enc: enc.slice(), idx },
        'bad',
      );
    }
  }

  emit(
    'DONE',
    `[${results.join(', ')}]`,
    `next(${calls.join('), next(')}) return [${results.join(', ')}].`,
    { op: 'done', done: true },
    'good',
  );
  return frames;
}

function View({ frame, previousFrame }: PluginViewProps<RleState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const prev = previousFrame?.state;

  const isEof = s.result === -1;
  const isSpend = frame.move.type === 'SPEND';
  const step = s.done ? 3 : isEof ? 2 : isSpend ? 1 : 0;
  const tone = isEof ? 'bad' : s.result !== null || s.done ? 'good' : 'now';

  const pairTokens: TokenSpec[] = [];
  for (let i = 0; i + 1 < s.enc.length; i += 2) {
    const count = s.enc[i]!;
    const val = s.enc[i + 1]!;
    const prevCount = prev?.enc[i] ?? count;
    const isCursor = i === s.idx;
    const isDrained = i < s.idx || count === 0;
    pairTokens.push({
      id: `pair-${i}`,
      text: `${count} × ${val}`,
      idx: i,
      sub: isCursor
        ? prevCount !== count
          ? `idx=${i} (${prevCount}→${count})`
          : `← idx=${i}`
        : i < s.idx
          ? 'spent'
          : `enc[${i}..${i + 1}]`,
      state:
        isCursor && s.result !== null && s.result >= 0
          ? 'hit'
          : isCursor
            ? 'active'
            : isDrained
              ? 'visited'
              : 'stored',
    });
  }

  const outItems: OutputItem[] = s.results.map((r, i) => ({
    text: String(r),
    fresh: i === s.results.length - 1 && prev?.results.length !== s.results.length,
    tag: r < 0 ? 'EOF' : undefined,
  }));

  return (
    <ArrayCanvas
      className="hk-board dk-board"
      steps={dkSteps(
        'while n > enc[idx]: n -= enc[idx], idx += 2',
        'if idx >= len: return -1 (exhausted)',
        'enc[idx] -= n in place (no decompression)',
        'return enc[idx + 1]',
      )}
      step={step}
      story={frame.move.caption}
      meta={dkMeta([
        { k: 'cursor idx', v: s.idx, tone: 'now' },
        { k: 'pairs', v: s.enc.length / 2, tone: 'mem' },
        ...(s.result !== null
          ? [
              {
                k: 'return',
                v: s.result,
                tone: (s.result >= 0 ? 'good' : 'bad') as 'good' | 'bad',
              },
            ]
          : []),
      ])}
    >
      <div className="hk-split">
        <OpBanner
          badge={
            s.done
              ? 'DONE'
              : isEof
                ? 'EXHAUSTED'
                : isSpend
                  ? 'SKIP RUN'
                  : s.op
                    ? 'BITE RUN'
                    : 'INIT'
          }
          sig={
            s.op ? `${s.op}${s.result !== null ? ` → ${s.result}` : ''}` : 'RLEIterator(encoding)'
          }
          tone={tone}
          pills={[
            { label: 'cursor idx', value: s.idx, tone: 'now' },
            ...(s.n > 0 ? [{ label: 'demand n', value: s.n, tone: 'look' as const }] : []),
            ...(s.result !== null
              ? [
                  {
                    label: 'return',
                    value: s.result,
                    tone: (s.result >= 0 ? 'good' : 'bad') as 'good' | 'bad',
                  },
                ]
              : []),
          ]}
        />

        <Pane
          label="Compressed Run-Length Pairs — (count × value) at enc[2k, 2k+1]"
          tag={s.idx >= s.enc.length ? 'idx past end (EOF)' : `active pair @ idx=${s.idx}`}
          tagTone={isEof ? 'bad' : 'now'}
        >
          <TokenRow tokens={pairTokens} />
        </Pane>

        <OutputPill
          label="next(n) Return Stream"
          items={outItems}
          tone={isEof ? 'bad' : 'good'}
          emptyText="no next(n) calls yet"
        />
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<RleState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="n" v={s.n || '—'} />
      <VizStatRow k="result" v={s.result ?? '—'} />
      <VizStatRow k="idx" v={s.idx} />
    </VizInspector>
  );
}

export const manifestId = 'prep-design-rle-iterator';
export const title = 'RLE Iterator';

const practiceQuiz: QuizQuestion[] = designPracticeQuiz('rle-iterator');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'rle1',
      label: '[3,0,2,2,1,1] · next 4,2',
      value: { encoding: [3, 0, 2, 2, 1, 1], calls: [4, 2] },
    },
    {
      id: 'rle2',
      label: '[3,8,0,9,2,5] · next 2,1,1',
      value: { encoding: [3, 8, 0, 9, 2, 5], calls: [2, 1, 1] },
      hint: 'The stream is 8,8,8,5,5 (the 0 × 9 pair is empty): next(2) → 8, next(1) takes the last 8, next(1) skips both drained pairs and takes a 5 → [8, 8, 5]',
    },
    {
      id: 'rle3',
      label: '[2,7,0,4,1,3] · next 1,3,1',
      value: { encoding: [2, 7, 0, 4, 1, 3], calls: [1, 3, 1] },
      hint: 'The stream is 7,7,3: next(1) → 7; next(3) finds only 7 and 3 left, consumes both and returns -1; the drained stream then gives next(1) → -1 → [7, -1, -1]',
    },
  ] satisfies SampleInput<RleInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as RleState | undefined;
    return s?.done
      ? { ok: true, label: `[${s.results.join(', ')}]` }
      : { ok: false, label: 'incomplete' };
  },
};
