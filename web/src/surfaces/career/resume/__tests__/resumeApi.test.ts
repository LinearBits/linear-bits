// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { uploadAndParseResume } from '../lib/resumeApi';

const TEXT_RESUME = new File(['Jane Doe\nSkills: Go, Docker'], 'cv.txt', { type: 'text/plain' });

function stubFetch(answer: Response | Error) {
  return vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(() =>
      answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer),
    );
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('uploadAndParseResume', () => {
  it('returns what the server read, from wherever the API is served', async () => {
    vi.stubEnv('VITE_API_SERVER_URL', 'https://api.example.test');
    const reading = { mapping: { summary: 'Hi' }, unplaced: ['Page 2'] };
    const fetched = stubFetch(new Response(JSON.stringify(reading), { status: 200 }));
    await expect(uploadAndParseResume(TEXT_RESUME)).resolves.toMatchObject(reading);
    expect(fetched).toHaveBeenCalledWith(
      'https://api.example.test/api/resume/parse',
      expect.objectContaining({ method: 'POST', credentials: 'include' }),
    );
  });

  it('shows the server’s own reason, whatever the status', async () => {
    for (const status of [402, 422, 503]) {
      stubFetch(
        new Response(JSON.stringify({ error: { message: 'no AI model is connected' } }), {
          status,
        }),
      );
      await expect(uploadAndParseResume(TEXT_RESUME)).rejects.toThrow('No AI model is connected');
    }
  });

  it('never guesses at a résumé it could not read, even plain text', async () => {
    stubFetch(new Response('upstream error', { status: 502 }));
    await expect(uploadAndParseResume(TEXT_RESUME)).rejects.toThrow(/could not be read/);
    stubFetch(new TypeError('network down'));
    await expect(uploadAndParseResume(TEXT_RESUME)).rejects.toThrow(/Check your connection/);
  });
});
