#!/usr/bin/env node

import { createHash, createHmac, randomBytes } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { memoryLanguagePath } from '../../web/scripts/lib/memoryLanguage.mjs';
import {
  FREE_PRACTICE_ITEM_IDS,
  MEMORY_ROOM_ROW_COUNT,
  REQUIRED_MIGRATION,
  REQUIRED_SEEDS,
} from '../release/backend-release-readiness.mjs';
import { verifyCatalogImage } from '../assets/catalog-runtime.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const EXPECTED_NODE = 'v24.19.0';
const timeoutMs = Number(process.env.LEARN_DOCTOR_TIMEOUT_MS) || 8_000;
const results = [];
const learnRequire = createRequire(path.join(ROOT, 'web/package.json'));

function result(name, ok, detail, required = true) {
  results.push({ name, ok, detail, required });
  const state = ok ? 'ok' : required ? 'fail' : 'unavailable';
  process.stdout.write(`[${state}] ${name}: ${detail}\n`);
}

function parseEnvFile(file) {
  if (!existsSync(file)) return {};
  const parsed = {};
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const separator = trimmed.indexOf('=');
    if (separator <= 0) continue;
    const key = trimmed.slice(0, separator).trim();
    const value = trimmed.slice(separator + 1).trim();
    if (key && value) parsed[key] = value;
  }
  return parsed;
}

async function fetchWithTimeout(url, init, limitMs = timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), limitMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function httpCheck(name, url, validate, required = true) {
  try {
    const response = await fetchWithTimeout(url);
    let body = null;
    const type = response.headers.get('content-type') ?? '';
    if (type.includes('application/json')) body = await response.json();
    const validation = validate(response, body);
    result(name, validation.ok, validation.detail, required);
  } catch (error) {
    result(name, false, error instanceof Error ? error.message : String(error), required);
  }
}

async function jsonPostCheck(name, url, payload, validate, options = {}) {
  const { headers = {}, required = true, limitMs = timeoutMs } = options;
  try {
    const response = await fetchWithTimeout(
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(payload),
      },
      limitMs,
    );
    const body = response.headers.get('content-type')?.includes('application/json')
      ? await response.json()
      : null;
    const validation = validate(response, body);
    result(name, validation.ok, validation.detail, required);
  } catch (error) {
    result(name, false, error instanceof Error ? error.message : String(error), required);
  }
}

export function validatePadReadiness(response, body) {
  const migration = body?.migration;
  const seeds = body?.requiredSeeds ?? {};
  const staleSeeds = REQUIRED_SEEDS.filter((name) => seeds[name]?.current !== true);
  const memoryRooms = seeds.memory_rooms;
  const freePractice = body?.freePractice;
  const validMigrationCounts =
    Number.isInteger(migration?.requiredCount) &&
    migration.requiredCount > 0 &&
    Number.isInteger(migration?.appliedCount) &&
    migration.appliedCount === migration.requiredCount;
  const migrationCurrent =
    migration?.current === true &&
    migration?.requiredMax === REQUIRED_MIGRATION &&
    migration?.appliedMax === migration.requiredMax &&
    migration?.databaseMax === migration.requiredMax &&
    validMigrationCounts &&
    migration?.checksumTracking === true &&
    ['pending', 'drifted', 'unverified', 'unexpected'].every(
      (key) =>
        Object.prototype.hasOwnProperty.call(migration ?? {}, key) &&
        (migration[key] === null || (Array.isArray(migration[key]) && migration[key].length === 0)),
    );
  const freeCount = FREE_PRACTICE_ITEM_IDS.length;
  const referencePolicyRequired = body?.freePracticeReferenceRequired !== false;
  const referencePolicyCurrent =
    freePractice?.current === true &&
    freePractice?.itemCount === freeCount &&
    freePractice?.uniqueCount === freeCount &&
    freePractice?.publishedCount === freeCount &&
    freePractice?.itemIds?.length === freeCount;
  const freePracticeCurrent = !referencePolicyRequired || referencePolicyCurrent;
  return {
    ok:
      response.ok &&
      body?.ok === true &&
      body?.database === 'ok' &&
      migrationCurrent &&
      staleSeeds.length === 0 &&
      memoryRooms?.rowCount === MEMORY_ROOM_ROW_COUNT &&
      freePracticeCurrent,
    detail: `HTTP ${response.status}; ${body && body.release === undefined && body.migration === undefined ? 'lifecycle detail hidden (the API shows it only to a local caller or an admin session); ' : ''}database=${body?.database ?? 'unavailable'}; migration=${migration?.requiredMax ?? 'unavailable'} current=${migrationCurrent}; migration counts=${Number.isInteger(migration?.appliedCount) ? migration.appliedCount : 'unavailable'}/${Number.isInteger(migration?.requiredCount) ? migration.requiredCount : 'unavailable'}; stale seeds=${staleSeeds.length}; Memory Rooms=${memoryRooms?.rowCount ?? 'unavailable'}; free practice=${freePractice?.itemCount ?? 'unavailable'} current=${freePracticeCurrent}`,
  };
}

export function validatePadMLReadiness(response, body) {
  const capabilities = body?.capabilities;
  return {
    ok:
      response.ok &&
      body?.ready === true &&
      body?.mode === 'deterministic' &&
      Array.isArray(capabilities) &&
      capabilities.length > 0,
    detail: `HTTP ${response.status}; mode=${body?.mode ?? 'unavailable'}; capabilities=${capabilities?.length ?? 0}`,
  };
}

export function validatePadMLCodelang(response, body) {
  return {
    ok: response.ok && body?.lang === 'typescript' && body?.engine === 'rules',
    detail: `HTTP ${response.status}; lang=${body?.lang ?? 'unavailable'}; engine=${body?.engine ?? 'unavailable'}`,
  };
}

export function mintCollabToken(secret, documentName, now = Date.now()) {
  const claims = {
    sub: 'learn-doctor',
    doc: documentName,
    exp: Math.floor(now / 1000) + 5 * 60,
    v: 1,
  };
  const body = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const signature = createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${signature}`;
}

function normalizedSessionCookie(value) {
  const cookie = String(value ?? '').trim();
  if (!cookie) return '';
  return cookie.includes('=') ? cookie : `linear_pad_session=${cookie}`;
}

export async function hocusToken(apiUrl, learnUrl, documentName, env = process.env) {
  const explicit = env.LEARN_DOCTOR_HOCUS_TOKEN?.trim();
  if (explicit) return { ok: true, token: explicit };
  const cookie = normalizedSessionCookie(env.LEARN_DOCTOR_SESSION_COOKIE);
  if (!cookie) {
    // A relay with a live authorization check refuses this synthetic subject;
    // only a real session can prove that configuration.
    const secret = env.LEARN_DOCTOR_HOCUS_SECRET?.trim() || env.HOCUSPOCUS_AUTH_SECRET?.trim();
    return secret
      ? { ok: true, token: mintCollabToken(secret, documentName) }
      : { ok: false, token: '' };
  }
  const response = await fetchWithTimeout(`${apiUrl}/api/collab/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
      Origin: learnUrl,
    },
    body: JSON.stringify({ documentName }),
  });
  const body = response.headers.get('content-type')?.includes('application/json')
    ? await response.json()
    : null;
  const token = typeof body?.token === 'string' ? body.token : '';
  const optional = body?.optional === true;
  return {
    ok: response.ok && (token.length > 0 || optional),
    token,
  };
}

/** Default collab socket is the Pad API. An explicit URL or host/port still wins. */
export function collabSocketUrl(apiUrl) {
  const explicit = process.env.LEARN_DOCTOR_HOCUS_URL?.trim();
  if (explicit) return explicit;
  if (process.env.LEARN_DOCTOR_HOCUS_PORT || process.env.LEARN_DOCTOR_HOCUS_HOST) {
    const host = process.env.LEARN_DOCTOR_HOCUS_HOST || '127.0.0.1';
    const port = process.env.LEARN_DOCTOR_HOCUS_PORT || '1234';
    return `ws://${host}:${port}`;
  }
  const base = String(apiUrl || 'http://127.0.0.1:8070')
    .replace(/\/$/, '')
    .replace(/^http/i, 'ws');
  return `${base}/collab`;
}

export async function probeHocuspocus({
  url,
  documentName,
  token,
  origin = '',
  limitMs = timeoutMs,
}) {
  const { HocuspocusProvider, HocuspocusProviderWebsocket } = learnRequire('@hocuspocus/provider');
  const Y = learnRequire('yjs');
  const WebSocket = learnRequire('ws');
  const doc = new Y.Doc();
  class OriginWebSocket extends WebSocket {
    constructor(address, protocols) {
      super(address, protocols, origin ? { origin } : undefined);
    }
  }
  const socket = new HocuspocusProviderWebsocket({
    url,
    WebSocketPolyfill: OriginWebSocket,
    autoConnect: false,
    maxAttempts: 1,
    timeout: limitMs,
  });
  const provider = new HocuspocusProvider({
    websocketProvider: socket,
    name: documentName,
    document: doc,
    token,
  });
  provider.attach();
  try {
    const synced = new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error('authenticated synchronization timed out')),
        limitMs,
      );
      provider.on('synced', ({ state }) => {
        if (!state) return;
        clearTimeout(timer);
        resolve();
      });
      provider.on('authenticationFailed', ({ reason }) => {
        clearTimeout(timer);
        reject(new Error(`authentication failed: ${reason || 'unknown'}`));
      });
    });
    await Promise.all([socket.connect(), synced]);
    return { ok: true, detail: 'authenticated document synchronized' };
  } catch (error) {
    return {
      ok: false,
      detail: error instanceof Error ? error.message : String(error),
    };
  } finally {
    provider.destroy();
    socket.destroy();
    doc.destroy();
  }
}

export async function probeAssetRuntime(baseUrl, limitMs = timeoutMs, options = {}) {
  try {
    const source = await verifyCatalogImage(baseUrl, { timeoutMs: limitMs, ...options });
    return { ok: true, detail: `catalog image served (${source})` };
  } catch (error) {
    return { ok: false, detail: error instanceof Error ? error.message : String(error) };
  }
}

export function completionMode(env = process.env) {
  return !['0', 'false'].includes(String(env.LEARN_DOCTOR_COMPLETION ?? '1').toLowerCase());
}

export async function mintRunnerExecutionToken(
  apiUrl,
  sessionCookie,
  learnUrl,
  limitMs = timeoutMs,
) {
  const cookie = normalizedSessionCookie(sessionCookie);
  if (!cookie || /[\r\n;]/.test(cookie)) {
    throw new Error('An authenticated Learn session cookie is required to mint a run token.');
  }
  const response = await fetchWithTimeout(
    `${apiUrl}/api/learning/run-token`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
        Origin: learnUrl,
      },
      body: JSON.stringify({ action: 'run', nonce: randomBytes(16).toString('hex') }),
    },
    limitMs,
  );
  const body = response.headers.get('content-type')?.includes('application/json')
    ? await response.json()
    : null;
  const token = typeof body?.token === 'string' ? body.token : '';
  return {
    ok: response.ok && token.length > 20,
    status: response.status,
    token,
  };
}

/**
 * The Learn edge's /readyz reports whether the sandbox answers
 * GET /api/v2/runtimes with the bearer and carries every pinned runtime.
 * It does not gate the edge's own readiness, so the doctor checks it here.
 */
export function validateSandboxReadiness(response, body) {
  const sandbox = body?.runner?.sandbox;
  if (!sandbox) {
    return {
      ok: false,
      detail: `HTTP ${response.status}; no sandbox probe (runner disabled or unconfigured)`,
    };
  }
  const missing =
    Array.isArray(sandbox.missing) && sandbox.missing.length
      ? `; missing ${sandbox.missing.join(', ')}`
      : '';
  return {
    ok: sandbox.reachable === true && sandbox.status === 'ok',
    detail: `HTTP ${response.status}; sandbox ${String(sandbox.status)}${missing}`,
  };
}

// binary-search's own Python reference; any certified problem works through the env overrides.
const JUDGE_PROBE_SOURCE = `def search(nums: list[int], target: int) -> int:
    left, right = 0, len(nums)
    while left < right:
        middle = left + (right - left) // 2
        if nums[middle] < target:
            left = middle + 1
        else:
            right = middle
    if left < len(nums) and nums[left] == target:
        return left
    return -1
`;

export function judgeProbeTarget(env = process.env) {
  const sourceFile = env.LEARN_DOCTOR_JUDGE_SOURCE_FILE?.trim();
  return {
    problemId: env.LEARN_DOCTOR_JUDGE_PROBLEM?.trim() || 'binary-search',
    contentVersion: env.LEARN_DOCTOR_JUDGE_CONTENT_VERSION?.trim() || '1.0.0',
    language: env.LEARN_DOCTOR_JUDGE_LANGUAGE?.trim() || 'python',
    source: sourceFile ? readFileSync(sourceFile, 'utf8') : JUDGE_PROBE_SOURCE,
  };
}

/**
 * The trusted Submit path end to end: the Pad API mints a source-bound
 * challenge (this spends one hosted run), the Learn edge judge runs the full
 * suite on the sandbox, and the Pad API redeems the signed result once.
 */
export async function probeJudgeRoundTrip({
  apiUrl,
  learnUrl,
  sessionCookie,
  target,
  limitMs = timeoutMs,
  judgeLimitMs = 45_000,
}) {
  const cookie = normalizedSessionCookie(sessionCookie);
  if (!cookie || /[\r\n;]/.test(cookie)) {
    return { ok: false, detail: 'an authenticated Pro session cookie is required' };
  }
  const sourceSha256 = createHash('sha256').update(target.source).digest('hex');
  const apiHeaders = { 'Content-Type': 'application/json', Cookie: cookie, Origin: learnUrl };
  const readJson = async (response) =>
    response.headers.get('content-type')?.includes('application/json')
      ? await response.json()
      : null;
  const availability = await fetchWithTimeout(
    `${learnUrl}/__runner/judge/v1?problem_id=${encodeURIComponent(target.problemId)}`,
    { headers: { Accept: 'application/json' } },
    limitMs,
  );
  if (!availability.ok) {
    const body = await readJson(availability);
    return {
      ok: false,
      detail:
        `judge cannot certify ${target.problemId}: HTTP ${availability.status} ${String(body?.error?.code ?? '')}`.trim(),
    };
  }
  const challengeResponse = await fetchWithTimeout(
    `${apiUrl}/api/learning/run-challenges`,
    {
      method: 'POST',
      headers: apiHeaders,
      body: JSON.stringify({
        problemId: target.problemId,
        contentVersion: target.contentVersion,
        language: target.language,
        nonce: randomBytes(16).toString('hex'),
        sourceSha256,
      }),
    },
    limitMs,
  );
  const challenge = await readJson(challengeResponse);
  if (!challengeResponse.ok || typeof challenge?.challenge !== 'string') {
    return { ok: false, detail: `challenge HTTP ${challengeResponse.status}` };
  }
  const judgeResponse = await fetchWithTimeout(
    `${learnUrl}/__runner/judge/v1`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: learnUrl,
        'Sec-Fetch-Site': 'same-origin',
      },
      body: JSON.stringify({ challenge: challenge.challenge, source: target.source }),
    },
    judgeLimitMs,
  );
  const judged = await readJson(judgeResponse);
  if (!judgeResponse.ok || typeof judged?.result !== 'string') {
    const counts =
      Number.isInteger(judged?.passed) && Number.isInteger(judged?.total)
        ? ` ${judged.passed}/${judged.total}`
        : '';
    return {
      ok: false,
      detail:
        `judge HTTP ${judgeResponse.status} ${String(judged?.error?.code ?? '')}${counts}`.trim(),
    };
  }
  const verifyResponse = await fetchWithTimeout(
    `${apiUrl}/api/learning/verify-run-v2`,
    { method: 'POST', headers: apiHeaders, body: JSON.stringify({ result: judged.result }) },
    limitMs,
  );
  const verified = await readJson(verifyResponse);
  const ok =
    verifyResponse.ok &&
    verified?.ok === true &&
    verified?.runPassed === true &&
    verified?.problemId === target.problemId &&
    String(verified?.sourceSha256 ?? '').toLowerCase() === sourceSha256;
  return {
    ok,
    detail: `verify HTTP ${verifyResponse.status}; ${target.problemId} ${target.language} runPassed=${String(verified?.runPassed)}`,
  };
}

async function main() {
  result(
    'Node runtime',
    process.version === EXPECTED_NODE,
    `${process.version}; expected ${EXPECTED_NODE}`,
  );

  for (const [name, target] of [
    ['Learn checkout', path.join(ROOT, 'web')],
    ['Pad API checkout', path.join(ROOT, 'backend')],
    ['Animation runtime', path.join(ROOT, 'packages/anim-runtime')],
    ['Animation plugins', path.join(ROOT, 'packages/anim-animations')],
    ['Catalog workstation', memoryLanguagePath('catalog/designed')],
    ['PadML source', path.join(ROOT, 'ml/services/pad')],
  ]) {
    result(name, existsSync(target), existsSync(target) ? target : 'missing');
  }

  for (const capability of [
    'Stripe delivery',
    'OAuth delivery',
    'external email and SMS delivery',
    'external object storage delivery',
    'OpenAI delivery',
    'voice-service delivery',
  ]) {
    result(capability, false, 'live provider proof is outside the isolated local audit', false);
  }
  for (const capability of ['default-off previews and labs', 'unrendered music and audio']) {
    result(
      capability,
      false,
      'intentional future scope; must remain unadvertised and fail closed',
      false,
    );
  }

  const state =
    process.env.LINEAR_LEARN_SKIP_LOCAL_RUNNER_STATE === '1'
      ? {}
      : parseEnvFile(path.join(ROOT, '.local', 'piston-linode', 'state.env'));
  const runnerEnv = { ...state, ...process.env };
  const localRunner = ['1', 'true'].includes(
    String(runnerEnv.VITE_LOCAL_CODE_RUNNER).toLowerCase(),
  );
  const remoteRunnerConfigured = Boolean(runnerEnv.CODE_RUNNER_URL?.trim());
  if (localRunner) {
    result('Runner credentials', true, 'local sandbox mode; remote credentials not required');
  } else if (remoteRunnerConfigured) {
    const missing = ['CODE_RUNNER_AUTH_TOKEN', 'RUNNER_SESSION_SECRET'].filter(
      (key) => !runnerEnv[key]?.trim(),
    );
    result(
      'Runner credentials',
      missing.length === 0,
      missing.length === 0 ? 'remote proxy credentials present' : `missing ${missing.join(', ')}`,
    );
  } else {
    result('Runner credentials', false, 'neither local sandbox nor remote runner is configured');
  }

  const learnUrl = process.env.LEARN_DOCTOR_APP_URL || 'http://127.0.0.1:4321';
  const apiUrl = process.env.LEARN_DOCTOR_API_URL || 'http://127.0.0.1:8070';
  const mlUrl = process.env.LEARN_DOCTOR_ML_URL || 'http://127.0.0.1:8092';
  const assetUrl = process.env.LEARN_DOCTOR_ASSET_URL || learnUrl;
  const hocusUrl = collabSocketUrl(apiUrl);
  const requireAssets = process.env.LEARN_DOCTOR_REQUIRE_ASSETS !== '0';
  const backendEnv = parseEnvFile(path.join(ROOT, 'backend', '.env'));
  const mlEnv = parseEnvFile(path.join(ROOT, 'ml', '.env'));
  const mlApiKey =
    process.env.LEARN_DOCTOR_ML_API_KEY?.trim() ||
    process.env.LINEAR_ML_API_KEY?.trim() ||
    process.env.LINEAR_ML_PAD_API_KEY?.trim() ||
    process.env.LINEAR_ML_API__API_KEY?.trim() ||
    backendEnv.LINEAR_ML_PAD_API_KEY?.trim() ||
    mlEnv.LINEAR_ML_API_KEY?.trim() ||
    mlEnv.LINEAR_ML_API__API_KEY?.trim();
  const mlHeaders = mlApiKey ? { Authorization: `Bearer ${mlApiKey}` } : {};
  const mlPredictTimeoutMs = Number(process.env.LEARN_DOCTOR_ML_TIMEOUT_MS) || 70_000;

  await httpCheck('Learn frontend', `${learnUrl}/`, (response) => ({
    ok: response.ok,
    detail: `HTTP ${response.status}`,
  }));
  await httpCheck('Pad API liveness', `${apiUrl}/healthz`, (response, body) => ({
    ok: response.ok && (body?.ok === true || body?.status === 'ok'),
    detail: `HTTP ${response.status}${body?.status ? ` (${body.status})` : ''}`,
  }));
  await httpCheck('Pad API readiness', `${apiUrl}/readyz`, (response, body) => {
    return validatePadReadiness(response, body);
  });
  try {
    const documentName =
      process.env.LEARN_DOCTOR_HOCUS_DOCUMENT?.trim() ||
      `LEARNDOCTOR${randomBytes(8).toString('hex').toUpperCase()}`;
    const collabAuth = await hocusToken(apiUrl, learnUrl, documentName);
    if (!collabAuth.ok) {
      result(
        'Hocuspocus',
        false,
        'authenticated credential unavailable; set LEARN_DOCTOR_SESSION_COOKIE or LEARN_DOCTOR_HOCUS_TOKEN',
      );
    } else {
      const url = hocusUrl;
      const validation = await probeHocuspocus({
        url,
        documentName,
        token: collabAuth.token,
        origin: learnUrl,
      });
      result('Hocuspocus', validation.ok, validation.detail);
    }
  } catch (error) {
    result('Hocuspocus', false, error instanceof Error ? error.message : String(error));
  }
  await httpCheck('PadML liveness', `${mlUrl}/healthz`, (response) => ({
    ok: response.ok,
    detail: `HTTP ${response.status}`,
  }));
  await httpCheck('PadML readiness', `${mlUrl}/readyz`, validatePadMLReadiness);
  await jsonPostCheck(
    'PadML codelang',
    `${mlUrl}/predict/codelang`,
    {
      code: 'function binarySearch(nums: number[], target: number) { let left = 0; let right = nums.length - 1; while (left <= right) { const mid = Math.floor((left + right) / 2); if (nums[mid] === target) return mid; if (nums[mid] < target) left = mid + 1; else right = mid - 1; } return -1; }',
    },
    validatePadMLCodelang,
    { headers: mlHeaders, limitMs: mlPredictTimeoutMs },
  );
  if (requireAssets) {
    const validation = await probeAssetRuntime(assetUrl, timeoutMs, {
      allowFixture: process.env.LEARN_DOCTOR_ALLOW_FIXTURE === '1',
    });
    result('Catalog image', validation.ok, validation.detail);
  } else {
    result('Catalog image', false, 'catalog check was explicitly disabled', false);
  }
  await httpCheck('Runner status', `${learnUrl}/__runner/status`, (response, body) => ({
    ok: response.ok && body?.configured === true,
    detail: `HTTP ${response.status}; configured=${String(body?.configured)}`,
  }));
  if (remoteRunnerConfigured && !localRunner) {
    await httpCheck('Sandbox runtimes', `${learnUrl}/readyz`, validateSandboxReadiness);
  } else {
    result('Sandbox runtimes', false, 'no remote sandbox to probe', false);
  }

  let runnerExecutionToken = '';
  let runnerCanExecute = false;
  const requireRunnerToken = !localRunner || completionMode();
  const sessionCookie = process.env.LEARN_DOCTOR_SESSION_COOKIE?.trim() || '';
  if (localRunner && !requireRunnerToken) {
    result('Runner token mint', false, 'not used by the local sandbox', false);
    runnerCanExecute = true;
  } else if (localRunner || remoteRunnerConfigured) {
    try {
      const minted = await mintRunnerExecutionToken(apiUrl, sessionCookie, learnUrl);
      runnerCanExecute = minted.ok;
      if (runnerCanExecute) runnerExecutionToken = minted.token;
      result('Runner token mint', runnerCanExecute, `Pad API HTTP ${minted.status}`);
    } catch (error) {
      result('Runner token mint', false, error instanceof Error ? error.message : String(error));
    }
  } else {
    result('Runner token mint', false, 'no configured runner can mint a token');
  }

  if (runnerCanExecute) {
    const runnerTimeoutMs = Number(process.env.LEARN_DOCTOR_RUNNER_TIMEOUT_MS) || 45_000;
    const programs = [
      ['Go', 'go', 'package main\nimport "fmt"\nfunc main(){fmt.Print("learn-doctor-go")}'],
      ['Python', 'python', 'print("learn-doctor-python", end="")'],
      [
        'Java',
        'java',
        'public class Main { public static void main(String[] args) { System.out.print("learn-doctor-java"); } }',
      ],
      ['TypeScript', 'typescript', 'console.log("learn-doctor-typescript")'],
    ];
    for (const [index, [label, language, source]] of programs.entries()) {
      try {
        const minted =
          index === 0 || !requireRunnerToken
            ? { ok: true, status: 200, token: runnerExecutionToken }
            : await mintRunnerExecutionToken(apiUrl, sessionCookie, learnUrl);
        const token = minted.token;
        if (!minted.ok) {
          result(`Runner execute (${label})`, false, `Pad API token mint HTTP ${minted.status}`);
          continue;
        }
        if (requireRunnerToken && !token) {
          result(`Runner execute (${label})`, false, 'Pad API did not mint a run token');
          continue;
        }
        const execute = await fetchWithTimeout(
          `${learnUrl}/__runner/api/v2/execute`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Origin: learnUrl,
              'Sec-Fetch-Site': 'same-origin',
              ...(token ? { 'X-Run-Token': token } : {}),
            },
            body: JSON.stringify({
              language,
              version: '*',
              files: [{ content: source }],
              stdin: '',
            }),
          },
          runnerTimeoutMs,
        );
        const executeBody = execute.headers.get('content-type')?.includes('application/json')
          ? await execute.json()
          : null;
        const expected = `learn-doctor-${language}`;
        result(
          `Runner execute (${label})`,
          execute.ok &&
            executeBody?.run?.code === 0 &&
            executeBody?.run?.stdout?.trim() === expected,
          `HTTP ${execute.status}; exit=${String(executeBody?.run?.code ?? 'unavailable')}`,
        );
      } catch (error) {
        result(
          `Runner execute (${label})`,
          false,
          error instanceof Error ? error.message : String(error),
        );
      }
    }
  }

  // Opt-in: a round trip spends one hosted run on the session's account.
  if (process.env.LEARN_DOCTOR_JUDGE === '1') {
    try {
      const validation = await probeJudgeRoundTrip({
        apiUrl,
        learnUrl,
        sessionCookie,
        target: judgeProbeTarget(),
        judgeLimitMs: Number(process.env.LEARN_DOCTOR_RUNNER_TIMEOUT_MS) || 45_000,
      });
      result('Trusted judge round trip', validation.ok, validation.detail);
    } catch (error) {
      result(
        'Trusted judge round trip',
        false,
        error instanceof Error ? error.message : String(error),
      );
    }
  } else {
    result(
      'Trusted judge round trip',
      false,
      'set LEARN_DOCTOR_JUDGE=1 with a Pro LEARN_DOCTOR_SESSION_COOKIE (spends one hosted run)',
      false,
    );
  }

  const failed = results.filter((entry) => !entry.ok && entry.required);
  const unavailable = results.filter((entry) => !entry.ok && !entry.required);
  process.stdout.write(
    `Learn doctor: ${results.length - failed.length - unavailable.length} ok, ${failed.length} failed, ${unavailable.length} unavailable.\n`,
  );
  if (failed.length > 0) process.exitCode = 1;
}

if (path.resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  await main();
}
