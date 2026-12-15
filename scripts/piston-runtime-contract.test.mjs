import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chmod, copyFile, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  buildPistonExecutionRequest,
  loadPistonContract,
  smokePistonRuntimePolicy,
} from '../linear-services/piston/scripts/smoke-runtime-policy.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pistonRoot = path.join(root, 'linear-services', 'piston');
const contractPath = path.join(pistonRoot, 'runtime-versions.env');
const checkerPath = path.join(pistonRoot, 'scripts', 'check-runtime-contract.py');
const installerPath = path.join(pistonRoot, 'scripts', 'install-runtimes.sh');

const expected = {
  go: '1.16.2',
  java: '15.0.2',
  python: '3.12.0',
  typescript: '5.0.3',
};

function run(command, args, options = {}) {
  const { input = '', ...spawnOptions } = options;
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: root, ...spawnOptions });
    let stdout = '';
    let stderr = '';
    child.stdout?.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr?.on('data', (chunk) => {
      stderr += chunk;
    });
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stdout, stderr }));
    child.stdin?.end(input);
  });
}

function runtimePayload(overrides = {}) {
  return Object.entries({ ...expected, ...overrides }).map(([language, version]) => ({
    language,
    version,
    aliases: [],
  }));
}

async function withPistonApi(runtimes, callback) {
  const installs = [];
  const server = http.createServer((request, response) => {
    if (request.method === 'POST' && request.url === '/api/v2/packages') {
      let body = '';
      request.setEncoding('utf8');
      request.on('data', (chunk) => {
        body += chunk;
      });
      request.on('end', () => {
        installs.push(JSON.parse(body));
        response.writeHead(201, { 'Content-Type': 'application/json' });
        response.end('{}');
      });
      return;
    }
    if (request.method === 'GET' && request.url === '/api/v2/runtimes') {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify(runtimes));
      return;
    }
    response.writeHead(404).end();
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  try {
    await callback(`http://127.0.0.1:${address.port}`, installs);
  } finally {
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
}

test('the canonical Piston runtime contract matches production exactly', async () => {
  const source = await readFile(contractPath, 'utf8');
  const parsed = Object.fromEntries(
    source
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#'))
      .map((line) => line.split('=')),
  );
  assert.deepEqual(parsed, {
    PISTON_GO_VERSION: expected.go,
    PISTON_JAVA_VERSION: expected.java,
    PISTON_PYTHON_VERSION: expected.python,
    PISTON_TYPESCRIPT_VERSION: expected.typescript,
  });
});

test('the runtime verifier rejects a missing, additional, or different production version', async () => {
  const valid = await run('python3', [checkerPath], {
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  assert.notEqual(valid.code, 0, 'empty stdin must fail closed');

  for (const payload of [
    runtimePayload(),
    runtimePayload({ go: '1.26.2' }),
    [...runtimePayload(), { language: 'go', version: expected.go + '.extra' }],
    runtimePayload().filter((runtime) => runtime.language !== 'java'),
  ]) {
    const result = await new Promise((resolve, reject) => {
      const child = spawn('python3', [checkerPath], { cwd: root });
      let stdout = '';
      let stderr = '';
      child.stdout.on('data', (chunk) => {
        stdout += chunk;
      });
      child.stderr.on('data', (chunk) => {
        stderr += chunk;
      });
      child.on('error', reject);
      child.on('close', (code) => resolve({ code, stdout, stderr }));
      child.stdin.end(JSON.stringify(payload));
    });
    const shouldPass = payload.length === 4 && payload[0]?.version === expected.go;
    assert.equal(result.code === 0, shouldPass, result.stderr || result.stdout);
  }
});

test('the standalone installer requests exact versions and verifies the response', async () => {
  await withPistonApi(runtimePayload(), async (baseUrl, installs) => {
    const result = await run('bash', [installerPath, baseUrl]);
    assert.equal(result.code, 0, result.stderr);
    assert.deepEqual(
      installs.sort((a, b) => a.language.localeCompare(b.language)),
      Object.entries(expected)
        .map(([language, version]) => ({ language, version }))
        .sort((a, b) => a.language.localeCompare(b.language)),
    );
  });

  await withPistonApi(runtimePayload({ python: '3.14.6' }), async (baseUrl) => {
    const result = await run('bash', [installerPath, baseUrl]);
    assert.notEqual(result.code, 0);
    assert.match(result.stderr, /python: expected only 3\.12\.0/);
  });
});

test('the digest-pinned Piston smoke sends and exercises production policy limits', async () => {
  const { runtimes, policy } = loadPistonContract();
  assert.deepEqual(runtimes, expected);
  assert.deepEqual(policy, {
    compileTimeoutMs: 8_000,
    runTimeoutMs: 3_000,
    compileMemoryBytes: 512 * 1024 * 1024,
    runMemoryBytes: 128 * 1024 * 1024,
  });
  const executions = [];
  const fetchImpl = async (url, options = {}) => {
    if (url.endsWith('/runtimes')) {
      return new Response(JSON.stringify(runtimePayload()), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    const request = JSON.parse(options.body);
    executions.push(request);
    const filename = request.files[0].name;
    const run =
      filename === 'timeout.py'
        ? { code: 124, stdout: '', stderr: '', status: 'TO' }
        : filename === 'memory.py'
          ? { code: 1, stdout: '', stderr: 'MemoryError', status: 'RE' }
          : { code: 0, stdout: 'runtime-ok\n', stderr: '', status: null };
    return new Response(JSON.stringify({ run }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  await smokePistonRuntimePolicy({ baseUrl: 'http://piston.test', fetchImpl });
  assert.equal(executions.length, 6);
  for (const request of executions) {
    assert.deepEqual(
      {
        compile_timeout: request.compile_timeout,
        compile_cpu_time: request.compile_cpu_time,
        run_timeout: request.run_timeout,
        run_cpu_time: request.run_cpu_time,
        compile_memory_limit: request.compile_memory_limit,
        run_memory_limit: request.run_memory_limit,
      },
      {
        compile_timeout: policy.compileTimeoutMs,
        compile_cpu_time: policy.compileTimeoutMs,
        run_timeout: policy.runTimeoutMs,
        run_cpu_time: policy.runTimeoutMs,
        compile_memory_limit: policy.compileMemoryBytes,
        run_memory_limit: policy.runMemoryBytes,
      },
    );
    assert.equal(request.version, runtimes[request.language]);
  }
  assert.equal(
    buildPistonExecutionRequest('go', { name: 'main.go', content: '' }).version,
    '1.16.2',
  );

  const runnerServerSource = existsSync(
    path.join(root, 'web', 'scripts', 'production-server', 'runner.mjs'),
  )
    ? path.join(root, 'web', 'scripts', 'production-server', 'runner.mjs')
    : path.join(root, 'web', 'scripts', 'productionServer.mjs');
  const policySources = await Promise.all([
    readFile(runnerServerSource, 'utf8'),
    readFile(path.join(root, 'web', 'scripts', 'judgeServer.mjs'), 'utf8'),
    readFile(path.join(root, 'web', 'src', 'lib', 'run', 'pistonRunner.ts'), 'utf8'),
  ]);
  for (const source of policySources) {
    const compact = source.replaceAll('_', '').replaceAll(/\s/g, '');
    assert.match(compact, /compileTimeoutMs:8000/);
    assert.match(compact, /runTimeoutMs:3000/);
    assert.match(compact, /compileMemoryBytes:512\*1024\*1024/);
    assert.match(compact, /runMemoryBytes:128\*1024\*1024/);
  }
});

test('local release gate, deploy, and Linode consume canonical runtime evidence before release wiring', async () => {
  const [makefile, learnPackage, linode, installer, docs, pin, pistonReadme] = await Promise.all([
    readFile(path.join(root, 'Makefile'), 'utf8'),
    readFile(path.join(root, 'web', 'package.json'), 'utf8'),
    readFile(path.join(pistonRoot, 'scripts', 'linode-deploy.sh'), 'utf8'),
    readFile(installerPath, 'utf8'),
    readFile(path.join(root, 'docs', 'RELEASE_CHECKLIST.md'), 'utf8'),
    readFile(path.join(pistonRoot, 'upstream-image.txt'), 'utf8'),
    readFile(path.join(pistonRoot, 'README.md'), 'utf8'),
  ]);
  assert.match(makefile, /check-runner-compat-attestation/);
  assert.match(
    makefile,
    /git ls-files --error-unmatch web\/server\/judge\/generated\/runner-compatibility-attestation\.json/,
  );
  assert.match(
    makefile,
    /git diff --exit-code -- web\/server\/judge\/generated\/runner-compatibility-attestation\.json/,
  );
  assert.match(learnPackage, /check:runner-compat-attestation/);
  assert.match(learnPackage, /check:runner-production-compat/);
  const attestationSource = await readFile(
    path.join(root, 'web', 'scripts', 'runnerCompatibilityAttestation.mts'),
    'utf8',
  );
  assert.match(attestationSource, /--explain/);
  assert.match(attestationSource, /Never edit inputDigest by hand/);
  assert.match(attestationSource, /EXPLICIT_CONTRACT_INPUTS/);
  assert.doesNotMatch(attestationSource, /treeInputs/);
  assert.doesNotMatch(attestationSource, /'web\/src\/content\/_generated'/);
  assert.doesNotMatch(attestationSource, /'web\/scripts\/judgeServer\.mjs'/);
  assert.match(pin.trim(), /^ghcr\.io\/engineer-man\/piston@sha256:[a-f0-9]{64}$/);
  assert.doesNotMatch(installer, /"version":"\*"/);
  assert.doesNotMatch(linode, /"version":"\*"/);
  assert.match(linode, /@unsupported not path \/api\/v2\/execute \/api\/v2\/runtimes/);
  assert.match(linode, /respond @unsupported/);
  assert.match(
    linode,
    /PISTON_SMOKE_AUTH_TOKEN="\$auth" node "\$ROOT\/scripts\/smoke-runtime-policy\.mjs" "\$\{url%\/api\/v2\}"/,
  );
  assert.match(linode, /upstream-image\.txt/);
  const wireOnly = linode.slice(
    linode.indexOf('if [[ "$WIRE_ONLY"'),
    linode.indexOf('AUTH_TOKEN="$(generate_auth_token)"'),
  );
  assert.ok(wireOnly.indexOf('verify_runner') < wireOnly.indexOf('wire_railway'));
  for (const version of Object.values(expected))
    assert.match(docs, new RegExp(version.replaceAll('.', '\\.')));
  assert.match(docs, /make check/);
  assert.match(docs, /check:runner-production-compat/);
  assert.match(docs, /--write-attestation/);
  assert.match(docs, /--explain/);
  assert.match(docs, /Commit N is releasable only when its checkout already contains/);
  assert.doesNotMatch(docs, /gh run download/);
  assert.doesNotMatch(docs, /production-ci\.yml/);
  assert.match(pistonReadme, /make check/);
  assert.match(pistonReadme, /check:runner-production-compat/);
  assert.match(pistonReadme, /smoke-runtime-policy\.mjs/);
});

test('runner wiring stages the same session secret on the API and Learn hub', async () => {
  const source = await readFile(path.join(pistonRoot, 'scripts/linode-deploy.sh'), 'utf8');
  const wire = source.slice(
    source.indexOf('wire_railway() {'),
    source.indexOf('verify_runner() {'),
  );
  const result = await run('bash', [
    '-c',
    `
set -euo pipefail
PAD_ROOT="$PWD"
APP_SERVICE=linearbits-app
RAILWAY_TARGET_ENVIRONMENT=development
need_cmd() { :; }
railway() {
  if [[ "$3" == RUNNER_SESSION_SECRET ]]; then
    [[ "$(cat)" == fake-session-secret ]]
    printf '%s\\n' "$*" >&2
  elif [[ "$3" == CODE_RUNNER_AUTH_TOKEN ]]; then
    [[ "$(cat)" == fake-gateway-token ]]
  fi
}
${wire}
wire_railway https://runner.example.invalid/api/v2 fake-gateway-token fake-session-secret
`,
  ]);
  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(
    result.stderr.trim().split('\n'),
    ['linearbits-app'].map(
      (service) =>
        `variables set RUNNER_SESSION_SECRET --stdin --project linear-pad-learn --environment development --service ${service} --skip-deploys`,
    ),
  );
});

test('the Linode Piston daemon starts with the canonical policy as its own limit ceiling', async () => {
  const source = await readFile(path.join(pistonRoot, 'scripts/linode-deploy.sh'), 'utf8');
  const fn = source.slice(
    source.indexOf('piston_limit_env() {'),
    source.indexOf('PISTON_LIMIT_ENV="$(piston_limit_env)"'),
  );
  assert.ok(fn.length > 0, 'piston_limit_env() not found');
  const limits = (pistonDir) =>
    run('bash', [
      '-c',
      `set -euo pipefail\nROOT=${JSON.stringify(pistonDir)}\n${fn}\npiston_limit_env`,
    ]);

  const policy = loadPistonContract().policy;
  const ok = await limits(pistonRoot);
  assert.equal(ok.code, 0, ok.stderr);
  assert.equal(
    ok.stdout.trim(),
    [
      `PISTON_COMPILE_TIMEOUT=${policy.compileTimeoutMs}`,
      `PISTON_COMPILE_CPU_TIME=${policy.compileTimeoutMs}`,
      `PISTON_RUN_TIMEOUT=${policy.runTimeoutMs}`,
      `PISTON_RUN_CPU_TIME=${policy.runTimeoutMs}`,
      `PISTON_COMPILE_MEMORY_LIMIT=${policy.compileMemoryBytes}`,
      `PISTON_RUN_MEMORY_LIMIT=${policy.runMemoryBytes}`,
      'PISTON_DISABLE_NETWORKING=true',
    ].join(' '),
  );

  const scratch = await mkdtemp(path.join(os.tmpdir(), 'piston-limits-'));
  await writeFile(
    path.join(scratch, 'execution-policy.json'),
    JSON.stringify({ ...policy, runMemoryBytes: -1 }),
  );
  const unlimited = await limits(scratch);
  assert.notEqual(unlimited.code, 0, 'an unlimited run memory policy was accepted');
  assert.match(unlimited.stderr, /runMemoryBytes must be a positive integer/);

  assert.ok(source.includes(String.raw`printf 'PISTON_LIMIT_ENV=%q\n' "$PISTON_LIMIT_ENV"`));
  const launch = source.match(/^limit_args=\(\)[\s\S]*?^fi$/m)?.[0];
  assert.ok(launch, 'missing container start and retry');
  const retry = await run('bash', ['-s'], {
    input: `set -euo pipefail
      PATH=/nonexistent
      PISTON_LIMIT_ENV=${JSON.stringify(ok.stdout.trim())}
      PISTON_CONTAINER_MEMORY=1g
      PISTON_CONTAINER_PIDS_LIMIT=256
      PISTON_IMAGE=fixture
      attempts=0
      docker() {
        [[ "$1" == run ]] || return 0
        printf '%s\\n' "$*"
        (( ++attempts == 2 ))
      }
      ${launch}
    `,
  });
  assert.equal(retry.code, 0, retry.stderr);
  const attempts = retry.stdout.trim().split('\n');
  assert.equal(attempts.length, 2);
  for (const attempt of attempts) {
    for (const pair of ok.stdout.trim().split(' ')) {
      assert.ok(attempt.includes(` -e ${pair} `), `missing ${pair} on container start`);
    }
  }
});

test('release documentation names the manual make check gate and only existing checklists', async () => {
  const [deploy, releaseChecklist, readme, architecture] = await Promise.all([
    readFile(path.join(root, 'docs', 'DEPLOYMENT.md'), 'utf8'),
    readFile(path.join(root, 'docs', 'RELEASE_CHECKLIST.md'), 'utf8'),
    readFile(path.join(root, 'README.md'), 'utf8'),
    readFile(path.join(root, 'docs', 'ARCHITECTURE.md'), 'utf8'),
  ]);
  assert.match(deploy, /make check/);
  // `make check` is no longer ON the deploy path, so the docs have to say when
  // to run it by hand or nobody ever will.
  assert.match(deploy, /run it\s+by hand|by hand\s+before a production ship/i);
  assert.match(releaseChecklist, /make check/);
  assert.doesNotMatch(deploy, /production-ci\.yml|SIBLING_REPOS_TOKEN/);
  assert.doesNotMatch(deploy, /LINEAR_(?:ASSET|BACKEND)_TOKEN|release\.yml/);
  assert.doesNotMatch(releaseChecklist, /production-ci\.yml|Pad API CI|SIBLING_REPOS_TOKEN/);
  for (const source of [releaseChecklist, readme, architecture]) {
    assert.doesNotMatch(source, /visual-qa-checklist\.md/);
  }
});

/** The piston tree (pin, Dockerfile, scripts) plus a compose file, in a scratch root. */
async function scratchPistonTree({ compose } = {}) {
  const scratch = await mkdtemp(path.join(os.tmpdir(), 'piston-scripts-'));
  const piston = path.join(scratch, 'linear-services', 'piston');
  await mkdir(path.join(piston, 'scripts'), { recursive: true });
  for (const file of ['upstream-image.txt', 'Dockerfile', 'runtime-versions.env']) {
    await copyFile(path.join(pistonRoot, file), path.join(piston, file));
  }
  for (const file of ['check-image-pin.sh', 'linode-deploy.sh']) {
    await copyFile(path.join(pistonRoot, 'scripts', file), path.join(piston, 'scripts', file));
    await chmod(path.join(piston, 'scripts', file), 0o755);
  }
  await writeFile(
    path.join(scratch, 'docker-compose.yml'),
    compose ?? (await readFile(path.join(root, 'docker-compose.yml'), 'utf8')),
  );
  return { scratch, piston };
}

test('the image pin gate refuses any tag or a second digest, not just :latest', async () => {
  const pin = (await readFile(path.join(pistonRoot, 'upstream-image.txt'), 'utf8')).trim();
  const ok = await scratchPistonTree();
  const passing = await run(path.join(ok.piston, 'scripts', 'check-image-pin.sh'), []);
  assert.equal(passing.code, 0, passing.stderr);

  const stale = `ghcr.io/engineer-man/piston@sha256:${'0'.repeat(64)}`;
  for (const extra of ['ghcr.io/engineer-man/piston:3.1.1', stale]) {
    const tree = await scratchPistonTree({
      compose: `services:\n  piston:\n    image: ${pin}\n  piston-old:\n    image: ${extra}\n`,
    });
    const result = await run(path.join(tree.piston, 'scripts', 'check-image-pin.sh'), []);
    assert.notEqual(result.code, 0, `${extra} passed the pin gate`);
  }
});

test('Linode --destroy fails when the API cannot list instances instead of reporting none', async () => {
  const { piston, scratch } = await scratchPistonTree();
  const bin = path.join(scratch, 'bin');
  const calls = path.join(scratch, 'calls.log');
  await mkdir(bin);
  // A curl that answers like the Linode API: -o <file> gets the body, stdout the status.
  await writeFile(
    path.join(bin, 'curl'),
    `#!/usr/bin/env bash
out=""; method=GET; url=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    -o) out="$2"; shift 2 ;;
    -X) method="$2"; shift 2 ;;
    -w|-H|--data|--connect-timeout|--max-time) shift 2 ;;
    *) url="$1"; shift ;;
  esac
done
printf '%s %s\\n' "$method" "$url" >> ${JSON.stringify(calls)}
if [[ "$method" == GET ]]; then
  printf '%s' "$FAKE_LIST_BODY" > "$out"; printf '%s' "$FAKE_LIST_STATUS"
else
  printf '{}' > "$out"; printf 200
fi
`,
  );
  for (const name of ['ssh', 'openssl'])
    await writeFile(path.join(bin, name), '#!/usr/bin/env bash\n');
  for (const name of ['curl', 'ssh', 'openssl']) await chmod(path.join(bin, name), 0o755);
  const destroy = (status, body) =>
    run(path.join(piston, 'scripts', 'linode-deploy.sh'), ['--destroy'], {
      env: {
        ...process.env,
        PATH: `${bin}:${process.env.PATH}`,
        LINODE_TOKEN: 'test-token-not-real',
        FAKE_LIST_STATUS: status,
        FAKE_LIST_BODY: body,
      },
    });

  const outage = await destroy('500', '{"errors":[{"reason":"server error"}]}');
  assert.notEqual(outage.code, 0, 'an API failure must not read as "does not exist"');
  assert.doesNotMatch(outage.stdout, /does not exist/);

  const none = await destroy('200', '{"data":[]}');
  assert.equal(none.code, 0, none.stderr);
  assert.match(none.stdout, /does not exist/);

  const found = await destroy(
    '200',
    '{"data":[{"id":42,"label":"linear-pad-piston","ipv4":["1.2.3.4"]}]}',
  );
  assert.equal(found.code, 0, found.stderr);
  assert.match(
    await readFile(calls, 'utf8'),
    /DELETE https:\/\/api\.linode\.com\/v4\/linode\/instances\/42/,
  );
});
