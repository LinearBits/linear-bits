import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { cn } from '@linear-anim/runtime';
import {
  VizStatRow,
  RailResult,
  VizInspector,
  VizEmpty,
  VizStage,
  vizText,
} from '@linear-anim/runtime';

interface SimplifyPathInput {
  path: string;
}

interface SimplifyPathState {
  path: string;
  parts: string[]; // path split on '/'
  pi: number | null; // current part index being processed
  part: string | null; // current part text
  stack: string[]; // directory names accumulated so far
  popped: string | null; // directory just removed by '..'
  action: 'skip' | 'pop' | 'push' | 'noop' | null;
  result: string | null; // canonical path, set on DONE
  done: boolean;
}

function canonical(stack: string[]): string {
  return '/' + stack.join('/');
}

function record({ path }: SimplifyPathInput): Frame<SimplifyPathState>[] {
  const parts = path.split('/');
  const stack: string[] = [];

  const { emit, frames } = createPrepRecorder<SimplifyPathState>(() => ({
    path,
    parts,
    pi: null,
    part: null,
    stack: stack.slice(),
    popped: null,
    action: null,
    result: null,
    done: false,
  }));

  emit(
    'INIT',
    `split → ${parts.length} parts`,
    `Simplify Path: turn "${path}" into its canonical Unix form. Split on "/" into ${parts.length} parts, then process each with a stack — "" and "." are skipped, ".." pops the last directory, anything else is pushed.`,
    {},
  );

  for (let pi = 0; pi < parts.length; pi++) {
    const part = parts[pi]!;
    if (part === '' || part === '.') {
      emit(
        'SKIP',
        part === '' ? 'empty' : '"."',
        `Part ${pi} is ${part === '' ? 'empty (from a slash)' : '"." (current directory)'}, which carries no meaning — skip it and leave the stack unchanged.`,
        { pi, part, action: 'skip' },
      );
      continue;
    }
    if (part === '..') {
      if (stack.length > 0) {
        const popped = stack.pop()!;
        emit(
          'POP',
          `pop "${popped}"`,
          `Part ${pi} is ".." (parent directory), so go up one level by popping "${popped}" off the stack.`,
          { pi, part, popped, action: 'pop', stack: stack.slice() },
        );
      } else {
        emit(
          'POP',
          'stack empty',
          `Part ${pi} is ".." but the stack is already empty — we are at the root, so ".." has no effect.`,
          { pi, part, action: 'noop' },
        );
      }
      continue;
    }
    stack.push(part!);
    emit(
      'PUSH',
      `push "${part}"`,
      `Part ${pi} is a real directory name "${part}", so descend into it by pushing it onto the stack.`,
      { pi, part, action: 'push', stack: stack.slice() },
    );
  }

  const result = canonical(stack);
  emit(
    'DONE',
    result,
    `All parts processed. Join the stack with "/" and prepend a leading "/" to get the canonical path "${result}".`,
    { result, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<SimplifyPathState>) {
  const s = frame.state;
  // The split parts: an empty part (from "//" or an edge slash) reads as "" rather than vanishing.
  const partCells = s.parts.map((p) => (p === '' ? '""' : p));
  const partPointers: ArrayPointer[] =
    s.pi !== null ? [{ i: s.pi, label: 'part', tone: 'accent', place: 'above' }] : [];
  // Skipped parts ("" and ".") fade once read; the part being read is lit.
  const readTo = s.done ? s.parts.length - 1 : s.pi;
  const partTone = (i: number) => {
    if (readTo === null || i > readTo) return '';
    const p = s.parts[i]!;
    if (p === '' || p === '.') return 'dead';
    return i === s.pi ? 'match' : '';
  };

  // The stack, bottom → top. A popped name stays one frame, dimmed, so it visibly leaves;
  // an empty stack holds a dim ∅ so the board keeps its size.
  const cells = s.popped !== null ? [...s.stack, s.popped] : s.stack;
  const empty = cells.length === 0;
  const top = s.stack.length - 1;
  const pointers: ArrayPointer[] =
    top >= 0 && !s.done ? [{ i: top, label: 'top', tone: 'accent', place: 'above' }] : [];
  const tone = (i: number) => {
    if (empty || (s.popped !== null && i === cells.length - 1)) return 'dead';
    if (s.done) return 'found';
    if (s.action === 'push' && i === top) return 'match';
    return '';
  };
  const rowLabel = cn('text-right font-mono', vizText.xs, 'text-ink3');
  return (
    <VizStage
      rail={
        <RailResult
          label="canonical"
          value={s.result ?? canonical(s.stack)}
          tone={s.done ? 'good' : 'accent'}
        />
      }
    >
      <div className={cn(vizText.sm, 'text-ink3')}>
        path = <span className="font-mono text-ink">{s.path}</span>
      </div>
      <div className="grid items-center gap-x-3" style={{ gridTemplateColumns: 'auto auto' }}>
        <span className={rowLabel}>parts</span>
        <ArrayRow
          values={partCells}
          cellTone={partTone}
          pointers={partPointers}
          windowRange={null}
        />
        <span className={rowLabel}>stack</span>
        <ArrayRow
          values={empty ? ['∅'] : cells}
          cellTone={tone}
          pointers={pointers}
          windowRange={null}
          label={(i) => (empty ? '\u00a0' : i)}
        />
      </div>
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<SimplifyPathState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="part index" v={s.pi ?? '—'} />
      <VizStatRow k="part" v={s.part === null ? '—' : s.part === '' ? '""' : `"${s.part}"`} />
      <VizStatRow k="action" v={s.action ?? '—'} />
      <VizStatRow k="popped" v={s.popped === null ? '—' : `"${s.popped}"`} />
      <VizStatRow k="stack depth" v={s.stack.length} />
      <VizStatRow k="canonical" v={s.result ?? (s.done ? canonical(s.stack) : '…')} />
    </VizInspector>
  );
}

export const manifestId = 'prep-stacks-queues-simplify-path';
export const title = 'Simplify Path';










const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-stacks-queues-simplify-path');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'sp1', label: '"/a/./b/../../c/"', value: { path: '/a/./b/../../c/' } },
    { id: 'sp2', label: '"/home//foo/"', value: { path: '/home//foo/' } },
    {
      id: 'sp3',
      label: '"/../"',
      hint: 'Expected "/": ".." at the root has no directory to pop, so the stack stays empty and the answer is the root itself. Popping without checking for an empty stack crashes here.',
      value: { path: '/../' },
    },
    {
      id: 'sp4',
      label: '"/.../a/../b/"',
      hint: 'Expected "/.../b": only a part that is exactly ".." goes up, so "..." is an ordinary directory name and stays; the ".." after "a" pops "a".',
      value: { path: '/.../a/../b/' },
    },
  ] satisfies SampleInput<SimplifyPathInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as SimplifyPathState | undefined;
    return s?.result ? { ok: true, label: s.result } : { ok: false, label: 'no result' };
  },
};
