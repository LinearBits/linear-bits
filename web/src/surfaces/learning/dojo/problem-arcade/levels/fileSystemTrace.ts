import type { DesignLabStep } from './designLabLevels';

export type FileSystemOp =
  | { kind: 'mkdir'; path: string }
  | { kind: 'add'; path: string; content: string }
  | { kind: 'ls' | 'read'; path: string };

type Node = { kind: 'dir' } | { kind: 'file'; content: string };

function segments(path: string): string[] {
  return path.split('/').filter(Boolean);
}

function childPath(parent: string, name: string): string {
  return parent === '/' ? `/${name}` : `${parent}/${name}`;
}

function treeView(nodes: ReadonlyMap<string, Node>): string {
  return (
    [...nodes.entries()]
      .filter(([path]) => path !== '/')
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([path, node]) =>
        node.kind === 'dir' ? `${path}/` : `${path}=${JSON.stringify(node.content)}`,
      )
      .join('  ') || '/ (empty)'
  );
}

function listPath(nodes: ReadonlyMap<string, Node>, path: string): string[] {
  const node = nodes.get(path);
  if (node?.kind === 'file') return [segments(path).at(-1)!];
  const prefix = path === '/' ? '/' : `${path}/`;
  return [...nodes.keys()]
    .filter((candidate) => candidate.startsWith(prefix) && candidate !== path)
    .map((candidate) => candidate.slice(prefix.length))
    .filter((suffix) => suffix.length > 0 && !suffix.includes('/'))
    .sort();
}

export function fileSystemTrace(ops: readonly FileSystemOp[]): {
  steps: DesignLabStep[];
  results: (string | string[])[];
} {
  const nodes = new Map<string, Node>([['/', { kind: 'dir' }]]);
  const steps: DesignLabStep[] = [];
  const results: (string | string[])[] = [];

  const push = (
    op: FileSystemOp,
    cursor: string,
    prompt: string,
    right: string,
    wrong: string,
    feedback: string,
    mistake: string,
  ) => {
    const correct = steps.length % 2;
    steps.push({
      call: `${op.kind} ${op.path}${op.kind === 'add' ? ` += ${JSON.stringify(op.content)}` : ''}`,
      prompt,
      state: [
        { label: 'Path cabinet', value: treeView(nodes) },
        { label: 'Current compartment', value: cursor },
        { label: 'Target path', value: op.path },
      ],
      choices: correct === 0 ? [right, wrong] : [wrong, right],
      correct,
      feedback,
      mistake,
    });
  };

  for (const op of ops) {
    let cursor = '/';
    const parts = segments(op.path);
    for (const [index, part] of parts.entries()) {
      const nextPath = childPath(cursor, part);
      const isFileLeaf = op.kind === 'add' && index === parts.length - 1;
      const existing = nodes.get(nextPath);
      if (isFileLeaf) {
        if (existing?.kind === 'dir') throw new Error(`${nextPath} is a folder, not a file`);
        push(
          op,
          cursor,
          existing
            ? `The file ${nextPath} already exists. How does addContentToFile change it?`
            : `No file named ${part} exists here. What belongs at the final path segment?`,
          existing
            ? `Append ${JSON.stringify(op.content)} to ${nextPath}`
            : `Create file ${nextPath}`,
          existing ? `Replace ${nextPath} with only the new text` : `Create folder ${nextPath}`,
          existing
            ? `The same file now contains ${JSON.stringify(existing.content + op.content)}.`
            : `File ${nextPath} now holds ${JSON.stringify(op.content)}.`,
          existing
            ? 'This API appends; it never erases the earlier content.'
            : 'The final add path is a file leaf, not a folder.',
        );
        nodes.set(nextPath, { kind: 'file', content: (existing?.content ?? '') + op.content });
      } else if (existing) {
        push(
          op,
          cursor,
          `The next slash segment is ${part}. Where does the path walk go?`,
          `Open existing compartment ${nextPath}`,
          `Jump straight to ${op.path}`,
          `The walk enters ${nextPath} one segment at a time.`,
          'A path is traversed one slash segment at a time through the nested tree.',
        );
      } else if (op.kind === 'mkdir' || op.kind === 'add') {
        push(
          op,
          cursor,
          `Compartment ${nextPath} is missing. What does this write call create?`,
          `Create folder ${nextPath}`,
          `Create a file at ${nextPath}`,
          `Folder ${nextPath} is now nested under ${cursor}.`,
          'Only the final add path is a file; intermediate slash segments are folders.',
        );
        nodes.set(nextPath, { kind: 'dir' });
      } else {
        throw new Error(`${op.kind} cannot traverse missing ${nextPath}`);
      }
      cursor = nextPath;
    }
    if (op.kind === 'ls') {
      const listed = listPath(nodes, cursor);
      push(
        op,
        cursor,
        `What does ls(${op.path}) return here?`,
        JSON.stringify(listed),
        JSON.stringify(listed.length ? [] : [segments(cursor).at(-1) ?? 'root']),
        `Listing ${cursor} returns ${JSON.stringify(listed)}.`,
        'A directory lists its direct children in sorted order; a file lists its own name.',
      );
      results.push(listed);
    } else if (op.kind === 'read') {
      const node = nodes.get(cursor);
      if (node?.kind !== 'file') throw new Error(`read requires a file at ${cursor}`);
      push(
        op,
        cursor,
        `What exact content does readContentFromFile(${op.path}) return?`,
        JSON.stringify(node.content),
        JSON.stringify(node.content.slice(-Math.max(1, Math.floor(node.content.length / 2)))),
        `The file returns all ${node.content.length} stored characters.`,
        'Read the full file content, including text appended by earlier calls.',
      );
      results.push(node.content);
    }
  }
  return { steps, results };
}
