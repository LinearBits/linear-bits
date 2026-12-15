import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./pad-api-supervise.sh', import.meta.url));

function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = address && typeof address === 'object' ? address.port : 0;
      server.close((error) => (error ? reject(error) : resolve(port)));
    });
  });
}

function run(args, env, { timeoutMs = 20_000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(script, args, { env, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error(`timed out: ${args.join(' ')}\n${stdout}\n${stderr}`));
    }, timeoutMs);
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });
  });
}

async function health(port) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/healthz`);
    return response.ok;
  } catch {
    return false;
  }
}

async function listenerPid(port) {
  const listed = spawnSync('lsof', ['-ti', `tcp:${port}`, '-sTCP:LISTEN'], { encoding: 'utf8' });
  return listed.stdout.trim().split(/\s+/)[0] || '';
}

async function until(predicate, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = await predicate();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  return '';
}

const STAND_IN_SERVER = `
python3 -c '
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        body = b"ok"
        self.send_response(200)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)
    def log_message(self, format, *args):
        return
class Server(ThreadingHTTPServer):
    allow_reuse_address = True
Server(("127.0.0.1", int(os.environ["PAD_API_SUPERVISE_PORT"])), Handler).serve_forever()
'
`;

function supervisedEnv(port, dir, extra = {}) {
  return {
    ...process.env,
    PAD_API_SUPERVISE_PORT: String(port),
    PAD_API_SUPERVISE_PIDFILE: join(dir, 'supervisor.pid'),
    PAD_API_SUPERVISE_STOPFILE: join(dir, 'supervisor.stop'),
    PAD_API_SUPERVISE_LOG: join(dir, 'supervisor.log'),
    PAD_API_SUPERVISE_COMMAND: STAND_IN_SERVER,
    ...extra,
  };
}

test('the pad API supervisor restarts a dead listener and stays down after stop', async () => {
  const port = await freePort();
  const dir = mkdtempSync(join(tmpdir(), 'pad-api-supervise-'));
  const env = supervisedEnv(port, dir);

  try {
    const started = await run(['start'], env);
    assert.equal(started.code, 0, started.stderr);
    assert.match(started.stdout, new RegExp(`localhost:${port}`));
    assert.equal(await health(port), true);

    const first = await listenerPid(port);
    assert.ok(first, 'listener missing after start');
    process.kill(Number(first), 'SIGTERM');

    const second = await until(async () => {
      const pid = await listenerPid(port);
      if (!pid || pid === first) return '';
      return (await health(port)) ? pid : '';
    }, 15_000);
    assert.ok(second, 'listener was not replaced');
  } finally {
    await run(['stop'], env);
  }

  const stayedDown = await until(async () => ((await health(port)) ? '' : 'down'), 8_000);
  assert.equal(stayedDown, 'down');
  await new Promise((resolve) => setTimeout(resolve, 1200));
  assert.equal(await health(port), false, 'supervisor restarted after stop');
});

async function mailEnvSeen(extra) {
  const port = await freePort();
  const dir = mkdtempSync(join(tmpdir(), 'pad-api-supervise-mail-'));
  const seen = join(dir, 'mail-env');
  const env = supervisedEnv(port, dir, {
    RESEND_API_KEY: 're_test_key',
    SMTP_HOST: 'smtp.test',
    PAD_API_SUPERVISE_COMMAND: `printf '%s|%s' "$RESEND_API_KEY" "$SMTP_HOST" > '${seen}'\n${STAND_IN_SERVER}`,
    ...extra,
  });
  try {
    const started = await run(['start'], env);
    assert.equal(started.code, 0, started.stderr);
    return readFileSync(seen, 'utf8');
  } finally {
    await run(['stop'], env);
  }
}

test('the pad API supervisor starts the API with outbound mail off', async () => {
  assert.equal(await mailEnvSeen({ PAD_API_SEND_MAIL: '' }), '|');
  assert.equal(await mailEnvSeen({ PAD_API_SEND_MAIL: '1' }), 're_test_key|smtp.test');
});
