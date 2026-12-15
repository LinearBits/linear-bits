import { describe, expect, it } from 'vitest';
import { inferFallbackStarterStub, starterStubFor } from './starterStub';

describe('starterStubFor', () => {
  it.each([
    [
      'go',
      'package main\n\nfunc solve(nums []int) int {\n\treturn 42\n}',
      'func solve(nums []int) int',
      'return 42',
    ],
    ['python', 'def solve(nums):\n    return 42', 'def solve(nums):', 'return 42'],
    [
      'java',
      'class Solution {\n  public int solve(int[] nums) {\n    return 42;\n  }\n}',
      'public int solve(int[] nums)',
      'return 42',
    ],
    ['javascript', 'function solve(nums) {\n  return 42;\n}', 'function solve(nums)', 'return 42'],
    [
      'typescript',
      'function solve(nums: number[]): number {\n  return 42;\n}',
      'function solve(nums: number[]): number',
      'return 42',
    ],
  ])('keeps the %s entrypoint and removes its answer', (lang, reference, signature, answer) => {
    const starter = starterStubFor(reference, lang);
    expect(starter).toContain(signature);
    expect(starter).not.toContain(answer);
    expect(starter).not.toBe(reference);
  });

  it('fails closed for unsupported or unparseable source', () => {
    expect(starterStubFor('the published answer', 'rust')).toBe('');
    expect(starterStubFor('the published answer', 'javascript')).toBe('');
  });

  it('supports package-private Java entrypoints used by runner fixtures', () => {
    const starter = starterStubFor(
      'class Solution {\n  int[] solve(int[] nums) {\n    return nums;\n  }\n}',
      'java',
    );
    expect(starter).toContain('int[] solve(int[] nums)');
    expect(starter).not.toContain('return nums');
  });

  it('keeps Go signature structs without exposing unrelated types or solution code', () => {
    const starter = starterStubFor(
      [
        'type Order struct { ID int; CustomerID int; PlacedAt string }',
        'type Result struct { CustomerId int; OrderId int; PlacedAt string }',
        'type Internal struct { Secret string }',
        'func latestOrderPerCustomer(orders []Order) []Result {',
        '  return []Result{{CustomerId: orders[0].CustomerID}}',
        '}',
      ].join('\n'),
      'go',
    );
    expect(starter).toContain('type Order struct { ID int; CustomerID int; PlacedAt string }');
    expect(starter).toContain(
      'type Result struct { CustomerId int; OrderId int; PlacedAt string }',
    );
    expect(starter).not.toContain('Internal');
    expect(starter).not.toContain('orders[0]');
  });

  it('removes helper bodies instead of leaking the answer beside the entrypoint', () => {
    const starter = starterStubFor(
      'function helper() { return "SECRET_HELPER"; }\nfunction solve(nums) { return helper(); }',
      'javascript',
    );
    expect(starter).toContain('function solve(nums)');
    expect(starter).not.toContain('SECRET_HELPER');
    expect(starter).not.toContain('return helper()');
  });

  it.each([
    [
      'go',
      'package main\n\n// SECRET_COMMENT\nconst clue = "SECRET_GLOBAL"\n\nfunc solve(nums []int) int {\n\treturn len("SECRET_BODY")\n}',
      'func solve(nums []int) int',
    ],
    [
      'python',
      '# SECRET_COMMENT\nclue = "SECRET_GLOBAL"\n\ndef solve(nums):\n    return "SECRET_BODY"',
      'def solve(nums):',
    ],
    [
      'java',
      'class Solution {\n  // SECRET_COMMENT\n  private static final String clue = "SECRET_GLOBAL";\n  public int solve(int[] nums) {\n    return "SECRET_BODY".length();\n  }\n}',
      'public int solve(int[] nums)',
    ],
    [
      'javascript',
      '// SECRET_COMMENT\nconst clue = "SECRET_GLOBAL";\nfunction solve(nums) { return "SECRET_BODY"; }',
      'function solve(nums)',
    ],
    [
      'typescript',
      '// SECRET_COMMENT\nconst clue: string = "SECRET_GLOBAL";\nfunction solve(nums: number[]): number { return "SECRET_BODY".length; }',
      'function solve(nums: number[]): number',
    ],
  ])(
    'copies only a safe %s signature skeleton, never top-level globals, comments, or bodies',
    (lang, reference, signature) => {
      const starter = starterStubFor(reference, lang);
      expect(starter).toContain(signature);
      expect(starter).not.toContain('SECRET');
      expect(starter).not.toContain('clue');
    },
  );

  it('copies strings inside a signature as written, and keeps trailing comments out', () => {
    const python = starterStubFor(
      'def connect(root: "Optional[Node]") -> "Optional[Node]":  # BFS by level\n    return root',
      'python',
    );
    expect(python).toContain('def connect(root: "Optional[Node]") -> "Optional[Node]":');
    expect(python).not.toContain('BFS by level');
    const js = starterStubFor(
      'function join(parts, sep = ",") {\n  return parts.join(sep);\n}',
      'javascript',
    );
    // The default used to come out as " ": the stub was cut from the masked copy.
    expect(js).toContain('function join(parts, sep = ",")');
  });

  it('keeps a helper nested inside a Python method out of the class stub', () => {
    const starter = starterStubFor(
      [
        'class Solution:',
        '    def maxDepth(self, root):',
        '        def dfs(node):',
        '            return 0',
        '        return dfs(root)',
      ].join('\n'),
      'python',
    );
    expect(starter).toContain('def maxDepth(self, root):');
    expect(starter).not.toContain('dfs');
  });

  it('keeps a Java record as a type, never as a stubbed method', () => {
    const starter = starterStubFor(
      [
        'class Solution {',
        '  record Pair(int a, int b) {}',
        '  public Pair best(int[] nums) {',
        '    return new Pair(nums[0], nums[1]);',
        '  }',
        '}',
      ].join('\n'),
      'java',
    );
    // The record header was stubbed with a bare throw, which does not compile.
    expect(starter).toContain('record Pair(int a, int b) {}');
    expect(starter).not.toMatch(/record Pair\(int a, int b\) \{\s*throw/);
    expect(starter).toContain('public Pair best(int[] nums)');
    expect(starter).not.toContain('new Pair(nums[0]');
  });

  it('keeps a Java value class named in the entrypoint without copying helper solutions', () => {
    const starter = starterStubFor(
      [
        'class Solution {',
        '  static class Contact {',
        '    long id;',
        '    List<String> emails;',
        '    Contact(long id, List<String> emails) { this.id = id; this.emails = emails; }',
        '  }',
        '  static class Hidden { String clue = "SECRET"; }',
        '  public List<Contact> removeDuplicateContacts(List<Contact> contacts) {',
        '    return contacts;',
        '  }',
        '}',
      ].join('\n'),
      'java',
    );
    expect(starter).toContain('static class Contact {');
    expect(starter).toContain('Contact(long id, List<String> emails)');
    expect(starter).not.toContain('class Hidden');
    expect(starter).not.toContain('SECRET');
    expect(starter).not.toContain('return contacts;');
  });

  it('synthesizes a runnable function skeleton when server reference is withheld (e.g. three-sum-core)', () => {
    const sampleInput = { nums: [-1, 0, 1, 2, -1, -4] };
    const sampleExpected = [
      [-1, -1, 2],
      [-1, 0, 1],
    ];
    const goStub = inferFallbackStarterStub({
      lang: 'go',
      itemId: 'three-sum-core',
      title: '3Sum',
      sampleInput,
      sampleExpected,
    });
    expect(goStub).toContain('func threeSum(nums []int) [][]int');
    expect(goStub).toContain('// TODO: implement threeSum');
    expect(goStub).toContain('return result');

    const pyStub = inferFallbackStarterStub({
      lang: 'python',
      itemId: 'three-sum-core',
      title: '3Sum',
      sampleInput,
      sampleExpected,
    });
    expect(pyStub).toContain('def three_sum(nums: List[int]) -> List[List[int]]:');
    expect(pyStub).toContain('# TODO: implement three_sum');
    expect(pyStub).toContain('return result');

    const javaStub = inferFallbackStarterStub({
      lang: 'java',
      itemId: 'three-sum-core',
      title: '3Sum',
      sampleInput,
      sampleExpected,
    });
    expect(javaStub).toContain('public List<List<Integer>> threeSum(int[] nums)');
    expect(javaStub).toContain('return result;');

    const tsStub = inferFallbackStarterStub({
      lang: 'typescript',
      itemId: 'three-sum-core',
      title: '3Sum',
      sampleInput,
      sampleExpected,
    });
    expect(tsStub).toContain('function threeSum(nums: number[]): number[][]');
    expect(tsStub).toContain('return result;');
  });

  it('keeps Java value classes whose names contain $ when referenced in entrypoints', () => {
    const starter = starterStubFor(
      [
        'class Solution {',
        '  static class Pair$Item { int a; int b; }',
        '  static class Unused$Helper { int x; }',
        '  public Pair$Item solve(Pair$Item item) {',
        '    return item;',
        '  }',
        '}',
      ].join('\n'),
      'java',
    );
    expect(starter).toContain('static class Pair$Item { int a; int b; }');
    expect(starter).not.toContain('Unused$Helper');
  });
});
