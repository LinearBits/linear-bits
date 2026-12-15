#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const pistonRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function fail(message) {
  throw new Error(message);
}

export function parseRuntimeEnvText(text) {
  return Object.fromEntries(
    String(text || '')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#'))
      .map((line) => {
        const eq = line.indexOf('=');
        if (eq <= 0) fail(`Malformed runtime-versions.env entry: ${line}`);
        const key = line.slice(0, eq).trim();
        let val = line.slice(eq + 1).trim();
        if (
          (val.startsWith('"') && val.endsWith('"')) ||
          (val.startsWith("'") && val.endsWith("'"))
        ) {
          val = val.slice(1, -1);
        }
        return [key, val];
      }),
  );
}

export function loadPistonContract() {
  const runtimeValues = parseRuntimeEnvText(
    readFileSync(resolve(pistonRoot, 'runtime-versions.env'), 'utf8'),
  );
  const runtimes = {
    go: runtimeValues.PISTON_GO_VERSION,
    java: runtimeValues.PISTON_JAVA_VERSION,
    python: runtimeValues.PISTON_PYTHON_VERSION,
    typescript: runtimeValues.PISTON_TYPESCRIPT_VERSION,
  };
  if (Object.values(runtimes).some((version) => !version)) fail('Runtime contract is incomplete');
  const policy = JSON.parse(readFileSync(resolve(pistonRoot, 'execution-policy.json'), 'utf8'));
  return { runtimes, policy };
}

const samples = {
  go: {
    name: 'main.go',
    content: 'package main\nimport "fmt"\nfunc main() { fmt.Println("runtime-ok") }\n',
  },
  java: {
    name: 'Main.java',
    content:
      'public class Main { public static void main(String[] args) { System.out.println("runtime-ok"); } }\n',
  },
  python: { name: 'main.py', content: 'print("runtime-ok")\n' },
  typescript: {
    name: 'main.ts',
    content: 'const value: string = "runtime-ok"; console.log(value);\n',
  },
};

export function buildPistonExecutionRequest(language, file, contract = loadPistonContract()) {
  const version = contract.runtimes[language];
  if (!version) fail(`Unsupported Piston smoke language: ${language}`);
  const policy = contract.policy;
  return {
    language,
    version,
    files: [file],
    stdin: '',
    args: [],
    compile_timeout: policy.compileTimeoutMs,
    compile_cpu_time: policy.compileTimeoutMs,
    run_timeout: policy.runTimeoutMs,
    run_cpu_time: policy.runTimeoutMs,
    compile_memory_limit: policy.compileMemoryBytes,
    run_memory_limit: policy.runMemoryBytes,
  };
}

function validateInstalledRuntimes(payload, expected) {
  if (!Array.isArray(payload)) fail('Piston runtimes response must be an array');
  for (const [language, version] of Object.entries(expected)) {
    const versions = payload
      .filter((runtime) => runtime?.language === language)
      .map((runtime) => runtime.version)
      .sort();
    if (versions.length !== 1 || versions[0] !== version) {
      fail(
        `${language} runtime mismatch: expected only ${version}, found ${versions.join(', ') || 'none'}`,
      );
    }
  }
}

async function responseJson(response, label) {
  // Read as text first: the Caddy front answers 401 with plain "Unauthorized",
  // and response.json() turned that into a bare SyntaxError with no status.
  const text = await response.text();
  if (!response.ok) fail(`${label} failed (HTTP ${response.status}): ${text.slice(0, 500)}`);
  try {
    return JSON.parse(text);
  } catch {
    return fail(`${label} returned a non-JSON body (HTTP ${response.status}): ${text.slice(0, 500)}`);
  }
}

export async function smokePistonRuntimePolicy({
  baseUrl,
  fetchImpl = globalThis.fetch,
  authToken = '',
}) {
  const contract = loadPistonContract();
  const headers = authToken ? { Authorization: `Bearer ${authToken}` } : {};
  const runtimesResponse = await fetchImpl(`${baseUrl}/api/v2/runtimes`, {
    headers,
    signal: AbortSignal.timeout(30_000),
  });
  validateInstalledRuntimes(
    await responseJson(runtimesResponse, 'Piston runtimes lookup'),
    contract.runtimes,
  );

  const execute = async (language, file) => {
    const request = buildPistonExecutionRequest(language, file, contract);
    const response = await fetchImpl(`${baseUrl}/api/v2/execute`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(30_000),
    });
    return { request, result: await responseJson(response, `${language} execution`) };
  };

  for (const [language, file] of Object.entries(samples)) {
    const { result } = await execute(language, file);
    if (result.run?.code !== 0 || result.run?.stdout?.trim() !== 'runtime-ok') {
      fail(`${language} exact-runtime smoke failed: ${JSON.stringify(result)}`);
    }
  }

  const timeoutProbe = await execute('python', {
    name: 'timeout.py',
    content: 'while True:\n    pass\n',
  });
  if (timeoutProbe.result.run?.code === 0 || timeoutProbe.result.run?.status !== 'TO') {
    fail(`Piston run-timeout policy was not enforced: ${JSON.stringify(timeoutProbe.result)}`);
  }

  const memoryProbe = await execute('python', {
    name: 'memory.py',
    content: 'blob = bytearray(256 * 1024 * 1024)\nprint(len(blob))\n',
  });
  if (memoryProbe.result.run?.code === 0) {
    fail(`Piston run-memory policy was not enforced: ${JSON.stringify(memoryProbe.result)}`);
  }

  console.log(
    `Piston runtime/policy smoke OK: ${Object.entries(contract.runtimes)
      .map(([language, version]) => `${language}=${version}`)
      .join(', ')}`,
  );
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  const baseUrl = (process.argv[2] || 'http://127.0.0.1:2000').replace(/\/$/, '');
  smokePistonRuntimePolicy({
    baseUrl,
    authToken: process.env.PISTON_SMOKE_AUTH_TOKEN || '',
  }).catch((error) => {
    console.error(`ERROR: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
}
