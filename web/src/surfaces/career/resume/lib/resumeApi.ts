import { apiUrl } from '@linearbits/shared/api';
import type { ParseResumeResponse } from '@/lib/resume/types';
import type { ResumeMapping } from '@/platform/api/resumesApi';

/** A résumé an AI model read on the server. */
export interface ReadResume extends ParseResumeResponse {
  /** The whole reading, in the record every résumé screen shares. */
  mapping: ResumeMapping;
  /** Lines of the file the reading could not place. */
  unplaced: string[];
}

/** Reading a long résumé is one long model reply. */
const READ_TIMEOUT_MS = 90_000;

async function refusal(res: Response): Promise<string> {
  if (res.status === 401) return 'Sign in to upload a résumé.';
  if (res.status >= 500 && res.status !== 501 && res.status !== 503) {
    return 'This résumé could not be read. Try again in a moment.';
  }
  const body = (await res.json().catch(() => null)) as {
    detail?: unknown;
    error?: { message?: unknown; detail?: unknown } | string;
    title?: unknown;
  } | null;
  const nested = body?.error && typeof body.error === 'object' ? body.error : undefined;
  const message = [
    body?.detail,
    typeof body?.error === 'string' ? body.error : undefined,
    nested?.message,
    nested?.detail,
    body?.title,
  ].find((value): value is string => typeof value === 'string' && value.trim() !== '');
  if (message) {
    return message.charAt(0).toUpperCase() + message.slice(1);
  }
  return 'This résumé could not be read. Try again in a moment.';
}

/** Upload a résumé file and get it back read. Throws an Error worth showing. */
export async function uploadAndParseResume(file: File): Promise<ReadResume> {
  const form = new FormData();
  form.append('file', file);
  let res: Response;
  try {
    res = await fetch(apiUrl('/api/resume/parse'), {
      method: 'POST',
      credentials: 'include',
      body: form,
      signal: AbortSignal.timeout(READ_TIMEOUT_MS),
    });
  } catch (err) {
    throw new Error(
      err instanceof DOMException && err.name === 'TimeoutError'
        ? 'Reading this résumé took too long. Try again.'
        : 'Could not reach LinearBits. Check your connection and try again.',
    );
  }
  if (!res.ok) throw new Error(await refusal(res));
  return (await res.json()) as ReadResume;
}
