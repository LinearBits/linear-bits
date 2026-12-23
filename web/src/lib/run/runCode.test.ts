import { beforeEach, describe, expect, it, vi } from 'vitest';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { runCode } from './runCode';

const runJsInWorker = vi.hoisted(() => vi.fn());
const acquireRunToken = vi.hoisted(() => vi.fn());
vi.mock('./jsWorkerRunner', () => ({ runJsInWorker }));
vi.mock('./runToken', () => ({ acquireRunToken, newRunNonce: () => 'generated-nonce' }));

describe('runCode', () => {
  beforeEach(() => {
    runJsInWorker.mockReset();
    acquireRunToken.mockReset();
    runJsInWorker.mockResolvedValue({
      ok: true,
      stdout: 'done',
      stderr: '',
      exitCode: 0,
      timeMs: 1,
      engine: 'worker',
    });
  });

  it('keeps a plain JavaScript run in the worker without a debug debit', async () => {
    const result = await runCode({ code: 'console.log(1)', lang: 'javascript' });
    expect(result.stdout).toBe('done');
    expect(runJsInWorker).toHaveBeenCalledTimes(1);
    expect(acquireRunToken).not.toHaveBeenCalled();
  });

  it('runs browser-local JavaScript debug traces without contacting the token API', async () => {
    const request = {
      code: 'console.log(1)',
      lang: 'javascript',
      meterAction: 'debug' as const,
      meterAttempt: 'a1b2c3d4e5f60718',
      meterProblemId: 'problem-1',
      expectedProfileId: 'profile-123',
    };
    const result = await runCode(request);
    expect(acquireRunToken).not.toHaveBeenCalled();
    expect(runJsInWorker).toHaveBeenCalledWith(request, currentAppRuntime());
    expect(result.charged).toBeUndefined();
  });

  it('returns an error result for unsupported languages', async () => {
    const result = await runCode({ code: 'puts 1', lang: 'ruby' });
    expect(result.ok).toBe(false);
    expect(result.exitCode).toBeNull();
    expect(result.error).toBe("Running ruby isn't supported yet");
  });

  it('names the missing language generically when none is given', async () => {
    const result = await runCode({ code: 'whatever', lang: 'plaintext' });
    expect(result.error).toBe("Running plaintext isn't supported yet");
    const blank = await runCode({ code: 'whatever' });
    expect(blank.error).toBe("Running this language isn't supported yet");
  });
});
