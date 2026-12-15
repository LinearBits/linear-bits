import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

const BODY_LIMIT = 512_000;
const OUTPUT_LIMIT = 256_000;
const RUN_TIMEOUT_MS = 8_000;
const require = createRequire(import.meta.url);

function defaultJavaCommand(name: 'java' | 'javac'): string {
  const candidates = [
    `/opt/homebrew/opt/openjdk/bin/${name}`,
    `/usr/local/opt/openjdk/bin/${name}`,
    `/usr/bin/${name}`,
  ];
  return candidates.find((candidate) => existsSync(candidate)) ?? name;
}

interface ExecutePayload {
  language?: string;
  files?: Array<{ name?: string; content?: string }>;
  stdin?: string;
}

interface RunPhase {
  stdout: string;
  stderr: string;
  code: number | null;
}

function isLoopback(address: string | undefined): boolean {
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1';
}

function json(response: ServerResponse, status: number, payload: unknown) {
  response.statusCode = status;
  response.setHeader('Content-Type', 'application/json');
  response.setHeader('Cache-Control', 'no-store');
  response.end(JSON.stringify(payload));
}

async function readBody(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > BODY_LIMIT) throw new Error('Request is too large');
    chunks.push(buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function sandboxProfile(writableDirectories: string[]): string {
  const writableRules = writableDirectories.map(
    (directory) => `(allow file-write* (subpath "${directory.replaceAll('"', '\\"')}"))`,
  );
  return [
    '(version 1)',
    '(deny default)',
    '(import "system.sb")',
    '(allow process-exec)',
    '(allow process-fork)',
    '(allow signal)',
    '(allow file-read*)',
    ...writableRules,
    '(deny network*)',
    '(allow sysctl-read)',
  ].join('\n');
}

export async function commandPhase(
  profilePath: string,
  cwd: string,
  command: string,
  args: string[],
  stdin: string,
  env: Record<string, string>,
  timeoutMs = RUN_TIMEOUT_MS,
): Promise<RunPhase> {
  return new Promise((resolve) => {
    const child = profilePath
      ? spawn('/usr/bin/sandbox-exec', ['-f', profilePath, command, ...args], {
          cwd,
          env: { ...process.env, ...env },
          stdio: ['pipe', 'pipe', 'pipe'],
        })
      : spawn(command, args, {
          cwd,
          env: { ...process.env, ...env },
          stdio: ['pipe', 'pipe', 'pipe'],
        });
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    let outputSize = 0;
    let timedOut = false;
    let outputExceeded = false;
    let stdinError: Error | undefined;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, timeoutMs);
    const capture = (bucket: Buffer[]) => (chunk: Buffer) => {
      outputSize += chunk.length;
      if (outputSize > OUTPUT_LIMIT) {
        outputExceeded = true;
        child.kill('SIGKILL');
        return;
      }
      bucket.push(chunk);
    };
    child.stdout.on('data', capture(stdout));
    child.stderr.on('data', capture(stderr));
    child.stdin.on('error', (error: NodeJS.ErrnoException) => {
      if (error.code !== 'EPIPE') stdinError = error;
    });
    child.on('error', (error) => {
      clearTimeout(timer);
      resolve({ stdout: '', stderr: error.message, code: 1 });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      const timeoutMessage = timedOut
        ? `Timed out after ${timeoutMs}ms`
        : outputExceeded
          ? 'Output limit exceeded'
          : '';
      resolve({
        stdout: Buffer.concat(stdout).toString('utf8'),
        stderr: timeoutMessage || stdinError?.message || Buffer.concat(stderr).toString('utf8'),
        code: timedOut || outputExceeded || stdinError ? 1 : code,
      });
    });
    child.stdin.end(stdin);
  });
}

export async function executeLocalCode(
  payload: ExecutePayload,
  options: {
    timeoutMs?: number;
    compileTimeoutMs?: number;
    runTimeoutMs?: number;
    goCommand?: string;
    pythonCommand?: string;
    javaCommand?: string;
    javacCommand?: string;
    typescriptCompilerPath?: string;
    javaRelease?: number;
    trustedReferenceCompatibility?: boolean;
  } = {},
): Promise<{
  language: string;
  version: string;
  compile?: RunPhase;
  run: RunPhase;
}> {
  if (process.platform !== 'darwin' && options.trustedReferenceCompatibility !== true) {
    throw new Error('The local sandbox runner currently requires macOS sandbox-exec.');
  }
  const language = (payload.language ?? '').trim().toLowerCase();
  const source = payload.files?.[0]?.content ?? '';
  const timeoutMs = Math.min(Math.max(options.timeoutMs ?? RUN_TIMEOUT_MS, 1_000), 60_000);
  const compileTimeoutMs = Math.min(Math.max(options.compileTimeoutMs ?? timeoutMs, 1_000), 60_000);
  const runTimeoutMs = Math.min(Math.max(options.runTimeoutMs ?? timeoutMs, 1_000), 60_000);
  const explicitCommand = (command: string | undefined, fallback: string): string => {
    if (!command) return fallback;
    if (!path.isAbsolute(command) || !existsSync(command)) {
      throw new Error(`Compatibility command must be an existing absolute path: ${command}`);
    }
    return command;
  };
  const goCommand = explicitCommand(options.goCommand, 'go');
  const pythonCommand = explicitCommand(options.pythonCommand, 'python3');
  const javaCommand = explicitCommand(options.javaCommand, defaultJavaCommand('java'));
  const javacCommand = explicitCommand(options.javacCommand, defaultJavaCommand('javac'));
  const typescriptCompilerPath = explicitCommand(
    options.typescriptCompilerPath,
    require.resolve('typescript/bin/tsc'),
  );
  const javaRelease = options.javaRelease;
  if (
    javaRelease !== undefined &&
    (!Number.isInteger(javaRelease) || javaRelease < 8 || javaRelease > 26)
  ) {
    throw new Error(`Unsupported Java release target: ${javaRelease}`);
  }
  if (!source.trim()) throw new Error('No files specified.');
  if (!['go', 'golang', 'python', 'py', 'java', 'typescript', 'ts'].includes(language)) {
    throw new Error(`Unsupported local runner language: ${language || 'unknown'}`);
  }

  const runDirectory = await realpath(await mkdtemp(path.join(tmpdir(), 'linear-learn-run-')));
  const goCacheDirectory = path.join(tmpdir(), 'linear-learn-go-build-cache');
  await mkdir(goCacheDirectory, { recursive: true });
  const resolvedGoCache = await realpath(goCacheDirectory);
  const profilePath = path.join(runDirectory, 'runner.sb');
  // Only the repository-owned compatibility gate may bypass sandbox-exec on Linux CI.
  // Learner-supplied code always follows the normal macOS sandbox-only path above.
  const commandProfilePath = process.platform === 'darwin' ? profilePath : '';
  const env = {
    HOME: runDirectory,
    TMPDIR: runDirectory,
    GOCACHE: resolvedGoCache,
    GOPATH: path.join(runDirectory, 'go-path'),
    GO111MODULE: 'off',
  };
  await writeFile(profilePath, sandboxProfile([runDirectory, resolvedGoCache]), 'utf8');

  try {
    if (language === 'go' || language === 'golang') {
      await writeFile(path.join(runDirectory, 'main.go'), source, 'utf8');
      const compile = await commandPhase(
        commandProfilePath,
        runDirectory,
        goCommand,
        ['build', '-o', 'program', 'main.go'],
        '',
        env,
        compileTimeoutMs,
      );
      if (compile.code !== 0) {
        return {
          language: 'go',
          version: 'local',
          compile,
          run: { stdout: '', stderr: '', code: null },
        };
      }
      const run = await commandPhase(
        commandProfilePath,
        runDirectory,
        path.join(runDirectory, 'program'),
        [],
        payload.stdin ?? '',
        env,
        runTimeoutMs,
      );
      return { language: 'go', version: 'local', compile, run };
    }

    if (language === 'python' || language === 'py') {
      await writeFile(path.join(runDirectory, 'main.py'), source, 'utf8');
      const run = await commandPhase(
        commandProfilePath,
        runDirectory,
        pythonCommand,
        ['-I', 'main.py'],
        payload.stdin ?? '',
        env,
        runTimeoutMs,
      );
      return { language: 'python', version: 'local', run };
    }

    if (language === 'java') {
      // Honor the caller's file name the way real Piston does. javac requires the file
      // to match a public class, so hardcoding Main.java made any learner-authored class
      // fail locally ("class Foo is public, should be declared in a file named Foo.java")
      // while the identical code ran fine against a hosted Piston.
      // Accept only a bare identifier + `.java` so a name can never escape the run dir.
      const requestedName = (payload.files?.[0]?.name ?? '').trim();
      const fileName = /^[A-Za-z_$][\w$]*\.java$/.test(requestedName) ? requestedName : 'Main.java';
      const className = fileName.slice(0, -'.java'.length);
      await writeFile(path.join(runDirectory, fileName), source, 'utf8');
      const compile = await commandPhase(
        commandProfilePath,
        runDirectory,
        javacCommand,
        [...(javaRelease === undefined ? [] : ['--release', String(javaRelease)]), fileName],
        '',
        env,
        compileTimeoutMs,
      );
      if (compile.code !== 0) {
        return {
          language: 'java',
          version: 'local',
          compile,
          run: { stdout: '', stderr: '', code: null },
        };
      }
      const run = await commandPhase(
        commandProfilePath,
        runDirectory,
        javaCommand,
        ['-cp', runDirectory, className],
        payload.stdin ?? '',
        env,
        runTimeoutMs,
      );
      return { language: 'java', version: 'local', compile, run };
    }

    await writeFile(path.join(runDirectory, 'main.ts'), source, 'utf8');
    const compile = await commandPhase(
      commandProfilePath,
      runDirectory,
      'node',
      [
        typescriptCompilerPath,
        'main.ts',
        '--target',
        'ES2022',
        '--module',
        'commonjs',
        '--skipLibCheck',
        '--outDir',
        'out',
      ],
      '',
      env,
      compileTimeoutMs,
    );
    if (compile.code !== 0) {
      return {
        language: 'typescript',
        version: 'local',
        compile,
        run: { stdout: '', stderr: '', code: null },
      };
    }
    const run = await commandPhase(
      commandProfilePath,
      runDirectory,
      'node',
      ['out/main.js'],
      payload.stdin ?? '',
      env,
      runTimeoutMs,
    );
    return { language: 'typescript', version: 'local', compile, run };
  } finally {
    await rm(runDirectory, { recursive: true, force: true });
  }
}

export function localCodeRunnerPlugin(enabled: boolean): Plugin {
  return {
    name: 'linear-learn-local-code-runner',
    apply: 'serve',
    configureServer(server) {
      if (!enabled) return;
      server.middlewares.use('/__runner/api/v2/execute', async (request, response) => {
        if (!isLoopback(request.socket.remoteAddress)) {
          json(response, 403, { message: 'The local code runner only accepts loopback requests.' });
          return;
        }
        if (request.method !== 'POST') {
          json(response, 405, { message: 'Method not allowed' });
          return;
        }
        try {
          const raw = await readBody(request);
          const payload = JSON.parse(raw) as ExecutePayload;
          json(response, 200, await executeLocalCode(payload));
        } catch (error) {
          json(response, 400, {
            message: error instanceof Error ? error.message : 'Local runner failed',
          });
        }
      });
    },
  };
}
