import { describe, expect, it } from 'vitest';
import { buildRunnableProgram, formatRunnableInput, parseRunnableInput } from './runnerHarness';

describe('runnerHarness', () => {
  it('backports integer min/max for production Go 1.16 runner code', () => {
    const result = buildRunnableProgram(
      'func bounds(values []int) int { return min(values[0], max(values[1], values[2])) }',
      'go',
      { values: [1, 2, 3] },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.source).toContain('func min(values ...int) int');
    expect(result.program.source).toContain('func max(values ...int) int');
  });

  it('backports the any alias for production Go 1.16 runner code', () => {
    const result = buildRunnableProgram('func first(values []any) any { return values[0] }', 'go', {
      values: [1, 2, 3],
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.source).toContain('type any = interface{}');
  });

  it('wraps a Go function and maps aliased sample fields by position', () => {
    const result = buildRunnableProgram(
      'func search(nums []int, target int) int { return target }',
      'go',
      { values: [1, 3, 9], target: 9 },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.source).toContain('package main');
    expect(result.program.source).toContain('search([]int{1, 3, 9}, 9)');
    expect(result.program.harness).toContain('func main()');
    expect(result.program.entrypoint).toBe('search');
  });

  it('keeps source imports valid while adding the hidden Go harness', () => {
    const result = buildRunnableProgram(
      'import "sort"\n\nfunc threeSum(nums []int) [][]int { sort.Ints(nums); return nil }',
      'golang',
      { nums: [-1, 0, 1] },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.source).toContain(
      'import (__runner_json "encoding/json"; __runner_fmt "fmt"; __runner_reflect "reflect"; __runner_sort "sort"; __runner_strconv "strconv"; __runner_strings "strings"; __runner_bytes "bytes"; __runner_os "os")',
    );
    expect(result.program.source).toContain('import "sort"');
    expect(result.program.source).toContain('threeSum([]int{-1, 0, 1})');
  });

  it('keeps Go 1.16 backports after learner imports', () => {
    const result = buildRunnableProgram(
      'import "sort"\n\nfunc smallest(values []int) int { sort.Ints(values); return min(values[0], values[1]) }',
      'go',
      { values: [2, 1] },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.source.indexOf('import "sort"')).toBeLessThan(
      result.program.source.indexOf('func min(values ...int)'),
    );
  });

  it('uses an existing Go main without adding another one', () => {
    const result = buildRunnableProgram('package demo\nfunc main() {}', 'go', { n: 4 });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.source.match(/func main/g)).toHaveLength(1);
    expect(result.program.stdin).toBe('{"n":4}');
  });

  it('turns operation testcases into method calls for Go data structures', () => {
    const result = buildRunnableProgram(
      [
        'type MinHeap struct{ a []int }',
        'func (h *MinHeap) Insert(v int) { h.a = append(h.a, v) }',
        'func (h *MinHeap) ExtractMin() (int, bool) { return h.a[0], true }',
      ].join('\n'),
      'go',
      { ops: [{ kind: 'insert', value: 5 }, { kind: 'extract' }] },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.harness).toContain('__runnerTarget.Insert(5)');
    expect(result.program.harness).toContain('__runnerTarget.ExtractMin()');
    expect(result.program.entrypoint).toBe('MinHeap operations');
  });

  it('does not bind an ambiguous Go op prefix to the wrong method', () => {
    const result = buildRunnableProgram(
      [
        'type Heap struct{}',
        'func (h *Heap) GetMin() int { return 1 }',
        'func (h *Heap) GetMax() int { return 9 }',
      ].join('\n'),
      'go',
      { ops: [{ kind: 'get' }] },
    );
    // Ambiguous prefix must not silently call GetMin/GetMax — either skip the op
    // (harness build fails) or emit a harness without those calls.
    if (result.ok) {
      expect(result.program.harness).not.toContain('GetMin()');
      expect(result.program.harness).not.toContain('GetMax()');
    } else {
      expect(result.error.length).toBeGreaterThan(0);
    }
  });

  it('does not steal target when mapping dst via aliases', () => {
    const result = buildRunnableProgram(
      'func edge(src int, dst int, target int) int { return src + dst + target }',
      'go',
      { src: 1, dst: 2, target: 9 },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.harness).toContain('edge(1, 2, 9)');
  });

  it('builds Python and TypeScript calls from the same testcase input', () => {
    const python = buildRunnableProgram('def add(a: int, b: int):\n    return a + b', 'python', {
      a: 2,
      b: 5,
    });
    const typescript = buildRunnableProgram(
      'function add(a: number, b: number): number { return a + b; }',
      'typescript',
      { a: 2, b: 5 },
    );
    expect(python.ok && python.program.source).toContain('add(*__runner_values)');
    expect(typescript.ok && typescript.program.source).toContain(
      'const __runnerOut: any = add(__runnerArgs[0] as any, __runnerArgs[1] as any);',
    );
  });

  it('wraps a Java Solution method in a hidden Main class', () => {
    const result = buildRunnableProgram(
      [
        'import java.util.Arrays;',
        'public class Solution { public int search(int[] nums, int target) { return target; } }',
      ].join('\n'),
      'java',
      { values: [1, 3, 9], target: 9 },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.source).toContain('class Solution');
    expect(result.program.source).toContain('public class Main');
    expect(result.program.source).toContain('int[] __runnerArg0 = new int[]{1, 3, 9};');
    expect(result.program.source).toContain('new Solution().search(__runnerArg0, __runnerArg1)');
    expect(result.program.source.indexOf('import java.util.Arrays;')).toBeLessThan(
      result.program.source.indexOf('public class Main'),
    );
    expect(result.program.source.indexOf('public class Main')).toBeLessThan(
      result.program.source.indexOf('class Solution'),
    );
  });

  it('does not wrap another Main when the solution already defines class Main', () => {
    const result = buildRunnableProgram(
      [
        'public class Main {',
        '  public static void main(String[] args) {',
        '    System.out.println(42);',
        '  }',
        '}',
      ].join('\n'),
      'java',
      null,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.source.match(/\bclass\s+Main\b/g)).toHaveLength(1);
    expect(result.program.harness).toContain('no hidden harness');
  });

  it('moves an existing Main before helper classes for the Java runner', () => {
    const result = buildRunnableProgram(
      [
        'import java.util.List;',
        'class Helper {}',
        'public class Main {',
        '  public static void main(String[] args) { System.out.println(7); }',
        '}',
      ].join('\n'),
      'java',
      null,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.source.indexOf('import java.util.List;')).toBeLessThan(
      result.program.source.indexOf('class Main'),
    );
    expect(result.program.source.indexOf('class Main')).toBeLessThan(
      result.program.source.indexOf('class Helper'),
    );
    expect(result.program.harness).toContain('no hidden harness');
  });

  it('never reads an `else if (…) {` line as the Java entry point', () => {
    // A one-key graph sample leaves no two-parameter hint, so a statement that
    // looks like `else if (x) {` used to win as a one-parameter method `if`.
    const result = buildRunnableProgram(
      [
        'import java.util.*;',
        'class Solution {',
        '  private int[] low;',
        '  public List<List<Integer>> criticalConnections(int n, List<List<Integer>> connections) {',
        '    low = new int[n];',
        '    walk(0);',
        '    return new ArrayList<>();',
        '  }',
        '  private void walk(int u) {',
        '    if (u < 0) {',
        '      return;',
        '    } else if (low[u] < 0) {',
        '      low[u] = 0;',
        '    }',
        '  }',
        '}',
      ].join('\n'),
      'java',
      { adj: [[1], [0]] },
      'imp-25-critical-connections-in-a-network',
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.entrypoint).toBe('criticalConnections');
    expect(result.program.source).not.toMatch(/\.if\(/);
  });

  it('keeps wrapping a main method declared on a differently named class', () => {
    const result = buildRunnableProgram(
      'class App { public static void main(String[] args) { System.out.println(7); } }',
      'java',
      null,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.source).toContain('App.main(new String[0])');
    expect(result.program.source.indexOf('public class Main')).toBeLessThan(
      result.program.source.indexOf('class App'),
    );
  });

  it('builds nested Java list nodes without exposing the helper in the editor', () => {
    const result = buildRunnableProgram(
      [
        'class Solution {',
        '  static class ListNode { int val; ListNode next; ListNode(int val) { this.val = val; } }',
        '  ListNode reverse(ListNode head) { return head; }',
        '}',
      ].join('\n'),
      'java',
      { values: [1, 2, 3] },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.source).toContain('static Solution.ListNode __runnerListListNode');
    expect(result.program.source).toContain('Solution.ListNode __runnerArg0 =');
    expect(result.program.harness).toContain('public class Main');
  });

  it('passes input values into generated Java list nodes', () => {
    const result = buildRunnableProgram(
      'class Solution { ListNode reverseList(ListNode head) { return head; } }',
      'java',
      { values: [1, 2, 3] },
      'reverse-linked-list',
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.source).toContain('node = new ListNode(values[i]);');
    expect(result.program.source).toContain('this.val = val;');
  });

  it('prints the same mutable Java argument instance passed to a void method', () => {
    const result = buildRunnableProgram(
      'class Solution { void reverse(int[] nums) { for (int l = 0, r = nums.length - 1; l < r; l++, r--) { int item = nums[l]; nums[l] = nums[r]; nums[r] = item; } } }',
      'java',
      { nums: [1, 2, 3] },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.source).toContain('int[] __runnerArg0 = new int[]{1, 2, 3};');
    expect(result.program.source).toContain('new Solution().reverse(__runnerArg0);');
    expect(result.program.source).toContain('System.out.println(__runnerFormat(__runnerArg0));');
  });

  it('selects the indexed non-tail node but prints the full mutated list for delete-node', () => {
    const input = { list: [4, 5, 1, 9], target: 1 };
    const go = buildRunnableProgram(
      'type ListNode struct { Val int; Next *ListNode }\nfunc deleteNode(node *ListNode) { node.Val = node.Next.Val; node.Next = node.Next.Next }',
      'go',
      input,
      'prep-linked-lists-delete-node',
    );
    const python = buildRunnableProgram(
      'class ListNode:\n    def __init__(self, val): self.val, self.next = val, None\ndef delete_node(node):\n    node.val = node.next.val\n    node.next = node.next.next',
      'python',
      input,
      'prep-linked-lists-delete-node',
    );
    const java = buildRunnableProgram(
      'class Solution { static class ListNode { int val; ListNode next; ListNode(int val) { this.val = val; } } void deleteNode(ListNode node) { node.val = node.next.val; node.next = node.next.next; } }',
      'java',
      input,
      'prep-linked-lists-delete-node',
    );
    expect(go.ok).toBe(true);
    expect(python.ok).toBe(true);
    expect(java.ok).toBe(true);
    if (!go.ok || !python.ok || !java.ok) return;
    expect(go.program.source).toContain('__runnerListAt(__runnerListRoot, 1)');
    expect(go.program.source).toContain('__runnerPrint(__runnerListRoot)');
    expect(python.program.source).toContain('__runner_values[0] = __runner_delete_target');
    expect(python.program.source).toContain('__runner_result = __runner_delete_root');
    expect(java.program.source).toContain('__runnerDeleteRoot');
    expect(java.program.source).toContain(
      'System.out.println(__runnerFormat(__runnerDeleteRoot));',
    );
  });

  it('uses serialized tree indexes for the binary-tree LCA contract', () => {
    const input = { tree: [3, 5, 1, 6, 2, 0, 8, null, null, 7, 4], p: 1, q: 10 };
    const go = buildRunnableProgram(
      'type TreeNode struct { Val int; Left, Right *TreeNode }\nfunc lowestCommonAncestor(root, p, q *TreeNode) *TreeNode { return p }',
      'go',
      input,
      'prep-trees-lowest-common-ancestor-of-a-binary-tree',
    );
    const python = buildRunnableProgram(
      'class TreeNode:\n    def __init__(self, val): self.val, self.left, self.right = val, None, None\ndef lowest_common_ancestor(root, p, q):\n    return p',
      'python',
      input,
      'prep-trees-lowest-common-ancestor-of-a-binary-tree',
    );
    expect(go.ok).toBe(true);
    expect(python.ok).toBe(true);
    if (!go.ok || !python.ok) return;
    expect(go.program.source).toContain('__runnerFindTreeNodeAt(__runnerTreeRoot');
    expect(go.program.source).toContain(', 10)');
    expect(python.program.source).toContain('__runner_tree_selector_by_index = True');
  });

  it('turns Python operation testcases into calls on the hidden instance', () => {
    const result = buildRunnableProgram(
      [
        'class Trie:',
        '    def insert(self, word): return None',
        '    def search(self, word): return True',
      ].join('\n'),
      'python',
      {
        ops: [
          { kind: 'insert', word: 'app' },
          { kind: 'search', word: 'app' },
        ],
      },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.harness).toContain('__runner_target = Trie(');
    // Go's ops convention (only value-returning methods record an output) is
    // decided at runtime by the injected ast scan, so both calls route through
    // __runner_record with the method name.
    expect(result.program.harness).toContain('__runner_returning = __runner_value_methods(');
    expect(result.program.harness).toContain('__runner_record("search", __runner_target.search');
    expect(result.program.harness).toContain('__runner_record("insert", __runner_target.insert');
    expect(result.program.harness).toContain('print(__runner_output(__runner_outputs))');
  });

  it('uses the outer Python constructor when an operations class has a nested helper', () => {
    const result = buildRunnableProgram(
      [
        'class MinStack:',
        '    class _Node:',
        '        def __init__(self, val, min_, nxt): pass',
        '    def __init__(self): self.top = None',
        '    def push(self, val): return None',
        '    def min(self): return 0',
      ].join('\n'),
      'python',
      { ops: [{ kind: 'push', val: 5 }, { kind: 'min' }] },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.harness).toContain('zip(__runner_json.loads("[]"), [])');
    expect(result.program.harness).toContain('__runner_target = MinStack(*__runner_init_args)');
  });

  it('serializes Python results through the Go-shaped node converter', () => {
    const result = buildRunnableProgram('def reverse_list(head):\n    return head\n', 'python', {
      values: [1, 2, 3],
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.harness).toContain('def __runner_serialize');
    expect(result.program.harness).toContain('("val", "Val"), ("label", "Label")');
    expect(result.program.harness).toContain('print(__runner_output(__runner_result))');
  });

  it('formats and validates custom JSON input', () => {
    expect(formatRunnableInput({ nums: [2, 7], target: 9 })).toBe(
      '{\n  "nums": [\n    2,\n    7\n  ],\n  "target": 9\n}',
    );
    expect(parseRunnableInput('{"n":7}')).toEqual({ ok: true, value: { n: 7 } });
    expect(parseRunnableInput('{n:7}').ok).toBe(false);
    expect(parseRunnableInput('')).toEqual({ ok: true, value: null });
  });

  it('rejects null input for multi-param Java and Go helpers', () => {
    const java = buildRunnableProgram(
      'class Solution { public int f(int[] numbers, int k) { return k; } }',
      'java',
      null,
    );
    expect(java.ok).toBe(false);
    if (!java.ok) expect(java.error).toMatch(/function arguments as JSON/i);

    const go = buildRunnableProgram('func f(numbers []int, k int) int { return k }', 'go', null);
    expect(go.ok).toBe(false);
    if (!go.ok) expect(go.error).toMatch(/function arguments as JSON/i);
  });

  it('builds zero-arg Java and Go helpers with null input', () => {
    const java = buildRunnableProgram(
      'class Solution { public int answer() { return 1; } }',
      'java',
      null,
    );
    expect(java.ok).toBe(true);
    const go = buildRunnableProgram('func answer() int { return 1 }', 'go', null);
    expect(go.ok).toBe(true);
  });

  it('splits Go receive-channel params without treating <- as generics nesting', () => {
    const result = buildRunnableProgram(
      'func merge(left <-chan int, right <-chan int) []int { return nil }',
      'go',
      { left: [1, 2], right: [3] },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.entrypoint).toBe('merge');
    expect(result.program.source).toContain('merge(');
    expect(result.program.harness).toContain('func main()');
  });

  it('splits Go send-channel params (chan<-) the same way', () => {
    const result = buildRunnableProgram(
      'func publish(out chan<- int, value int) { out <- value }',
      'go',
      { value: 7 },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.entrypoint).toBe('publish');
  });

  it('discovers JS/TS arrow and class-method callables as entry points', () => {
    const arrow = buildRunnableProgram('const add = (a, b) => a + b;', 'javascript', {
      a: 2,
      b: 5,
    });
    expect(arrow.ok).toBe(true);
    if (arrow.ok) {
      expect(arrow.program.entrypoint).toBe('add');
      expect(arrow.program.source).toContain('add(...__runnerArgs)');
    }

    const method = buildRunnableProgram(
      'class Solution { twoSum(nums, target) { return [0, 1]; } }',
      'typescript',
      { nums: [2, 7], target: 9 },
    );
    expect(method.ok).toBe(true);
    if (method.ok) {
      expect(method.program.entrypoint).toBe('Solution.twoSum');
      expect(method.program.source).toContain('new Solution().twoSum(');
    }
  });

  it('finds a TypeScript arrow entry point with a return-type annotation', () => {
    const result = buildRunnableProgram(
      [
        'const maxProfit = (prices: number[]): number => {',
        '  const helper = (x: number) => x * 2;',
        '  return helper(0) + prices.length;',
        '};',
      ].join('\n'),
      'typescript',
      { prices: [7, 1, 5, 3, 6, 4] },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.source).toContain('maxProfit(');
    expect(result.program.source).not.toContain('__runnerOut: any = helper(');
  });

  it('finds a generic TypeScript function declaration', () => {
    const result = buildRunnableProgram(
      'function firstOf<T>(items: T[]): T {\n  return items[0];\n}',
      'typescript',
      { items: [3, 1] },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.source).toContain('firstOf(');
  });

  it('passes Python constructor args for 2-space and tab-indented design classes', () => {
    for (const indent of ['  ', '\t']) {
      const result = buildRunnableProgram(
        [
          'class MovingAverage:',
          `${indent}def __init__(self, size: int, seed=(0, 0)):`,
          `${indent}${indent}self.size = size`,
          `${indent}def next(self, val: int) -> float:`,
          `${indent}${indent}return float(val)`,
        ].join('\n'),
        'python',
        { size: 3, ops: [{ kind: 'next', val: 1 }] },
      );
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.program.source).toContain('"size"');
      expect(result.program.source).not.toContain('__runner_json.loads("[]")');
    }
  });

  it('emits JSON-like Java ops output instead of List.toString', () => {
    const result = buildRunnableProgram(
      [
        'class Solution {',
        '  static class Trie {',
        '    public void insert(String word) {}',
        '    public boolean search(String word) { return true; }',
        '  }',
        '}',
      ].join('\n'),
      'java',
      {
        ops: [
          { kind: 'insert', word: 'app' },
          { kind: 'search', word: 'app' },
        ],
      },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.entrypoint).toBe('Solution.Trie operations');
    expect(result.program.harness).toContain('__runnerFormat(__runnerOutputs)');
    expect(result.program.harness).not.toContain('System.out.println(__runnerOutputs);');
    // Same ops convention as Go: void methods leave no null placeholder.
    expect(result.program.harness).toContain('__runnerOutputs.add(__runnerTarget.search');
    expect(result.program.harness).not.toContain('__runnerOutputs.add(null)');
    expect(result.program.source.indexOf('public class Main')).toBeLessThan(
      result.program.source.indexOf('class Solution'),
    );
  });

  it('drives top-level Java phone-directory operations and maps add to addContact', () => {
    const result = buildRunnableProgram(
      [
        'class PhoneDirectory {',
        '  private final java.util.Map<String, String> contacts = new java.util.HashMap<>();',
        '  void addContact(String number, String name) { contacts.put(number, name); }',
        '  String lookup(String number) { return contacts.get(number); }',
        '}',
      ].join('\n'),
      'java',
      {
        ops: [
          { kind: 'add', number: '123', name: 'Alice' },
          { kind: 'lookup', number: '123' },
        ],
      },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.entrypoint).toBe('PhoneDirectory operations');
    expect(result.program.harness).toContain('__runnerTarget.addContact("123", "Alice")');
    expect(result.program.harness).toContain('__runnerTarget.lookup("123")');
  });

  it('binds Course Schedule adjacency as directed prerequisite pairs', () => {
    const result = buildRunnableProgram(
      'func coursesOrder(numCourses int, prerequisites [][]int) []int { return nil }',
      'go',
      { adj: [[1, 2], [], []] },
      'imp-20-course-schedule',
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.harness).toContain('coursesOrder(3, [][]int{[]int{1, 0}, []int{2, 0}})');
  });

  it('selects the directed cycle entrypoint for directed graph samples', () => {
    const source = [
      'func detectCycleUndirected(adj [][]int) bool { return true }',
      'func detectCycleDirected(adj [][]int) bool { return false }',
    ].join('\n');
    const result = buildRunnableProgram(source, 'go', { adj: [[1], []] }, 'imp-23-detect-cycle');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.entrypoint).toBe('detectCycleDirected');
  });

  it('marshals Go nary-tree labels from val before label, matching Python', () => {
    const code = [
      'type NaryNode struct { Val int; Children []*NaryNode }',
      'func levelOrder(root *NaryNode) [][]int { return nil }',
    ].join('\n');
    const byVal = buildRunnableProgram(code, 'go', {
      nodes: [
        { val: 1, children: [1, 2, 3] },
        { val: 3, children: [4, 5] },
        { val: 2, children: [] },
        { val: 4, children: [] },
        { val: 5, children: [] },
        { val: 6, children: [] },
      ],
    });
    expect(byVal.ok).toBe(true);
    if (!byVal.ok) return;
    // Node vals must survive as-is instead of being relabeled 1..N positionally.
    expect(byVal.program.harness).toContain('__runnerBuildNary([]int{1, 3, 2, 4, 5, 6}');

    const byLabel = buildRunnableProgram(code, 'go', {
      nodes: [
        { label: 7, children: [1] },
        { label: 9, children: [] },
      ],
    });
    expect(byLabel.ok).toBe(true);
    if (!byLabel.ok) return;
    expect(byLabel.program.harness).toContain('__runnerBuildNary([]int{7, 9}');
  });

  it('coerces pairs testcases into a Go map literal for input_map-style params', () => {
    const result = buildRunnableProgram(
      'func sortPairs(inputMap map[string]string) []string { return nil }',
      'go',
      {
        pairs: [
          ['c', 'd'],
          ['a', 'b'],
          ['b', 'c'],
        ],
      },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.harness).toContain(
      'sortPairs(map[string]string{"c": "d", "a": "b", "b": "c"})',
    );
    expect(result.program.harness).not.toContain('sortPairs(nil)');
  });

  it('binds a function-typed Go parameter instead of splitting at its inner paren', () => {
    const result = buildRunnableProgram(
      'func applyAll(nums []int, transform func(int) int, times int) []int { return nums }',
      'go',
      { nums: [1, 2], times: 3 },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.entrypoint).toBe('applyAll');
    // Scanning at the first inner `)` dropped `times` from the parameter list and
    // folded it into the return type, so the emitted call did not compile.
    expect(result.program.harness).toContain('applyAll([]int{1, 2}, nil, 3)');
  });

  it('discovers a generic Go entry point declared with type parameters', () => {
    const result = buildRunnableProgram(
      'func maxOf[T int | float64](values []T) T { return values[0] }',
      'go',
      { values: [3, 9] },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.entrypoint).toBe('maxOf');
    // `T` is not in scope in main, so the literal has to name a concrete type.
    expect(result.program.harness).toContain('maxOf([]int{3, 9})');
  });

  it('binds an unconstrained Go type parameter to a concrete literal type', () => {
    const result = buildRunnableProgram(
      'func firstOf[T any](values []T, index int) T { return values[index] }',
      'go',
      { values: [4, 5], index: 1 },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.harness).toContain('firstOf([]int{4, 5}, 1)');
  });

  it('renders a missing Go argument as the parameter type zero value, not nil', () => {
    const result = buildRunnableProgram(
      'func slice(text string, start int, flag bool) string { return text }',
      'go',
      { text: 'abc' },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // `nil` for a string/int/bool parameter does not compile in Go.
    expect(result.program.harness).toContain('slice("abc", 0, false)');
  });

  it('propagates a rejected async JavaScript solution instead of finishing empty', async () => {
    const result = buildRunnableProgram(
      'async function solve(n) { await Promise.resolve(); throw new Error("boom"); }',
      'javascript',
      { n: 1 },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // The worker executes the program as an async function body, so the harness has
    // to await the call for a rejection to reach the runner instead of being dropped.
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (
      body: string,
    ) => () => Promise<void>;
    await expect(new AsyncFunction(result.program.source)()).rejects.toThrow('boom');
  });

  it('gives the TypeScript harness a rejection handler', () => {
    const result = buildRunnableProgram(
      'async function solve(n: number): Promise<number> { return n; }',
      'typescript',
      { n: 1 },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // TypeScript compiles to CommonJS on the sandbox, so no top-level await: the
    // failure is logged and rethrown to keep the process exit non-zero.
    expect(result.program.harness).toContain(
      '__runnerOut.then(__runnerPrint, (__runnerError: any) => {',
    );
    expect(result.program.harness).toContain('    throw __runnerError;');
    expect(result.program.harness).not.toContain('Promise');
  });

  it('escapes Java harness output instead of concatenating bare quotes', () => {
    const result = buildRunnableProgram(
      'class Solution { public String tag(String word) { return word; } }',
      'java',
      { word: 'hi' },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { harness } = result.program;
    expect(harness).not.toContain('return "\\"" + value + "\\"";');
    expect(harness).toContain('static String __runnerEscape(String text) {');
    expect(harness).toContain('return __runnerEscape(String.valueOf(value));');
    expect(harness).toContain(String.raw`else if (item == '\n') out.append("\\n");`);
    expect(harness).toContain(String.raw`if (item == '"' || item == '\\') out.append('\\')`);
    // javac expands \uXXXX before lexing, so the escaper must not embed one.
    expect(harness).not.toContain(String.raw`"\\u%04x"`);
    expect(harness).toContain('if (value instanceof java.util.Map<?, ?>) {');
  });

  it('escapes output in the Java operations harness too', () => {
    const result = buildRunnableProgram(
      [
        'class Solution {}',
        'class Bank {',
        '  public String note(String text) { return text; }',
        '}',
      ].join('\n'),
      'java',
      { ops: [['note', 'x']] },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.entrypoint).toContain('operations');
    expect(result.program.harness).not.toContain('return "\\"" + value + "\\"";');
    expect(result.program.harness).toContain('static String __runnerEscape(String text) {');
  });

  it('runs trie operations declared directly on a Java Solution class', () => {
    const result = buildRunnableProgram(
      [
        'class Solution {',
        '  void insert(String word) {}',
        '  boolean search(String word) { return true; }',
        '  boolean startsWith(String prefix) { return true; }',
        '}',
      ].join('\n'),
      'java',
      {
        ops: [
          { kind: 'insert', word: 'app' },
          { kind: 'search', word: 'app' },
          { kind: 'startsWith', word: 'ap' },
        ],
      },
      'trie-methods-core',
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.entrypoint).toBe('Solution operations');
    expect(result.program.harness).toContain('__runnerTarget.insert("app");');
    expect(result.program.harness).toContain('__runnerOutputs.add(__runnerTarget.search("app"));');
    expect(result.program.harness).toContain(
      '__runnerOutputs.add(__runnerTarget.startsWith("ap"));',
    );
  });

  it('synthesizes Java logger ops and binds timestamp/message fields', () => {
    const result = buildRunnableProgram(
      [
        'import java.util.*;',
        'class Logger {',
        '  private final Map<String, Integer> nextAllowed = new HashMap<>();',
        '  boolean shouldPrintMessage(int timestamp, String message) {',
        '    if (timestamp < nextAllowed.getOrDefault(message, 0)) return false;',
        '    nextAllowed.put(message, timestamp + 10);',
        '    return true;',
        '  }',
        '}',
      ].join('\n'),
      'java',
      {
        ops: [
          { ts: 1, msg: 'foo' },
          { ts: 2, msg: 'bar' },
        ],
      },
      'prep-design-logger-rate-limiter',
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.entrypoint).toBe('Logger operations');
    expect(result.program.harness).toContain('shouldPrintMessage(1, "foo")');
    expect(result.program.harness).toContain('shouldPrintMessage(2, "bar")');
  });

  it('synthesizes Java BST iterator ops and emits tree helpers', () => {
    const result = buildRunnableProgram(
      [
        'import java.util.*;',
        'class Solution {',
        '  public static class TreeNode {',
        '    long val; TreeNode left; TreeNode right;',
        '    TreeNode(long val) { this.val = val; }',
        '  }',
        '  public static class BSTIterator {',
        '    private final Deque<TreeNode> stack = new ArrayDeque<>();',
        '    public BSTIterator(TreeNode root) { while (root != null) { stack.push(root); root = root.left; } }',
        '    public long next() { TreeNode top = stack.pop(); TreeNode node = top.right; while (node != null) { stack.push(node); node = node.left; } return top.val; }',
        '    public boolean hasNext() { return !stack.isEmpty(); }',
        '  }',
        '}',
      ].join('\n'),
      'java',
      { tree: [7, 3, 15, null, null, 9, 20] },
      'prep-trees-binary-search-tree-iterator',
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.entrypoint).toContain('BSTIterator operations');
    expect(result.program.harness).toContain('__runnerTreeTreeNode(');
    expect(result.program.harness).toContain('__runnerTarget.next()');
  });

  it('materializes Java file samples for Path solutions', () => {
    const result = buildRunnableProgram(
      [
        'import java.nio.file.*;',
        'import java.io.*;',
        'class Solution {',
        '  long countWordsInFile(Path path) throws IOException {',
        '    try (var lines = Files.lines(path)) {',
        '      return lines.mapToLong(line -> line.trim().isEmpty() ? 0 : line.trim().split("\\\\s+").length).sum();',
        '    }',
        '  }',
        '}',
      ].join('\n'),
      'java',
      { text: 'hello world foo' },
      'prep-streams-io-count-words-in-file',
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.harness).toContain('Files.writeString');
    expect(result.program.harness).toContain(
      'countWordsInFile(java.nio.file.Paths.get("__runner_input.txt"))',
    );
  });

  it('builds Java sparse-vector pair programs from nums1/nums2', () => {
    const result = buildRunnableProgram(
      [
        'import java.util.*;',
        'class SparseVector {',
        '  private final Map<Integer, Integer> values = new HashMap<>();',
        '  SparseVector(int[] nums) { for (int i = 0; i < nums.length; i++) if (nums[i] != 0) values.put(i, nums[i]); }',
        '  int dotProduct(SparseVector other) { return 0; }',
        '}',
      ].join('\n'),
      'java',
      { nums1: [1, 0, 0, 2], nums2: [0, 3, 0, 4] },
      'prep-design-dot-product-of-two-sparse-vectors',
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.entrypoint).toBe('SparseVector.dotProduct');
    expect(result.program.harness).toContain('new SparseVector(new int[]{1, 0, 0, 2})');
    expect(result.program.harness).toContain('__runnerFirst.dotProduct(__runnerSecond)');
  });

  it('discovers Java record types for nested Employee helpers', () => {
    const result = buildRunnableProgram(
      [
        'import java.util.*;',
        'class Solution {',
        '  record Employee(int id, String name, int salary, int departmentId) {}',
        '  record Result(String department, String employee, int salary) {}',
        '  List<Result> auditHighEarners(List<Employee> employees, Map<Integer, String> departments) {',
        '    return List.of();',
        '  }',
        '}',
      ].join('\n'),
      'java',
      {
        employees: [{ id: 1, name: 'Max', salary: 90000, departmentId: 1 }],
        departments: [{ id: 1, name: 'IT' }],
      },
      'prep-database-department-top-three-salaries',
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.program.harness).toContain('new Solution.Employee(');
    expect(result.program.harness).toContain('put(1, "IT")');
  });

  it('builds Java graphs from adj and calls evaluate on expression trees', () => {
    const graph = buildRunnableProgram(
      [
        'import java.util.*;',
        'class Solution {',
        '  static class GraphNode {',
        '    int label; List<GraphNode> neighbors = new ArrayList<>();',
        '    GraphNode(int label) { this.label = label; }',
        '  }',
        '  GraphNode cloneGraph(GraphNode src) { return src; }',
        '}',
      ].join('\n'),
      'java',
      { adj: [[1], [0]] },
      'imp-0-02-clone-graph',
    );
    expect(graph.ok).toBe(true);
    if (!graph.ok) return;
    expect(graph.program.harness).toContain('__runnerBuildGraphGraphNode(');
    expect(graph.program.harness).toContain('__runnerGraphRoot');

    const expr = buildRunnableProgram(
      [
        'import java.util.*;',
        'class ExprNode {',
        '  String value; ExprNode left, right;',
        '  ExprNode(String value) { this.value = value; }',
        '  ExprNode(String value, ExprNode left, ExprNode right) { this.value = value; this.left = left; this.right = right; }',
        '  int evaluate() { return 0; }',
        '}',
        'class TreeBuilder {',
        '  ExprNode buildTree(String[] postfix) { return new ExprNode("0"); }',
        '}',
      ].join('\n'),
      'java',
      { postfix: ['3', '4', '+'] },
      'prep-design-design-an-expression-tree-with-evaluate-function',
    );
    expect(expr.ok).toBe(true);
    if (!expr.ok) return;
    expect(expr.program.entrypoint).toBe('buildTree');
    expect(expr.program.harness).toContain('new TreeBuilder().buildTree(');
    expect(expr.program.harness).toContain('.evaluate()');
  });

  it('builds Java IO solvers and nary values trees', () => {
    const io = buildRunnableProgram(
      [
        'import java.io.*;',
        'class Solution {',
        '  static void solveMergingCommunities(Reader r, Writer w) throws IOException {}',
        '}',
      ].join('\n'),
      'java',
      {
        n: 3,
        ops: [
          ['Q', 1],
          ['M', 1, 2],
          ['Q', 2],
        ],
      },
      'imp-8-merging-communities',
    );
    expect(io.ok).toBe(true);
    if (!io.ok) return;
    expect(io.program.entrypoint).toBe('solveMergingCommunities');
    expect(io.program.harness).toContain('StringReader');

    const nary = buildRunnableProgram(
      [
        'import java.util.*;',
        'class Solution {',
        '  static class NaryNode {',
        '    long val; List<NaryNode> children;',
        '    NaryNode(long val, List<NaryNode> children) { this.val = val; this.children = children; }',
        '  }',
        '  NaryNode findLowestCommonAncestor(NaryNode root, NaryNode a, NaryNode b) { return root; }',
        '}',
      ].join('\n'),
      'java',
      { tree: [3, 5, 1, 6, 2, 0, 8, null, null, 7, 4], a: 7, b: 4 },
      'prep-trees-nary-tree-lowest-common-ancestor',
    );
    expect(nary.ok).toBe(true);
    if (!nary.ok) return;
    expect(nary.program.harness).toContain('__runnerNaryValuesNaryNode(');
    expect(nary.program.harness).toContain('__runnerFindNaryNaryNode(__runnerNaryRoot, 7L)');
  });
});
