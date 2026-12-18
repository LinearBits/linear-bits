import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { catalogR2Object } from '../lib/remote-proof.mjs';
import { verifyInventory, verifyRemoteBytes } from '../portable/catalog-inventory.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/**
 * A read-back worth retrying: our own timeout, or Cloudflare's API answering
 * code 10001 ("We encountered an internal error. Please try again.").
 */
export function isTransientR2ReadError(error) {
  const text = String(error);
  return text.includes('timed out after') || /"code":\s*10001\b/.test(text);
}

/**
 * wrangler@4 defaults `r2 object put` to local Miniflare. Production catalog
 * bytes must go to the remote bucket (`--remote`). `-y` skips the R2 Data
 * Catalog confirmation prompt so unattended publish can finish.
 *
 * @param {string} localPath
 * @param {string} r2Key under catalog/ (no bucket prefix)
 */
export function contentTypeForCatalogPath(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.mp4') return 'video/mp4';
  if (ext === '.gif') return 'image/gif';
  if (ext === '.png') return 'image/png';
  return 'image/webp';
}

export function wranglerPutCommand(localPath, r2Key, env = process.env) {
  const invocation = wranglerBaseInvocation();
  const contentType = contentTypeForCatalogPath(localPath);
  return {
    command: invocation.command,
    args: [
      ...invocation.args,
      'r2',
      'object',
      'put',
      catalogR2Object(r2Key, env),
      `--file=${localPath}`,
      `--content-type=${contentType}`,
      '--remote',
      '-y',
    ],
  };
}

export function wranglerGetCommand(outputPath, r2Key, env = process.env) {
  const invocation = wranglerBaseInvocation();
  // `r2 object get` has no -y/--force (unlike put); wrangler@4 rejects unknown args.
  return {
    command: invocation.command,
    args: [
      ...invocation.args,
      'r2',
      'object',
      'get',
      catalogR2Object(r2Key, env),
      `--file=${outputPath}`,
      '--remote',
    ],
  };
}

function wranglerBaseInvocation() {
  const override = (process.env.WRANGLER_BIN || '').trim();
  if (override) return { command: override, args: [] };
  return { command: 'npx', args: ['--yes', 'wrangler@4'] };
}

function wranglerPathEnv() {
  // wrangler@4 needs Node ≥ 22. Prefer the newest nvm Node ≥22 when present.
  const nvmRoot = path.join(process.env.HOME || '', '.nvm/versions/node');
  if (existsSync(nvmRoot)) {
    const versions = readdirSync(nvmRoot)
      .filter((name) => /^v(2[2-9]|[3-9]\d)\./.test(name))
      .sort()
      .reverse();
    for (const ver of versions) {
      const bin = path.join(nvmRoot, ver, 'bin');
      if (existsSync(path.join(bin, 'node'))) {
        return `${bin}:${process.env.PATH || ''}`;
      }
    }
  }
  return process.env.PATH;
}

/**
 * @param {string} localPath
 * @param {string} r2Key under catalog/
 * @param {{ dryRun: boolean, wranglerCwd: string, skip: boolean }} opts
 */
export function uploadObject(localPath, r2Key, opts) {
  const remote = `catalog/${r2Key}`;
  if (opts.skip) {
    return Promise.resolve({ uploaded: false, skipped: true, dryRun: false, key: r2Key });
  }
  if (opts.dryRun) {
    console.log(`[dry-run] put ${remote} <= ${path.relative(repoRoot, localPath)}`);
    return Promise.resolve({ uploaded: false, skipped: false, dryRun: true, key: r2Key });
  }

  const invocation = wranglerPutCommand(localPath, remote);
  return runWrangler(invocation, {
    cwd: opts.wranglerCwd,
    timeoutMs: opts.timeoutMs,
    label: `wrangler r2 put for ${remote}`,
  }).then(() => ({ uploaded: true, skipped: false, dryRun: false, key: r2Key }));
}

function downloadR2Object(outputPath, r2Key, opts) {
  const invocation = wranglerGetCommand(outputPath, r2Key);
  return runWrangler(invocation, {
    cwd: opts.wranglerCwd,
    timeoutMs: opts.timeoutMs,
    label: `wrangler r2 get for catalog/${r2Key}`,
  });
}

function terminateWranglerProcess(child, signal) {
  if (child.pid && process.platform !== 'win32') {
    try {
      process.kill(-child.pid, signal);
      return;
    } catch {
      // The process may have exited between the timeout and the signal.
    }
  }
  child.kill(signal);
}

function appendBoundedOutput(current, chunk) {
  const combined = current + String(chunk);
  return combined.length > 65_536 ? combined.slice(-65_536) : combined;
}

function runWrangler(invocation, opts) {
  const timeoutMs = Number(opts.timeoutMs);
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    return Promise.reject(new Error(`invalid Wrangler timeout for ${opts.label}`));
  }
  return new Promise((resolve, reject) => {
    const child = spawn(invocation.command, invocation.args, {
      cwd: opts.cwd,
      encoding: 'utf8',
      detached: process.platform !== 'win32',
      shell: false,
      env: { ...process.env, PATH: wranglerPathEnv() },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stderr = '';
    let stdout = '';
    let timedOut = false;
    let settled = false;
    let killTimer;
    const finish = (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearTimeout(killTimer);
      if (error) reject(error);
      else resolve();
    };
    const timer = setTimeout(() => {
      timedOut = true;
      terminateWranglerProcess(child, 'SIGTERM');
      killTimer = setTimeout(() => terminateWranglerProcess(child, 'SIGKILL'), 5_000);
    }, timeoutMs);
    child.stderr?.on('data', (chunk) => {
      stderr = appendBoundedOutput(stderr, chunk);
    });
    child.stdout?.on('data', (chunk) => {
      stdout = appendBoundedOutput(stdout, chunk);
    });
    child.on('error', (error) => {
      finish(error);
    });
    child.on('close', (status) => {
      if (timedOut) {
        finish(new Error(`${opts.label} timed out after ${timeoutMs}ms`));
        return;
      }
      if (status !== 0) {
        const err = (stderr || stdout || '').trim();
        finish(new Error(`${opts.label} failed: ${err || `exit ${status}`}`));
        return;
      }
      finish();
    });
  });
}

export async function verifyR2OriginInventory(assets, options = {}) {
  const scratch = mkdtempSync(path.join(tmpdir(), 'linearbits-r2-proof-'));
  const requestedRetries = Number(options.retries ?? 2);
  const retries = Number.isInteger(requestedRetries)
    ? Math.max(0, Math.min(2, requestedRetries))
    : 2;
  try {
    return await verifyInventory(
      assets,
      { ...options, concurrency: options.concurrency || 4 },
      async (entry, index) => {
        const outputPath = path.join(scratch, `${index}.bin`);
        try {
          for (let attempt = 0; ; attempt += 1) {
            try {
              await downloadR2Object(outputPath, entry.key, {
                wranglerCwd: options.wranglerCwd || process.cwd(),
                timeoutMs: Number(options.timeoutMs || 60_000),
              });
              break;
            } catch (error) {
              if (attempt >= retries || !isTransientR2ReadError(error)) throw error;
              rmSync(outputPath, { force: true });
              await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
            }
          }
          const bytes = readFileSync(outputPath);
          return verifyRemoteBytes(bytes, entry, { strictCase: true });
        } finally {
          rmSync(outputPath, { force: true });
        }
      },
    );
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
