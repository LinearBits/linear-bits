import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import test from 'node:test';

import { OperationTimeoutError, withTimeout } from './timeout.mjs';

// The bound has to fire even when the raced operation is the only thing the
// process is waiting on. withTimeout used to unref its timer, so a genuinely
// stuck operation drained the event loop and Node exited before ETIMEDOUT ever
// surfaced: the shutdown phase that was hanging went unreported and the process
// died quietly with status 0. That also made store-scheduler.test.mjs and
// shutdown.test.mjs report `cancelled` rather than `pass` on Node 20 and 22
// ("Promise resolution is still pending but the event loop has already
// resolved"), which is invisible to anything that only reads the exit code.
//
// This runs in a child process on purpose. In-process the test runner keeps its
// own handles on the loop, so an unref'd timer would still fire and the
// assertion would pass against the broken code — a vacuous test. The child has
// nothing else on its loop, so it can only survive a referenced timer.
test('a bounded operation that never settles still rejects with ETIMEDOUT', () => {
  const source = [
    "import { withTimeout } from './timeout.mjs';",
    'try {',
    "  await withTimeout(new Promise(() => {}), 25, 'stuck operation');",
    "  console.log('RESOLVED');",
    '} catch (error) {',
    '  console.log(`REJECTED:${error.code}`);',
    '}',
  ].join('\n');
  const stdout = execFileSync(process.execPath, ['--input-type=module', '--eval', source], {
    cwd: new URL('.', import.meta.url),
    encoding: 'utf8',
  });
  assert.equal(
    stdout.trim(),
    'REJECTED:ETIMEDOUT',
    'the timeout did not outlive an otherwise empty event loop',
  );
});

test('a settled operation clears the timer instead of holding the process open', () => {
  const source = [
    "import { withTimeout } from './timeout.mjs';",
    "const value = await withTimeout(Promise.resolve('done'), 60_000, 'fast operation');",
    'console.log(value);',
  ].join('\n');
  const started = Date.now();
  const stdout = execFileSync(process.execPath, ['--input-type=module', '--eval', source], {
    cwd: new URL('.', import.meta.url),
    encoding: 'utf8',
  });
  assert.equal(stdout.trim(), 'done');
  assert.ok(
    Date.now() - started < 30_000,
    'a referenced timer must be cleared as soon as the race settles',
  );
});

test('a non-positive or non-finite bound passes the operation through unbounded', async () => {
  assert.equal(await withTimeout(Promise.resolve('a'), 0, 'zero'), 'a');
  assert.equal(await withTimeout(Promise.resolve('b'), Number.NaN, 'nan'), 'b');
  assert.equal(await withTimeout(Promise.resolve('c'), -1, 'negative'), 'c');
});

test('the timeout error carries the label and the ETIMEDOUT code callers branch on', async () => {
  await assert.rejects(
    withTimeout(new Promise(() => {}), 1, 'Postgres connect'),
    (error) =>
      error instanceof OperationTimeoutError &&
      error.code === 'ETIMEDOUT' &&
      /Postgres connect timed out after 1ms/.test(error.message),
  );
});
