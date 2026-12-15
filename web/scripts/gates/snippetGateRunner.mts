import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { availableParallelism, homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const learnRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const cacheDir = join(learnRoot, 'node_modules', '.cache', 'linear-learn-gates');

function gateCacheFile(gateId: string): string {
  const safeId = gateId.replace(/[^A-Za-z0-9_.-]+/g, '_');
  return join(cacheDir, `snippet-gate-${safeId}-v1.json`);
}

function bootstrapLocalSdkPath(): void {
  const sdkRoot = join(homedir(), 'sdk');
  if (!existsSync(sdkRoot)) return;
  try {
    const entries = readdirSync(sdkRoot).sort();
    const extraBins: string[] = [];
    for (const entry of entries) {
      const binDir = join(sdkRoot, entry, 'bin');
      if (existsSync(binDir)) extraBins.push(binDir);
    }
    if (extraBins.length > 0) {
      process.env.PATH = `${process.env.PATH ?? ''}:${extraBins.join(':')}`;
    }
  } catch {
    // Ignore SDK directory read errors
  }
}

bootstrapLocalSdkPath();

export function snippetGateConcurrency(): number {
  return Math.min(8, Math.max(2, availableParallelism()));
}

export function computeSnippetGateDigest(
  gateId: string,
  payload: unknown,
  gateModuleUrl: string,
): string {
  return createHash('sha256')
    .update(`snippet-gate-v1:${gateId}\0`)
    .update(readFileSync(fileURLToPath(import.meta.url)))
    .update('\0')
    .update(readFileSync(fileURLToPath(gateModuleUrl)))
    .update('\0')
    .update(JSON.stringify(payload))
    .digest('hex');
}

export function readSnippetGateCache(gateId: string, expectedDigest: string): string | null {
  if (process.env.FORCE_SNIPPET_GATES === '1') return null;
  try {
    const file = gateCacheFile(gateId);
    if (!existsSync(file)) return null;
    const entry = JSON.parse(readFileSync(file, 'utf8')) as {
      digest?: string;
      summary?: string;
    };
    if (entry && entry.digest === expectedDigest && typeof entry.summary === 'string') {
      return entry.summary;
    }
  } catch {
    // Ignore cache read failures
  }
  return null;
}

export function writeSnippetGateCache(gateId: string, digest: string, summary: string): void {
  try {
    const file = gateCacheFile(gateId);
    mkdirSync(dirname(file), { recursive: true });
    const tempFile = `${file}.${process.pid}.tmp`;
    writeFileSync(
      tempFile,
      `${JSON.stringify({ digest, summary, updatedAt: new Date().toISOString() }, null, 2)}\n`,
      'utf8',
    );
    renameSync(tempFile, file);
  } catch {
    // Ignore cache write failures
  }
}

export interface AsyncCommandResult {
  status: number | null;
  stdout: string;
  stderr: string;
  error?: Error;
}

export function runCommandAsync(
  command: string,
  args: string[],
  options: { cwd?: string; env?: NodeJS.ProcessEnv; timeoutMs?: number } = {},
): Promise<AsyncCommandResult> {
  return new Promise((resolvePromise) => {
    const child = spawn(command, args, {
      cwd: options.cwd,
      env: options.env ?? process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    let settled = false;
    const timeoutMs = options.timeoutMs ?? 60_000;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill('SIGKILL');
      resolvePromise({
        status: null,
        stdout,
        stderr,
        error: new Error(`Timed out after ${timeoutMs}ms`),
      });
    }, timeoutMs);

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk: string) => {
      stderr += chunk;
    });
    child.on('error', (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolvePromise({ status: null, stdout, stderr, error });
    });
    child.on('close', (status) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolvePromise({ status, stdout, stderr });
    });
  });
}

export async function mapConcurrent<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, async () => {
      for (;;) {
        const index = nextIndex;
        nextIndex += 1;
        if (index >= items.length) return;
        results[index] = await worker(items[index]!, index);
      }
    }),
  );
  return results;
}
