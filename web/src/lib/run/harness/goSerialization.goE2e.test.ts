import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildRunnableProgram } from '../runnerHarness';

const goWrapper = process.env.LINEAR_TEST_GO_WRAPPER?.trim();
const goCommand = goWrapper ? '/bin/sh' : 'go';
const goArgs = (args: string[]) => (goWrapper ? [goWrapper, ...args] : args);

function goAvailable(): boolean {
  try {
    execFileSync(goCommand, goArgs(['version']), { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function buildAndRun(code: string, input: unknown): string {
  const built = buildRunnableProgram(code, 'go', input);
  expect(built.ok).toBe(true);
  if (!built.ok) throw new Error(built.error);
  const dir = mkdtempSync(join(tmpdir(), 'runner-go-'));
  try {
    writeFileSync(join(dir, 'main.go'), built.program.source);
    return execFileSync(goCommand, goArgs(['run', 'main.go']), {
      cwd: dir,
      encoding: 'utf8',
      timeout: 90_000,
    }).trim();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// Compiles and runs with a real Go toolchain when one is installed; skipped
// otherwise so CI without Go stays green.
describe.skipIf(!goAvailable())('go harness serialization end-to-end', () => {
  it('prints a []byte answer as text, like the Java and Python harnesses', () => {
    const code = [
      'func reverseWord(s []byte) []byte {',
      '\tfor i, j := 0, len(s)-1; i < j; i, j = i+1, j-1 {',
      '\t\ts[i], s[j] = s[j], s[i]',
      '\t}',
      '\treturn s',
      '}',
    ].join('\n');
    // encoding/json printed "b2xsZWg=" (base64), so a correct answer failed.
    expect(buildAndRun(code, { s: 'hello' })).toBe('"olleh"');
  }, 120_000);

  it('prints a [][]byte answer as one string per row', () => {
    const code = ['func grid(rows [][]byte) [][]byte {', '\treturn rows', '}'].join('\n');
    expect(buildAndRun(code, { rows: ['ab', 'cd'] })).toBe('["ab","cd"]');
  }, 120_000);

  it('passes a rune parameter given as a one-character string', () => {
    const code = [
      'func countChar(s string, c rune, letters []rune) int {',
      '\tcount := 0',
      '\tfor _, r := range s {',
      '\t\tif r == c { count++ }',
      '\t}',
      '\treturn count + len(letters)',
      '}',
    ].join('\n');
    // A rune was rendered as "l"[0], a byte, and failed to compile.
    expect(buildAndRun(code, { s: 'héllo', c: 'l', letters: 'é!' })).toBe('4');
  }, 120_000);
});
