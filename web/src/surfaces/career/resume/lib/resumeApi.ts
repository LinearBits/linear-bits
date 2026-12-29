import { platformFetchResult, platformRefusalWords } from '@/platform/api/platformClient';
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

const UNREADABLE = 'This résumé could not be read. Try again in a moment.';

/** Upload a résumé file and get it back read. Throws an Error worth showing. */
export async function uploadAndParseResume(file: File): Promise<ReadResume> {
  const form = new FormData();
  form.append('file', file);
  const result = await platformFetchResult<ReadResume>('/api/resume/parse', {
    method: 'POST',
    body: form,
    timeoutMs: READ_TIMEOUT_MS,
  });
  if (result.ok) {
    if (result.data === null) throw new Error(UNREADABLE);
    return result.data;
  }
  if (result.status === 0) {
    throw new Error(
      result.reason === 'timed-out' || result.reason === 'deadline-exceeded'
        ? 'Reading this résumé took too long. Try again.'
        : 'Could not reach LinearBits. Check your connection and try again.',
    );
  }
  if (result.status === 401) throw new Error('Sign in to upload a résumé.');
  const words = platformRefusalWords(result);
  throw new Error(words ? words.charAt(0).toUpperCase() + words.slice(1) : UNREADABLE);
}
