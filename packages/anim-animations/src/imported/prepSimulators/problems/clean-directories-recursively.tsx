import type { ReactNode } from 'react';
import { createPrepRecorder } from '@linear-anim/runtime';
import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface DirNode {
  name: string;
  children: DirNode[];
  files: string[];
}

interface CleanDirsInput {
  root: DirNode;
}

interface CleanDirsState {
  tree: DirNode;
  path: string[];
  activeDir: string | null;
  removed: string[];
  remaining: number;
  done: boolean;
}

function countEntries(node: DirNode): number {
  return node.files.length + node.children.length;
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** What the judge prints: surviving paths under root, sorted by name, directories with a trailing slash. */
function survivingListing(node: DirNode, base: string, removed: Set<string>): string[] {
  const entries = [
    ...node.files.map((name) => ({ name, dir: null as DirNode | null })),
    ...node.children.map((child) => ({ name: child.name, dir: child as DirNode | null })),
  ].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const out: string[] = [];
  for (const entry of entries) {
    const path = `${base}/${entry.name}`;
    if (!entry.dir) {
      out.push(path);
    } else if (!removed.has(path)) {
      out.push(`${path}/`, ...survivingListing(entry.dir, path, removed));
    }
  }
  return out;
}

function record({ root }: CleanDirsInput): Frame<CleanDirsState>[] {
  const removed: string[] = [];

  const { emit, frames } = createPrepRecorder<CleanDirsState>(() => ({
    tree: root,
    path: [],
    activeDir: null,
    removed: removed.slice(),
    remaining: countEntries(root),
    done: false,
  }));

  /** Returns true when the directory was removed. */
  const walk = (node: DirNode, path: string[]): boolean => {
    const fullPath = path.join('/');
    const subdirs = node.children.map((child) => child.name);
    emit(
      'READ',
      `ReadDir ${fullPath}`,
      subdirs.length
        ? `\`os.ReadDir("${fullPath}")\`: ${plural(node.files.length, 'file', 'files')} and ${plural(subdirs.length, 'subdirectory', 'subdirectories')} (${subdirs.join(', ')}). Recurse into ${subdirs.length === 1 ? 'it' : 'each'} before judging "${fullPath}".`
        : `\`os.ReadDir("${fullPath}")\`: ${plural(node.files.length, 'file', 'files')} and no subdirectories, so there is nothing to recurse into.`,
      { path: [...path], activeDir: fullPath, remaining: countEntries(node) },
    );

    let survivors = 0;
    for (const child of node.children) {
      if (!walk(child, [...path, child.name])) survivors++;
    }

    const gone = node.children.length - survivors;
    const remaining = node.files.length + survivors;
    const found =
      remaining === 0
        ? 'finds no entries'
        : `finds ${plural(node.files.length, 'file', 'files')} and ${plural(survivors, 'surviving subdirectory', 'surviving subdirectories')}`;
    emit(
      'CHECK',
      `${plural(remaining, 'entry', 'entries')} left`,
      `Back in "${fullPath}", \`os.ReadDir\` runs again and ${found}${gone ? ` — ${plural(gone, 'subdirectory was', 'subdirectories were')} just removed below` : ''}. ${remaining === 0 ? 'It is empty, so it is removed.' : 'It stays.'}`,
      { path: [...path], activeDir: fullPath, remaining },
    );

    if (remaining === 0) {
      removed.push(fullPath);
      emit(
        'REMOVE',
        `Remove ${fullPath}`,
        `\`len(remaining) == 0\`, so \`os.Remove("${fullPath}")\` deletes the now-empty directory${path.length === 1 ? ' — the root follows the same rule as every other directory' : ''}.`,
        { path: [...path], activeDir: fullPath, remaining: 0 },
        'good',
      );
      return true;
    }
    return false;
  };

  emit(
    'INIT',
    'depth-first walk',
    'Clean every subdirectory first, then read the directory again. Remove it when no entries remain. Files stay, and the root follows the same rule.',
    { path: [root.name], activeDir: root.name },
  );

  walk(root, [root.name]);

  const removedSet = new Set(removed);
  const left = removedSet.has(root.name) ? [] : survivingListing(root, root.name, removedSet);
  emit(
    'DONE',
    `${removed.length} removed`,
    `Walk complete: removed ${plural(removed.length, 'directory', 'directories')}${removed.length ? ` (${removed.join(', ')})` : ''}. ${left.length ? `Left under root: ${left.join(', ')}.` : 'Nothing is left — the root itself was removed.'}`,
    { removed: removed.slice(), done: true },
    'good',
  );
  return frames;
}

function renderTree(
  node: DirNode,
  path: string[],
  active: string | null,
  removed: Set<string>,
  depth = 0,
): ReactNode {
  const full = path.join('/');
  const isRemoved = removed.has(full);
  const isActive = active === full;
  return (
    <div key={full} style={{ marginLeft: depth * 12 }}>
      <span
        className={cn(
          'font-mono',
          vizText.sm,
          isActive ? 'text-accent' : isRemoved ? 'text-ink3 line-through' : 'text-ink',
        )}
      >
        📁 {node.name}
        {node.files.length > 0 && ` (${node.files.length} file${node.files.length > 1 ? 's' : ''})`}
      </span>
      {node.files.map((f) => (
        <div key={f} style={{ marginLeft: 12 }} className={cn('font-mono text-ink3', vizText.sm)}>
          📄 {f}
        </div>
      ))}
      {node.children.map((c) => renderTree(c, [...path, c.name], active, removed, depth + 1))}
    </div>
  );
}

function View({ frame }: PluginViewProps<CleanDirsState>) {
  const s = frame.state;
  const removedSet = new Set(s.removed);
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        active = <span className="font-mono text-ink">{s.activeDir ?? '—'}</span>
        {' · '}remaining entries = <span className="font-mono text-ink">{s.remaining}</span>
      </div>
      {renderTree(s.tree, [s.tree.name], s.activeDir, removedSet)}
      {s.removed.length > 0 && (
        <div className={cn('mt-2 font-mono text-good', vizText.sm)}>
          removed: [{s.removed.join(', ')}]
        </div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<CleanDirsState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="active dir" v={s.activeDir ?? '—'} />
      <VizStatRow k="remaining" v={s.remaining} />
      <VizStatRow k="removed count" v={s.removed.length} />
      <VizStatRow k="last removed" v={s.removed[s.removed.length - 1]! ?? '—'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-streams-io-clean-directories-recursively';
export const title = 'Clean directories recursively';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'root holds x.txt and an empty directory named empty. What is left?',
    choices: [
      { label: 'root/x.txt. root/empty is removed', correct: true },
      { label: 'Nothing. The empty child makes the whole tree empty' },
      { label: 'root/empty. Only files are deleted' },
      { label: 'Nothing. x.txt is deleted with the empty directory' },
    ],
    explain: 'empty has nothing in it, so it is removed. root still has x.txt, so root stays.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'root holds x.txt and empty. The first read of root is done. What happens next?',
    choices: [
      { label: 'Read root/empty and remove it, because it has no entries', correct: true },
      { label: 'Remove root before opening empty' },
      { label: 'Delete x.txt, then remove root' },
      { label: 'Stop. A directory that holds a file is left untouched, children included' },
    ],
    explain:
      'The walk enters every subdirectory before deciding whether the current directory is empty.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'root holds a/b, both empty, and keep, which holds data.txt. What is removed?',
    choices: [
      { label: 'root/a/b and then root/a. keep stays because of data.txt', correct: true },
      { label: 'Only root/a/b. A parent is never removed' },
      { label: 'root/a/b, root/a, and root/keep. A text file does not count' },
      { label: 'Nothing. The tree has a file somewhere' },
    ],
    explain: 'b is empty, so it goes, and then a is empty too. keep still has data.txt.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt:
      'cache holds .keep, and tmp holds an empty directory old. A listing skips dotfiles. What is missed?',
    choices: [
      {
        label: '.keep is a real entry, so cache stays. Only tmp/old and tmp are removed',
        correct: true,
      },
      { label: 'Nothing. cache is empty and should be removed' },
      { label: 'tmp/old stays, because names that start with a dot are the only entries' },
      { label: 'root is removed, because both children can be emptied' },
    ],
    explain: 'A dotfile is a file. cache is not empty, so it stays, and so does root.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'Each directory is read a constant number of times, and the surviving names are ordered. What is the cost?',
    choices: [
      { label: 'O(entries log entries) time and O(entries) space', correct: true },
      { label: 'O(entries) time and O(1) space — only the current path is stored' },
      { label: 'Quadratic time — every directory is revisited for each file' },
      { label: 'O(entries log entries) time and O(1) space — files are deleted in place' },
    ],
    explain:
      'The walk stores the directories it has entered. Ordering the names adds the log factor.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'cd1',
      label: 'nested empty dirs',
      value: {
        root: {
          name: 'root',
          files: [],
          children: [
            { name: 'a', files: [], children: [{ name: 'b', files: [], children: [] }] },
            { name: 'keep', files: ['data.txt'], children: [] },
          ],
        },
      },
    },
    {
      id: 'cd2',
      label: 'single empty leaf',
      value: {
        root: {
          name: 'root',
          files: ['x.txt'],
          children: [{ name: 'empty', files: [], children: [] }],
        },
      },
    },
    {
      id: 'cd3',
      label: 'hidden file keeps a directory',
      value: {
        root: {
          name: 'root',
          files: [],
          children: [
            { name: 'cache', files: ['.keep'], children: [] },
            { name: 'tmp', files: [], children: [{ name: 'old', files: [], children: [] }] },
          ],
        },
      },
      hint: '["root/cache/", "root/cache/.keep"]: tmp/old and then tmp are removed, but .keep is a real entry, so cache and root survive — a listing that skips dotfiles would try to remove a non-empty cache and fail.',
    },
    {
      id: 'cd4',
      label: 'everything empties, root included',
      value: {
        root: {
          name: 'root',
          files: [],
          children: [
            { name: 'a', files: [], children: [{ name: 'b', files: [], children: [] }] },
            { name: 'c', files: [], children: [] },
          ],
        },
      },
      hint: '[]: b goes, which empties a; c is empty too; with both children gone root is empty and is removed as well, so nothing is left to list.',
    },
  ] satisfies SampleInput<CleanDirsInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as CleanDirsState | undefined;
    if (!s?.done) return { ok: false, label: 'incomplete' };
    const removed = new Set(s.removed);
    const left = removed.has(s.tree.name) ? [] : survivingListing(s.tree, s.tree.name, removed);
    return { ok: true, label: JSON.stringify(left) };
  },
};
