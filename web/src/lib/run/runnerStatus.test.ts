import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import {
  probeRunnerStatus,
  resetRunnerStatusProbe,
  runnerBlockedByDeployment,
  runnerDeploymentDisabledReason,
  RUNNER_STATUS_PATH,
} from './runnerStatus';

/** The proxy's own answer shape, as `productionServer.mjs` writes it. */
function statusResponse(status: number, body: unknown) {
  return {
    status,
    json: () => Promise.resolve(body),
  } as unknown as Response;
}

function stubFetch(response: () => Promise<Response>) {
  const fetchMock = vi.fn(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('runner deployment probe', () => {
  beforeEach(() => {
    resetRunnerStatusProbe();
    // The same-origin proxy is the only configuration this probe speaks for,
    // and it is also what makes `runEngineFor` resolve compiled langs to Piston.
    vi.stubEnv('VITE_PISTON_URL', '/__runner/api/v2');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    resetRunnerStatusProbe();
  });

  it('reads a configured runner as available', async () => {
    const fetchMock = stubFetch(() =>
      Promise.resolve(
        statusResponse(200, {
          configured: true,
          status: 'ok',
          detail: 'Code runner is configured.',
        }),
      ),
    );
    await expect(probeRunnerStatus()).resolves.toBe('available');
    expect(fetchMock).toHaveBeenCalledWith(RUNNER_STATUS_PATH, expect.anything());
  });

  it('reads the proxy 503 as an unavailable deployment', async () => {
    stubFetch(() =>
      Promise.resolve(statusResponse(503, { configured: false, status: 'missing-url' })),
    );
    await expect(probeRunnerStatus()).resolves.toBe('unavailable');
  });

  it('treats a 404 as no evidence, because dev has no status route', async () => {
    // Vite serves the SPA without the Node proxy, so a 404 here says nothing
    // about whether a runner exists — reading it as "unavailable" would take
    // Run away from every developer.
    stubFetch(() => Promise.resolve(statusResponse(404, { error: 'not found' })));
    await expect(probeRunnerStatus()).resolves.toBe('unknown');
  });

  it('treats a network failure as no evidence', async () => {
    stubFetch(() => Promise.reject(new Error('offline')));
    await expect(probeRunnerStatus()).resolves.toBe('unknown');
  });

  it('treats a body without a boolean configured field as no evidence', async () => {
    stubFetch(() => Promise.resolve(statusResponse(200, { configured: 'yes' })));
    await expect(probeRunnerStatus()).resolves.toBe('unknown');
  });

  it('never asks when runs go to an external Piston', async () => {
    // An absolute VITE_PISTON_URL bypasses the Node server, so its status route
    // would describe a proxy nothing is using.
    vi.stubEnv('VITE_PISTON_URL', 'https://piston.example.com/api/v2');
    const fetchMock = stubFetch(() => Promise.resolve(statusResponse(200, { configured: true })));
    await expect(probeRunnerStatus()).resolves.toBe('unknown');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('asks once per runtime and shares the answer', async () => {
    const runtime = createTestRuntime();
    const fetchMock = stubFetch(() => Promise.resolve(statusResponse(200, { configured: true })));
    const [first, second] = await Promise.all([
      probeRunnerStatus(runtime),
      probeRunnerStatus(runtime),
    ]);
    await expect(probeRunnerStatus(runtime)).resolves.toBe('available');
    expect(first).toBe('available');
    expect(second).toBe('available');
    expect(
      fetchMock,
      'CODE_RUNNER_URL cannot change without a redeploy, so concurrent and later callers share one request',
    ).toHaveBeenCalledOnce();
    resetRunnerStatusProbe(runtime);
  });
});

describe('runnerBlockedByDeployment', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_PISTON_URL', '/__runner/api/v2');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('blocks a compiled language only on a definitive unavailable', () => {
    expect(runnerBlockedByDeployment('unavailable', 'go')).toBe(true);
    expect(runnerBlockedByDeployment('available', 'go')).toBe(false);
    // `unknown` must leave the build-time gate in charge, or a slow probe would
    // disable Run on a deployment whose runner works.
    expect(runnerBlockedByDeployment('unknown', 'go')).toBe(false);
  });

  it('never blocks JavaScript, which runs in a Worker', () => {
    expect(runnerBlockedByDeployment('unavailable', 'javascript')).toBe(false);
    expect(runnerBlockedByDeployment('unavailable', 'js')).toBe(false);
  });

  it('does not double-report a language the build-time gate already refuses', () => {
    // With no Piston URL the engine is already null and `runDisabledReason`
    // owns the message; claiming a deployment problem on top would be a guess.
    vi.stubEnv('VITE_PISTON_URL', '');
    expect(runnerBlockedByDeployment('unavailable', 'go')).toBe(false);
  });

  it('names the language and tells learners what remains available', () => {
    const reason = runnerDeploymentDisabledReason('python');
    expect(reason).toBe(
      'Code execution for Python is unavailable here. You can still edit and study the solution.',
    );
  });
});
