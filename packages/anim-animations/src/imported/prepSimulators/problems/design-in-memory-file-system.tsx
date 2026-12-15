import practiceQuiz from '@linearbits/course-design/problem-quizzes/design-in-memory-file-system' with { type: 'json' };
import {
  type QuizQuestion,
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import {
  VizStatRow,
  VizInspector,
  VizEmpty,
} from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import { OutputPill, type OutputItem, Pane } from './hash-family-kit';
import { OpBanner, dkMeta, dkSteps } from './design-family-kit';

type FsOp =
  | { kind: 'ls'; path: string }
  | { kind: 'mkdir'; path: string }
  | { kind: 'add'; path: string; content: string }
  | { kind: 'read'; path: string };

interface FsInput {
  ops: FsOp[];
}

interface FsNode {
  children: Record<string, FsNode>;
  content: string;
  isFile: boolean;
}

interface FsState {
  tree: FsNode;
  op: string;
  result: string;
  listing: string[];
  activePath: string[];
  created: boolean;
  /** Every ls/read return value so far, in call order — the transcript's output. */
  outputs: (string[] | string)[];
  done: boolean;
}

function emptyNode(): FsNode {
  return { children: {}, content: '', isFile: false };
}

function cloneNode(n: FsNode): FsNode {
  const children: Record<string, FsNode> = {};
  for (const [k, v] of Object.entries(n.children)) children[k]! = cloneNode(v);
  return { children, content: n.content, isFile: n.isFile };
}

function pathParts(path: string): string[] {
  if (path === '/') return [];
  return path
    .slice(1)
    .split('/')
    .filter((p) => p.length > 0);
}

function find(root: FsNode, path: string): FsNode | null {
  let cur = root;
  if (path === '/') return cur;
  for (const part of pathParts(path)) {
    const child = cur.children[part];
    if (!child) return null;
    cur = child;
  }
  return cur;
}

function ls(root: FsNode, path: string): string[] | null {
  const node = find(root, path);
  if (!node) return null;
  if (node.isFile) {
    const clean = path.endsWith('/') ? path.slice(0, -1) : path;
    const parts = clean.split('/');
    return [parts[parts.length - 1]!];
  }
  return Object.keys(node.children).sort();
}

function formatOutput(value: string[] | string): string {
  return Array.isArray(value)
    ? `[${value.map((name) => JSON.stringify(name)).join(', ')}]`
    : JSON.stringify(value);
}

function formatOutputs(values: readonly (string[] | string)[]): string {
  return `[${values.map(formatOutput).join(', ')}]`;
}

function countNodes(node: FsNode): number {
  let n = 1;
  for (const child of Object.values(node.children)) n += countNodes(child);
  return n;
}

type EmitFn = (
  type: string,
  note: string,
  caption: string,
  partial?: Partial<FsState>,
  tone?: 'good' | 'bad',
) => void;

function walkPath(
  root: FsNode,
  path: string,
  mutate: boolean,
  emit: EmitFn,
  opLabel: string,
  fileLeaf = false,
): FsNode | null {
  if (path === '/') {
    emit('WALK', '/', `At root /.`, { activePath: [], op: opLabel });
    return root;
  }

  let cur = root;
  const walked: string[] = [];
  const parts = pathParts(path);
  for (const part of parts) {
    walked.push(part);
    if (mutate) {
      if (!cur.children[part]) {
        cur.children[part] = emptyNode();
        const isLeafFile = fileLeaf && walked.length === parts.length;
        emit(
          'CREATE',
          part,
          `No "${part}" under /${walked.slice(0, -1).join('/') || ''} — create ${isLeafFile ? `the node for file "${part}"` : 'a directory node'}.`,
          { activePath: walked.slice(), created: true, op: opLabel },
          'good',
        );
      } else {
        emit('WALK', part, `Descend into "${part}" (already exists).`, {
          activePath: walked.slice(),
          created: false,
          op: opLabel,
        });
      }
      cur = cur.children[part]!;
    } else {
      const child = cur.children[part];
      if (!child) {
        emit(
          'MISS',
          part,
          `Path segment "${part}" not found — read stops here.`,
          { activePath: walked.slice(), created: false, op: opLabel },
          'bad',
        );
        return null;
      }
      emit('WALK', part, `Descend into "${part}".`, {
        activePath: walked.slice(),
        created: false,
        op: opLabel,
      });
      cur = child;
    }
  }
  return cur;
}

function record({ ops }: FsInput): Frame<FsState>[] {
  const root = emptyNode();
  const outputs: (string[] | string)[] = [];

  const { emit, frames } = createPrepRecorder<FsState>(() => ({
    tree: cloneNode(root),
    op: '',
    result: '',
    listing: [],
    activePath: [],
    created: false,
    outputs: outputs.map((value) => (Array.isArray(value) ? [...value] : value)),
    done: false,
  }));

  emit(
    'INIT',
    'root /',
    'Walk each path segment. A directory lists its child names in lexicographic order. A file lists only its own name, and appends add to its text.',
    { activePath: [] },
  );

  for (const o of ops) {
    if (o.kind === 'mkdir') {
      const label = `mkdir ${o.path}`;
      walkPath(root, o.path, true, emit, label);
      emit('MKDIR', o.path, `Mkdir("${o.path}"): ensureDir created any missing directory nodes.`, {
        op: label,
        activePath: pathParts(o.path),
        created: false,
      });
    } else if (o.kind === 'add') {
      const label = `add ${o.path}`;
      const node = walkPath(root, o.path, true, emit, label, true);
      if (node) {
        node.isFile = true;
        node.content += o.content;
        emit(
          'ADD',
          o.path,
          `AddContentToFile("${o.path}", "${o.content}"): append → "${node.content}".`,
          { op: label, result: node.content, activePath: pathParts(o.path), created: false },
        );
      }
    } else if (o.kind === 'read') {
      const label = `read ${o.path}`;
      const node = walkPath(root, o.path, false, emit, label);
      const content = node?.content ?? '';
      outputs.push(content);
      emit(
        'READ',
        content,
        `ReadContentFromFile("${o.path}"): return "${content}".`,
        { op: label, result: content, activePath: pathParts(o.path), created: false },
        'good',
      );
    } else {
      const label = `ls ${o.path}`;
      walkPath(root, o.path, false, emit, label);
      const listing = ls(root, o.path) ?? [];
      const onFile = find(root, o.path)?.isFile ?? false;
      outputs.push(listing);
      emit(
        'LS',
        listing.join(', ') || '[]',
        `Ls("${o.path}"): ${
          onFile
            ? `the path ends on a file, so return just its name ${formatOutput(listing)}`
            : listing.length
              ? `return the children sorted lexicographically, ${formatOutput(listing)}`
              : 'the directory is empty, so return []'
        }.`,
        {
          op: label,
          listing,
          result: listing.join(', '),
          activePath: pathParts(o.path),
          created: false,
        },
      );
    }
  }

  emit(
    'DONE',
    'done',
    `Done. The ls/read calls returned ${formatOutputs(outputs)}.`,
    { op: 'done', done: true, activePath: [] },
    'good',
  );
  return frames;
}

interface FlatEntry {
  fullPath: string;
  name: string;
  depth: number;
  isFile: boolean;
  content: string;
  childCount: number;
  active: boolean;
  onWalk: boolean;
}

function flattenFsTree(
  node: FsNode,
  activePath: string[],
  depth = 0,
  prefix = '',
  acc: FlatEntry[] = [],
): FlatEntry[] {
  const names = Object.keys(node.children).sort();
  for (const name of names) {
    const child = node.children[name]!;
    const fullPath = `${prefix}/${name}`;
    const active = activePath.length === depth + 1 && activePath[depth] === name;
    const onWalk = activePath.length > depth && activePath[depth] === name;
    acc.push({
      fullPath,
      name,
      depth,
      isFile: child.isFile,
      content: child.content,
      childCount: Object.keys(child.children).length,
      active,
      onWalk,
    });
    if (!child.isFile && Object.keys(child.children).length > 0) {
      flattenFsTree(child, activePath, depth + 1, fullPath, acc);
    }
  }
  return acc;
}

function View({ frame, previousFrame }: PluginViewProps<FsState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const prev = previousFrame?.state;

  const entries = flattenFsTree(s.tree, s.activePath);
  const cwd = s.activePath.length ? `/${s.activePath.join('/')}` : '/';
  const step = s.done ? 3 : s.op.startsWith('ls') || s.op.startsWith('read') ? 2 : s.created ? 1 : 0;

  const outItems: OutputItem[] = s.outputs.map((val, i) => ({
    text: formatOutput(val),
    fresh: i === s.outputs.length - 1 && prev?.outputs.length !== s.outputs.length,
  }));

  return (
    <ArrayCanvas
      className="hk-board dk-board"
      steps={dkSteps('split("/a/b") segments', 'walk / create trie node', 'sort dir keys or read file', 'return O(p + k log k)')}
      step={step}
      story={frame.move.caption}
      meta={dkMeta([
        { k: 'cwd', v: cwd, tone: s.created ? 'good' : 'now' },
        { k: 'nodes', v: countNodes(s.tree), tone: 'mem' },
        ...(s.result ? [{ k: 'result', v: `"${s.result}"`, tone: 'good' as const }] : []),
      ])}
    >
      <div className="hk-split">
        <OpBanner
          badge={s.done ? 'DONE' : s.created ? 'CREATE' : (s.op.split(' ')[0] || 'INIT').toUpperCase()}
          sig={s.op || 'FileSystem() — root /'}
          tone={s.created || s.done || s.result ? 'good' : 'now'}
          pills={[
            { label: 'walk', value: cwd, tone: s.created ? 'good' : 'now' },
            ...(s.listing.length > 0
              ? [{ label: 'ls', value: `[${s.listing.join(', ')}]`, tone: 'look' as const }]
              : []),
            ...(s.result && s.listing.length === 0
              ? [{ label: 'content', value: `"${s.result}"`, tone: 'good' as const }]
              : []),
          ]}
        />

        <Pane
          label="In-Memory Trie Hierarchy — Dir / File Nodes (Lexicographic Children)"
          tag={`${countNodes(s.tree)} trie nodes`}
          tagTone={s.created ? 'good' : 'mem'}
        >
          <div className="dk-tree-grid">
            <div
              className="dk-tree-node"
              data-tone={s.activePath.length === 0 ? 'now' : 'look'}
            >
              <span className="dk-pill__k">ROOT DIR</span>
              <strong>📁 /</strong>
              <span className="dk-pill__k">
                {Object.keys(s.tree.children).length} child(ren)
              </span>
            </div>
            {entries.map((e) => (
              <div
                key={e.fullPath}
                className="dk-tree-node"
                data-tone={
                  e.active
                    ? s.created
                      ? 'good'
                      : 'now'
                    : e.onWalk
                      ? 'look'
                      : 'mem'
                }
              >
                <span className="dk-pill__k">
                  {e.isFile ? 'FILE NODE' : `DIR depth=${e.depth + 1}`}
                </span>
                <strong>
                  {e.isFile ? `📄 ${e.fullPath}` : `📁 ${e.fullPath}/`}
                </strong>
                <span className="dk-pill__k">
                  {e.isFile ? `"${e.content}"` : `${e.childCount} child(ren)`}
                </span>
              </div>
            ))}
          </div>
        </Pane>

        <OutputPill
          label="ls() / readContentFromFile() Return Stream"
          items={outItems}
          tone="good"
          emptyText="no ls or read returns yet"
        />
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<FsState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="op" v={s.op || '—'} />
      <VizStatRow k="result" v={s.result || '—'} />
      <VizStatRow k="nodes" v={countNodes(s.tree)} />
      <VizStatRow k="path" v={s.activePath.length ? `/${s.activePath.join('/')}` : '/'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-design-design-in-memory-file-system';
export const title = 'Design In-Memory File System';

export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz as QuizQuestion[] },
  inputs: [
    {
      id: 'fs1',
      label: 'mkdir, add, ls, read',
      value: {
        ops: [
          { kind: 'mkdir', path: '/a/b' },
          { kind: 'add', path: '/a/b/c', content: 'hello' },
          { kind: 'add', path: '/a/b/c', content: ' world' },
          { kind: 'ls', path: '/a/b' },
          { kind: 'read', path: '/a/b/c' },
        ],
      },
    },
    {
      id: 'fs2',
      label: 'ls on a file whose folder has two entries',
      hint: 'Returns [["readme"]]. ls on a file path lists only that file’s name — not its folder’s entries ["img", "readme"], and not the file node’s own empty child list.',
      value: {
        ops: [
          { kind: 'mkdir', path: '/docs/img' },
          { kind: 'add', path: '/docs/readme', content: 'hi' },
          { kind: 'ls', path: '/docs/readme' },
        ],
      },
    },
    {
      id: 'fs3',
      label: 'empty root, then sorted root listing',
      hint: 'Returns [[], ["apple", "m", "zoo"], "x"]. A fresh root lists as an empty list, and the root’s entries come back sorted even though they were created as zoo, apple, m.',
      value: {
        ops: [
          { kind: 'ls', path: '/' },
          { kind: 'mkdir', path: '/zoo' },
          { kind: 'add', path: '/apple', content: 'x' },
          { kind: 'mkdir', path: '/m' },
          { kind: 'ls', path: '/' },
          { kind: 'read', path: '/apple' },
        ],
      },
    },
  ] satisfies SampleInput<FsInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as FsState | undefined;
    return s?.done
      ? { ok: true, label: formatOutputs(s.outputs) }
      : { ok: false, label: 'incomplete' };
  },
};
