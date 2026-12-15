// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseResumeText, uploadAndParseResume } from '../lib/resumeApi';

const RESUME_TEXT = [
  'Jane Doe',
  'jane@example.com | 415-555-0134',
  'Backend engineer who builds reliable Go and PostgreSQL services for payments teams.',
  'Skills: Go, PostgreSQL, Docker',
].join('\n');

function stubFetch(response: Response | Error) {
  return vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(() =>
      response instanceof Error ? Promise.reject(response) : Promise.resolve(response),
    );
}

describe('resumeApi parse fallbacks', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps the offline fallback to what the text actually contains', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    stubFetch(new TypeError('network down'));

    const res = await parseResumeText(RESUME_TEXT);

    expect(res.engineUsed).toBe('client-offline');
    expect(res.resume.contact.name).toBe('Jane Doe');
    expect(res.resume.contact.email).toBe('jane@example.com');
    expect(res.resume.contact.location).toBe('');
    expect(res.resume.skills).toEqual(['Go', 'PostgreSQL', 'Docker']);
    expect(res.resume.experience).toEqual([]);
    expect(res.resume.education).toEqual([]);
    expect(res.diagnostics?.missingFields).toEqual(['experience', 'education']);
    expect(res.diagnostics?.limitations).toMatch(/Analyzed offline/);
  });

  it('surfaces a server refusal instead of guessing offline', async () => {
    stubFetch(
      new Response(
        JSON.stringify({ error: { message: 'could not extract text from cv.pdf', status: 422 } }),
        { status: 422 },
      ),
    );

    await expect(
      uploadAndParseResume(new File(['%PDF-1.7'], 'cv.pdf', { type: 'application/pdf' })),
    ).rejects.toThrow('Could not extract text from cv.pdf');
  });

  it('does not read a binary upload as text when the service is down', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    stubFetch(new Response('upstream error', { status: 502 }));

    await expect(
      uploadAndParseResume(new File(['%PDF-1.7'], 'cv.pdf', { type: 'application/pdf' })),
    ).rejects.toThrow(/paste the resume text/);
  });

  it('falls back offline for a plain-text upload when the service is down', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    stubFetch(new Response('upstream error', { status: 503 }));

    const res = await uploadAndParseResume(
      new File([RESUME_TEXT], 'cv.txt', { type: 'text/plain' }),
    );

    expect(res.engineUsed).toBe('client-offline');
    expect(res.resume.contact.email).toBe('jane@example.com');
  });
});
