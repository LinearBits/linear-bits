import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { starterStubFor } from '@/surfaces/learning/panels/problem/run-studio/starterStub';
import { buildJavaProgram } from './java';

function findJavaCommand(): string | null {
  for (const candidate of [
    'java',
    ...(process.env.JAVA_HOME ? [join(process.env.JAVA_HOME, 'bin', 'java')] : []),
    '/opt/homebrew/opt/openjdk/bin/java',
    '/usr/local/opt/openjdk/bin/java',
  ]) {
    try {
      execFileSync(candidate, ['--version'], { stdio: 'ignore' });
      return candidate;
    } catch {
      // Try the next installed JDK.
    }
  }
  return null;
}

const JAVA_COMMAND = findJavaCommand();

/** Records are a preview feature before JDK 16, and the hosted sandbox runs JDK 15. */
function previewFlags(): string[] {
  const version = execFileSync(JAVA_COMMAND!, ['--version'], { encoding: 'utf8' });
  const major = Number(/^\S+ (\d+)/.exec(version)?.[1]);
  return major < 16 ? ['--enable-preview', '--source', String(major)] : [];
}

function buildAndRun(
  code: string,
  input: unknown,
  slug?: string,
  javaFlags: string[] = [],
): string {
  const built = buildJavaProgram(code, input, slug);
  expect(built.ok).toBe(true);
  if (!built.ok) throw new Error(built.error);
  const dir = mkdtempSync(join(tmpdir(), 'runner-java-'));
  try {
    writeFileSync(join(dir, 'Main.java'), built.program.source);
    return execFileSync(JAVA_COMMAND!, [...javaFlags, 'Main.java'], {
      cwd: dir,
      encoding: 'utf8',
      timeout: 90_000,
    }).trim();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const LIST_NODE =
  'static class ListNode { int val; ListNode next; ListNode(int val) { this.val = val; } }';

describe.skipIf(!JAVA_COMMAND)('java harness serialization end-to-end', () => {
  it('resolves serialized node indices after gaps in level order', () => {
    const code =
      'class Solution { public boolean linked(TreeNode root, TreeNode p, TreeNode q) { return root.right == p && p.left == q; } }';
    const input = { tree: [8, null, 4, 2, 6], p: 2, q: 3 };
    expect(buildAndRun(code, input, 'prep-trees-lowest-common-ancestor-of-a-binary-tree')).toBe(
      'true',
    );
  });

  it('preserves large ragged integer lists with negative entries and empty rows', () => {
    const code =
      'import java.util.*;\nclass Solution { public List<List<Integer>> echo(List<List<Integer>> streams) { return streams; } }';
    const streams = Array.from({ length: 2000 }, (_, i) => (i % 3 ? [-i, i] : []));
    streams[streams.length - 1] = [];
    expect(JSON.parse(buildAndRun(code, { streams }))).toEqual(streams);
  });

  it.each([
    ['enum', 'public enum Dir { UP, DOWN }'],
    ['interface', 'public interface Op { int apply(int a, int b); }'],
    ['record', 'public record Pair(int a, int b) {}'],
  ])('runs a draft that declares a public top-level %s', (kind, declaration) => {
    const code = [
      'import java.util.*;',
      declaration,
      'public class Solution {',
      '  public int addTwo(int a, int b) { return a + b; }',
      '}',
    ].join('\n');
    // Only `public class` lost its modifier, so javac rejected a public enum,
    // interface or record that was not in a file of its own name.
    const flags = kind === 'record' ? previewFlags() : [];
    expect(buildAndRun(code, { a: 2, b: 3 }, undefined, flags)).toBe('5');
  });

  it('prints a returned ListNode chain as Go-marshaled JSON', () => {
    const code = [
      'class Solution {',
      `  ${LIST_NODE}`,
      '  ListNode reverse(ListNode head) {',
      '    ListNode previous = null;',
      '    while (head != null) { ListNode next = head.next; head.next = previous; previous = head; head = next; }',
      '    return previous;',
      '  }',
      '}',
    ].join('\n');
    expect(buildAndRun(code, { values: [1, 2, 3] })).toBe(
      '{"Val":3,"Next":{"Val":2,"Next":{"Val":1,"Next":null}}}',
    );
  });

  it('uses the shared cyclic-node encoding instead of recursing forever', () => {
    const code = [
      'class Solution {',
      `  ${LIST_NODE}`,
      '  ListNode cycle(int[] values) {',
      '    ListNode first = new ListNode(values[0]);',
      '    ListNode second = new ListNode(values[1]);',
      '    first.next = second; second.next = first; return first;',
      '  }',
      '}',
    ].join('\n');
    expect(buildAndRun(code, { values: [1, 2] })).toBe(
      '{"__cyclic":[{"Val":1,"Next":1},{"Val":2,"Next":0}],"value":0}',
    );
  });

  it('prints byte arrays as UTF-8 strings like the Go and Python harnesses', () => {
    const code = ['class Solution {', '  byte[] word(byte[] value) { return value; }', '}'].join(
      '\n',
    );
    expect(buildAndRun(code, { value: [102, 108] })).toBe('"fl"');
  });

  it('prints plain result records with Go-style exported field names', () => {
    const code = [
      'class Solution {',
      '  static class Contact { long id; java.util.List<String> emails; Contact(long id, java.util.List<String> emails) { this.id = id; this.emails = emails; } }',
      '  Contact contact(long id, String[] emails) { return new Contact(id, java.util.Arrays.asList(emails)); }',
      '}',
    ].join('\n');
    expect(buildAndRun(code, { id: 2, emails: ['b@x'] })).toBe('{"ID":2,"Emails":["b@x"]}');
  });

  it('compiles a contact-list starter and constructs its object arguments', () => {
    const reference = [
      'class Solution {',
      '  static class Contact { long id; java.util.List<String> emails; Contact(long id, java.util.List<String> emails) { this.id = id; this.emails = emails; } }',
      '  public java.util.List<Contact> removeDuplicateContacts(java.util.List<Contact> contacts) { return contacts; }',
      '}',
    ].join('\n');
    const starter = starterStubFor(reference, 'java');
    const input = {
      contacts: [
        { id: 1, emails: ['a@x', 'b@x'] },
        { id: 2, emails: ['b@x'] },
      ],
    };
    const slug = 'prep-hash-maps-remove-duplicate-contacts';
    const built = buildJavaProgram(starter, input, slug);
    expect(built.ok).toBe(true);
    if (!built.ok) throw new Error(built.error);
    expect(built.program.source).toContain('new Solution.Contact(1L');
    expect(buildAndRun(starter, input, slug)).toBe('null');
  });

  it('compiles a book-list starter and constructs books with primitive fields', () => {
    const reference = [
      'class Solution {',
      '  static class Book { String ID; long Cost; Book(String id, long cost) { ID = id; Cost = cost; } }',
      '  static java.util.List<String> findMostPopularCostBooks(java.util.List<Book> books) { return java.util.List.of(); }',
      '}',
    ].join('\n');
    const starter = starterStubFor(reference, 'java');
    const input = {
      books: [
        { id: 'A', cost: 10 },
        { id: 'B', cost: 20 },
      ],
    };
    const slug = 'prep-hash-maps-find-most-popular-cost-books';
    const built = buildJavaProgram(starter, input, slug);
    expect(built.ok).toBe(true);
    if (!built.ok) throw new Error(built.error);
    expect(built.program.source).toContain('new Solution.Book(');
    expect(buildAndRun(starter, input, slug)).toBe('null');
  });

  it('compiles a tweet-list starter with final fields and an instance method', () => {
    const reference = [
      'class Solution {',
      '  static class Tweet { final String word; final int time; Tweet(String word, int time) { this.word = word; this.time = time; } }',
      '  java.util.List<String> findTopKTweetWordsInLast(java.util.List<Tweet> tweets, int now, int window, int k) { return java.util.List.of(); }',
      '}',
    ].join('\n');
    const starter = starterStubFor(reference, 'java');
    const input = {
      tweets: [
        { word: 'cat', time: 3 },
        { word: 'dog', time: 6 },
      ],
      now: 10,
      window: 5,
      k: 2,
    };
    const slug = 'prep-hash-maps-find-top-k-tweet-words-in-last';
    const built = buildJavaProgram(starter, input, slug);
    expect(built.ok).toBe(true);
    if (!built.ok) throw new Error(built.error);
    expect(built.program.source).toContain('new Solution.Tweet(');
    expect(buildAndRun(starter, input, slug)).toBe('null');
  });
});
