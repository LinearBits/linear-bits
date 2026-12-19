import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface FileEntry {
  path: string;
  size: number;
  isDir: boolean;
}

interface FindLargeInput {
  /** Flat entry list in any order; entry 0 is the root directory. */
  entries: FileEntry[];
}

interface FindLargeState {
  entries: FileEntry[];
  idx: number | null;
  limit: number;
  matches: string[];
  activePath: string | null;
  done: boolean;
}

const LIMIT = 5 * 1024 * 1024;

function formatBytes(bytes: number): string {
  return bytes.toLocaleString('en-US');
}

/** Short size chip; sizes within 1 MiB of the limit are shown in exact bytes. */
function formatSize(bytes: number): string {
  if (Math.abs(bytes - LIMIT) < 1024 * 1024) return `${formatBytes(bytes)} B`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)}M`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)}K`;
  return `${bytes}B`;
}

/** filepath.Walk order: depth-first, each directory's entries in lexical name order. */
function walkOrder(a: FileEntry, b: FileEntry): number {
  const left = a.path.split('/');
  const right = b.path.split('/');
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    if (left[i] !== right[i]) return left[i]! < right[i]! ? -1 : 1;
  }
  return left.length - right.length;
}

function record({ entries: input }: FindLargeInput): Frame<FindLargeState>[] {
  const entries = input.slice().sort(walkOrder);
  const matches: string[] = [];

  const { emit, frames } = createPrepRecorder<FindLargeState>(() => ({
    entries,
    idx: null,
    limit: LIMIT,
    matches: matches.slice(),
    activePath: null,
    done: false,
  }));

  emit(
    'INIT',
    'limit=5 MiB',
    'Skip directories, keep a file only when it is strictly over 5 MiB, then sort the paths.',
    {},
  );

  for (let idx = 0; idx < entries.length; idx++) {
    const e = entries[idx]!;
    if (e.isDir) {
      emit(
        'SKIP_DIR',
        e.path,
        `Visit "${e.path}" — a directory, so return nil without weighing it; Walk then visits its entries in name order.`,
        { idx, activePath: e.path },
      );
      continue;
    }
    if (e.size > LIMIT) {
      matches.push(e.path);
      emit(
        'MATCH',
        formatSize(e.size),
        `File "${e.path}" is ${formatBytes(e.size)} bytes > ${formatBytes(LIMIT)} — append its path to matches.`,
        { idx, activePath: e.path, matches: matches.slice() },
        'good',
      );
    } else {
      emit(
        'SKIP',
        formatSize(e.size),
        e.size === LIMIT
          ? `File "${e.path}" is exactly ${formatBytes(LIMIT)} bytes — 5 MiB is not larger than 5 MiB, skip.`
          : `File "${e.path}" is ${formatBytes(e.size)} bytes ≤ ${formatBytes(LIMIT)} — skip.`,
        { idx, activePath: e.path },
      );
    }
  }

  matches.sort();
  emit(
    'DONE',
    `${matches.length} matches`,
    `Walk complete. sort.Strings(matches) returns ${matches.length} path(s) larger than 5 MiB: [${matches.join(', ')}].`,
    { matches: matches.slice(), done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<FindLargeState>) {
  const s = frame.state;
  const matchSet = new Set(s.matches);
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        limit = 5M ({s.limit.toLocaleString()} bytes)
      </div>
      <div className="space-y-0.5">
        {s.entries.map((e, i) => (
          <div
            key={e.path}
            className={cn(
              'flex justify-between rounded px-2 py-0.5 font-mono',
              vizText.sm,
              s.idx === i
                ? 'bg-accentbg text-accent'
                : matchSet.has(e.path)
                  ? 'text-good'
                  : 'text-ink',
            )}
          >
            <span>
              {e.isDir ? '📁' : '📄'} {e.path}
            </span>
            {!e.isDir && <span>{formatSize(e.size)}</span>}
          </div>
        ))}
      </div>
      {s.matches.length > 0 && (
        <div className={cn('mt-2 font-mono text-good', vizText.sm)}>
          matches: [{s.matches.join(', ')}]
        </div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<FindLargeState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const e = s.idx !== null ? s.entries[s.idx]! : null;
  return (
    <VizInspector>
      <VizStatRow k="idx" v={s.idx ?? '—'} />
      <VizStatRow k="path" v={s.activePath ?? '—'} />
      <VizStatRow k="size" v={e && !e.isDir ? formatSize(e.size) : '—'} />
      <VizStatRow k="matches" v={s.matches.length} />
    </VizInspector>
  );
}

export const manifestId = 'prep-streams-io-find-files-size-larger-than-5m';
export const title = 'Find files size larger than 5M';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt:
      'root is a directory, small.txt is 1 KiB, big.bin is 6 MiB, medium.dat is 3 MiB, and huge.zip is 10 MiB. Which paths are kept?',
    choices: [
      {
        label: 'root/big.bin, root/huge.zip; directories and files <= 5 MiB are omitted',
        correct: true,
      },
      { label: 'root as well. A directory is a match when the walk enters it' },
      { label: 'root/medium.dat as well. 3 MiB is over the limit' },
      { label: 'Only root/huge.zip. Only the largest file is kept' },
    ],
    explain: '6 MiB and 10 MiB are over 5 MiB. 1 KiB and 3 MiB are not, and root is a directory.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'medium.dat is 3 MiB and huge.zip is 10 MiB. big.bin is already kept. What is next?',
    choices: [
      { label: 'Skip medium.dat and append root/huge.zip. big.bin stays first', correct: true },
      { label: 'Append medium.dat. 3 MiB is close enough to 5 MiB' },
      { label: 'Put huge.zip first. The largest file sorts to the front' },
      { label: 'Stop after big.bin. One match is enough' },
    ],
    explain:
      'medium.dat is under the limit. huge.zip is over it, and big.bin already sorts before huge.zip.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'big.bin has just been kept, and medium.dat has not been weighed. What is in the list?',
    choices: [
      { label: 'Only root/big.bin. root was skipped because it is a directory', correct: true },
      { label: 'root is listed. Entering a directory records its path' },
      { label: 'huge.zip is already listed. Later files are collected first' },
      { label: 'The list is empty. A file is recorded only after the walk ends' },
    ],
    explain: 'The directory was skipped, small.txt was under the limit, and big.bin was appended.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt:
      'exact.bin is 5,242,880 bytes, logs is a directory, app.log is 5,242,881 bytes, old.log is 5,200,000 bytes, and video.mp4 is 7 MiB. What is returned?',
    choices: [
      { label: 'root/logs/app.log, root/video.mp4. exact.bin and old.log stay out', correct: true },
      { label: 'root/exact.bin as well. A file equal to 5 MiB qualifies' },
      { label: 'Only root/video.mp4. A directory named logs is not descended into' },
      { label: 'root/logs/old.log as well. 5,200,000 bytes is over 5 MiB' },
    ],
    explain:
      'The test is strictly greater than 5,242,880. app.log is one byte over, and the walk still enters logs.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'Every entry is visited once, and the kept paths are sorted. What is the cost?',
    choices: [
      { label: 'O(entries log entries) time and O(entries) space', correct: true },
      { label: 'O(entries) time and O(1) space — no sorting or stored path list' },
      { label: 'O(entries) time and O(entries) space — paths kept without sorting' },
      { label: 'O(entries²) time and O(entries) space — every pair of files is compared' },
    ],
    explain: 'The walk is linear in the entries, and sorting the kept paths adds the log factor.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'ff1',
      label: 'mixed sizes',
      value: {
        entries: [
          { path: 'root', size: 0, isDir: true },
          { path: 'root/small.txt', size: 1024, isDir: false },
          { path: 'root/big.bin', size: 6 * 1024 * 1024, isDir: false },
          { path: 'root/medium.dat', size: 3 * 1024 * 1024, isDir: false },
          { path: 'root/huge.zip', size: 10 * 1024 * 1024, isDir: false },
        ],
      },
    },
    {
      id: 'ff2',
      label: 'none over 5M',
      value: {
        entries: [
          { path: 'root', size: 0, isDir: true },
          { path: 'root/a.txt', size: 100, isDir: false },
          { path: 'root/b.txt', size: 200, isDir: false },
        ],
      },
    },
    {
      id: 'ff3',
      label: 'nested dir + 5 MiB boundary',
      hint: 'Expect [root/logs/app.log, root/video.mp4]: the walk must descend into logs/, where app.log is one byte over 5 MiB; exact.bin is exactly 5,242,880 bytes (not larger) and old.log is 5,200,000 bytes (under 5 MiB).',
      value: {
        entries: [
          { path: 'root', size: 0, isDir: true },
          { path: 'root/exact.bin', size: 5 * 1024 * 1024, isDir: false },
          { path: 'root/logs', size: 0, isDir: true },
          { path: 'root/logs/app.log', size: 5 * 1024 * 1024 + 1, isDir: false },
          { path: 'root/logs/old.log', size: 5_200_000, isDir: false },
          { path: 'root/video.mp4', size: 7 * 1024 * 1024, isDir: false },
        ],
      },
    },
  ] satisfies SampleInput<FindLargeInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as FindLargeState | undefined;
    return s?.done
      ? { ok: true, label: `[${s.matches.join(', ')}]` }
      : { ok: false, label: 'incomplete' };
  },
};
