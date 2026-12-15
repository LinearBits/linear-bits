import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { buildPythonProgram, buildPythonSuiteProgram } from './python';

function pythonAvailable(): boolean {
  try {
    execFileSync('python3', ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function runPython(source: string): string {
  return execFileSync('python3', ['-c', source], { encoding: 'utf8', timeout: 30_000 });
}

function buildAndRun(code: string, input: unknown, slug?: string): string {
  const built = buildPythonProgram(code, input, slug);
  expect(built.ok).toBe(true);
  if (!built.ok) throw new Error(built.error);
  return runPython(built.program.source).trim();
}

const LIST_NODE = [
  'class ListNode:',
  '    def __init__(self, val=0, next=None):',
  '        self.val = val',
  '        self.next = next',
].join('\n');

const REVERSE_LIST = [
  LIST_NODE,
  '',
  'def reverse_list(head):',
  '    prev = None',
  '    while head:',
  '        head.next, prev, head = prev, head, head.next',
  '    return prev',
  '',
].join('\n');

// Runs the assembled programs with a real CPython when one is installed; skipped
// otherwise so CI without python3 stays green. Expected strings are exactly what
// the Go harness's json.Marshal emits for the same structures (same key names),
// which is what the judge oracle compares against.
describe.skipIf(!pythonAvailable())('python harness serialization end-to-end', () => {
  it('prints a returned ListNode chain as Go-marshaled JSON', () => {
    expect(buildAndRun(REVERSE_LIST, { values: [1, 2, 3] })).toBe(
      '{"Val":3,"Next":{"Val":2,"Next":{"Val":1,"Next":null}}}',
    );
  });

  it('prints a returned TreeNode as Go-marshaled JSON', () => {
    const code = [
      'class TreeNode:',
      '    def __init__(self, val=0, left=None, right=None):',
      '        self.val = val',
      '        self.left = left',
      '        self.right = right',
      '',
      'def same_tree(root):',
      '    return root',
      '',
    ].join('\n');
    expect(buildAndRun(code, { tree: [1, 2, 3] })).toBe(
      '{"Val":1,"Left":{"Val":2,"Left":null,"Right":null},"Right":{"Val":3,"Left":null,"Right":null}}',
    );
  });

  it('decodes bytes results to UTF-8 strings instead of printing reprs', () => {
    const code = ['def tail(s):', '    return s.encode()[3:]', ''].join('\n');
    expect(buildAndRun(code, { s: 'banana' })).toBe('"ana"');
  });

  it('serializes nodes nested inside lists', () => {
    const code = [LIST_NODE, '', 'def split_pairs(head):', '    return [head, head.next]', ''].join(
      '\n',
    );
    expect(buildAndRun(code, { values: [1, 2] })).toBe(
      '[{"Val":1,"Next":{"Val":2,"Next":null}},{"Val":2,"Next":null}]',
    );
  });

  it('leaves plain values untouched', () => {
    const code = [
      'def summarize(nums):',
      '    return {"total": sum(nums), "items": nums, "ok": True}',
      '',
    ].join('\n');
    expect(buildAndRun(code, { nums: [1, 2, 3] })).toBe('{"total":6,"items":[1,2,3],"ok":true}');
  });

  it('serializes the mutated argument when an in-place function returns None', () => {
    const code = [
      LIST_NODE,
      '',
      'def double_all(head):',
      '    node = head',
      '    while node:',
      '        node.val *= 2',
      '        node = node.next',
      '',
    ].join('\n');
    expect(buildAndRun(code, { values: [1, 2] })).toBe('{"Val":2,"Next":{"Val":4,"Next":null}}');
  });

  it('follows the Go ops convention: void methods do not append null outputs', () => {
    const code = [
      'class MinStack:',
      '    def __init__(self):',
      '        self.items = []',
      '',
      '    def push(self, val):',
      '        self.items.append(val)',
      '',
      '    def pop(self):',
      '        self.items.pop()',
      '',
      '    def top(self):',
      '        return self.items[-1]',
      '',
    ].join('\n');
    const input = { ops: [['push', 2], ['push', 5], ['top'], ['pop'], ['top']] };
    expect(buildAndRun(code, input)).toBe('[5,2]');
  });

  it('records output for a value-returning method despite a column-0 comment inside it', () => {
    const code = [
      'class Counter:',
      '    def __init__(self):',
      '        self.total = 0',
      '',
      '    def bump(self):',
      '        self.total += 1',
      '# stray column-0 comment inside the method body',
      '        return self.total',
      '',
    ].join('\n');
    expect(buildAndRun(code, { ops: [['bump'], ['bump']] })).toBe('[1,2]');
  });

  it('keeps a method void when only its docstring mentions returning', () => {
    const code = [
      'class Store:',
      '    def __init__(self):',
      '        self.items = []',
      '',
      '    def add(self, x):',
      '        """Stores x and does not return x to the caller."""',
      '        self.items.append(x)',
      '',
      '    def size(self):',
      '        return len(self.items)',
      '',
    ].join('\n');
    expect(buildAndRun(code, { ops: [['add', 3], ['add', 4], ['size']] })).toBe('[2]');
  });

  it('keeps a method void when only a nested def returns a value', () => {
    const code = [
      'class Machine:',
      '    def __init__(self):',
      '        self.value = 0',
      '',
      '    def apply(self, x):',
      '        def double(y):',
      '            return y * 2',
      '        self.value = double(x)',
      '',
      '    def read(self):',
      '        return self.value',
      '',
    ].join('\n');
    expect(buildAndRun(code, { ops: [['apply', 5], ['read']] })).toBe('[10]');
  });

  it('wires flat heap values into NaryNode children like Go __runnerBuildNaryValues', () => {
    const code = [
      'class NaryNode:',
      '    def __init__(self, val=0, children=None):',
      '        self.val = val',
      '        self.children = children if children is not None else []',
      '',
      'def collect(root):',
      '    out = []',
      '    queue = [root]',
      '    while queue:',
      '        node = queue.pop(0)',
      '        out.append([node.val, [child.val for child in node.children]])',
      '        queue.extend(node.children)',
      '    return out',
      '',
    ].join('\n');
    expect(buildAndRun(code, { tree: [1, 2, 3, 4, null, 5, null, 6] })).toBe(
      '[[1,[2,3]],[2,[4]],[3,[5]],[4,[6]],[5,[]],[6,[]]]',
    );
  });

  it('computes the nary diameter from a flat heap values list (prep content shape)', () => {
    const code = [
      'class NaryNode:',
      '    def __init__(self, val=0, children=None):',
      '        self.val = val',
      '        self.children = children if children is not None else []',
      '',
      'def get_height(root):',
      '    if root is None:',
      '        return -1',
      '    heights = [get_height(child) for child in root.children]',
      '    return (max(heights) if heights else -1) + 1',
      '',
      'def get_diameter(root):',
      '    if root is None:',
      '        return 0',
      '    tops = sorted((get_height(child) for child in root.children), reverse=True)[:2]',
      '    through = (tops[0] + tops[1] + 2) if len(tops) == 2 else (tops[0] + 1 if tops else 0)',
      '    return max([through] + [get_diameter(child) for child in root.children])',
      '',
    ].join('\n');
    expect(buildAndRun(code, { tree: [1, 2, 3, 4, null, 5, null, 6] }, 'nary-tree-diameter')).toBe(
      '5',
    );
  });

  it('prefix-matches op names to methods like the Go ops driver (enq → enqueue)', () => {
    const code = [
      'class QueueWithMax:',
      '    def __init__(self):',
      '        self.queue = []',
      '        self.max_dq = []',
      '',
      '    def enqueue(self, val):',
      '        self.queue.append(val)',
      '        while self.max_dq and self.max_dq[-1] < val:',
      '            self.max_dq.pop()',
      '        self.max_dq.append(val)',
      '',
      '    def dequeue(self):',
      '        if not self.queue:',
      '            return 0',
      '        v = self.queue.pop(0)',
      '        if self.max_dq and self.max_dq[0] == v:',
      '            self.max_dq.pop(0)',
      '        return v',
      '',
      '    def max(self):',
      '        return self.max_dq[0] if self.max_dq else 0',
      '',
    ].join('\n');
    const input = {
      ops: [
        { kind: 'enq', val: 3 },
        { kind: 'enq', val: 1 },
        { kind: 'enq', val: 4 },
        { kind: 'enq', val: 1 },
        { kind: 'enq', val: 5 },
        { kind: 'max' },
        { kind: 'deq' },
        { kind: 'max' },
      ],
    };
    expect(buildAndRun(code, input)).toBe('[5,3,5]');
  });

  it('skips a prefix op that matches more than one method (ambiguous, like Go)', () => {
    const code = [
      'class Deck:',
      '    def __init__(self):',
      '        self.items = []',
      '',
      '    def push_front(self, val):',
      '        self.items.insert(0, val)',
      '',
      '    def push_back(self, val):',
      '        self.items.append(val)',
      '',
      '    def size(self):',
      '        return len(self.items)',
      '',
    ].join('\n');
    expect(buildAndRun(code, { ops: [['push', 7], ['size']] })).toBe('[0]');
  });

  it('serializes a 2000-node chain instead of truncating at a depth cap', () => {
    const code = [
      LIST_NODE,
      '',
      'def build_chain(n):',
      '    head = None',
      '    for value in range(n, 0, -1):',
      '        head = ListNode(value, head)',
      '    return head',
      '',
    ].join('\n');
    const stdout = buildAndRun(code, { n: 2000 });
    expect(stdout.startsWith('{"Val":1,"Next":{"Val":2,')).toBe(true);
    expect(stdout.match(/"Val":/g)).toHaveLength(2000);
    expect(stdout.endsWith(`"Next":null${'}'.repeat(2000)}`)).toBe(true);
  });

  it('encodes a true cycle as the id-graph the Go harness falls back to', () => {
    const code = [
      LIST_NODE,
      '',
      'def make_loop(n):',
      '    head = ListNode(1)',
      '    head.next = ListNode(2)',
      '    head.next.next = head',
      '    return head',
      '',
    ].join('\n');
    expect(buildAndRun(code, { n: 2 })).toBe(
      '{"__cyclic":[{"Val":1,"Next":1},{"Val":2,"Next":0}],"value":0}',
    );
  });

  it('encodes random back-pointers with node ids assigned in first-visit order', () => {
    const code = [
      'class RandomNode:',
      '    def __init__(self, val=0, next=None, random=None):',
      '        self.val = val',
      '        self.next = next',
      '        self.random = random',
      '',
      'def copy_random(n):',
      '    a = RandomNode(7)',
      '    b = RandomNode(13)',
      '    a.next = b',
      '    b.random = a',
      '    return a',
      '',
    ].join('\n');
    expect(buildAndRun(code, { n: 2 })).toBe(
      '{"__cyclic":[{"Val":7,"Next":1,"Random":null},{"Val":13,"Next":null,"Random":0}],"value":0}',
    );
  });

  it('keeps the serialized shape in suite runs (exec path inherits the converter)', () => {
    const built = buildPythonSuiteProgram(REVERSE_LIST, [{ values: [1, 2, 3] }, { values: [9] }]);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const stdout = runPython(built.program.source);
    expect(stdout).toContain('{"Val":3,"Next":{"Val":2,"Next":{"Val":1,"Next":null}}}');
    expect(stdout).toContain('{"Val":9,"Next":null}');
  });

  it('keeps runtime void detection in suite runs (exec path, no __file__ reliance)', () => {
    const code = [
      'class MinStack:',
      '    def __init__(self):',
      '        self.items = []',
      '',
      '    def push(self, val):',
      '        """Pushes val; does not return val."""',
      '        self.items.append(val)',
      '',
      '    def top(self):',
      '        return self.items[-1]',
      '',
    ].join('\n');
    const built = buildPythonSuiteProgram(code, [
      { ops: [['push', 2], ['top']] },
      { ops: [['push', 7], ['push', 8], ['top']] },
    ]);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const stdout = runPython(built.program.source);
    expect(stdout).toContain('[2]');
    expect(stdout).toContain('[8]');
    expect(stdout).not.toContain('null');
  });
});
