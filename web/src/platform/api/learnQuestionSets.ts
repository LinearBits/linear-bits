import { platformFetchResult, type PlatformFetchInit } from './platformClient';

const base = '/api/tech-skills/question-sets';

export interface CreateQuestionSetInput {
  title: string;
  mode: 'practice' | 'take-home';
  questions: { skillId: string; questionId: string }[];
  candidateEmail?: string;
}

export interface QuestionSet {
  id: string;
  title: string;
  mode: CreateQuestionSetInput['mode'];
  questions: { skillId: string; questionId: string; prompt: string }[];
  expiresAt: string;
  revokedAt?: string;
  candidateEmail?: string;
  submittedAt?: string;
  interviewerName?: string;
}

export interface QuestionSubmission {
  submittedAt: string;
  answers: { questionId: string; text?: string; audioType?: string; audioBytes?: number }[];
}

export interface CandidateAnswer {
  questionId: string;
  text?: string;
  audio?: Blob | undefined;
}

async function request<T>(path: string, init: PlatformFetchInit<T> = {}): Promise<T> {
  const result = await platformFetchResult<T>(base + path, { cache: 'no-store', ...init });
  if (!result.ok) throw new Error(result.error);
  if (result.data === null && result.status !== 204) throw new Error('Missing response.');
  return result.data as T;
}

export function createQuestionSet(input: CreateQuestionSetInput) {
  return request<QuestionSet & { token: string }>('', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function listQuestionSets() {
  return request<{ sets: QuestionSet[] }>('');
}

export function authorizeQuestionSharing() {
  return request<void>('/authorize', { method: 'POST' });
}

export function revokeQuestionSet(id: string) {
  return request<void>('/' + encodeURIComponent(id), { method: 'DELETE' });
}

export function getQuestionSubmission(id: string) {
  return request<QuestionSubmission>('/' + encodeURIComponent(id) + '/submission');
}

export function getQuestionAudio(id: string, questionId: string) {
  return request<Blob>(
    '/' + encodeURIComponent(id) + '/submission/audio/' + encodeURIComponent(questionId),
    {
      readBody: (response) => response.blob(),
    },
  );
}

export function openQuestionSet(token: string, signal: AbortSignal) {
  return request<QuestionSet>('/open', { method: 'POST', body: JSON.stringify({ token }), signal });
}

export function submitQuestionSet(token: string, answers: CandidateAnswer[]) {
  const body = new FormData();
  body.set('token', token);
  body.set(
    'answers',
    JSON.stringify(answers.map(({ questionId, text }) => ({ questionId, text }))),
  );
  for (const { questionId, audio } of answers) {
    if (audio) body.set('audio:' + questionId, audio);
  }
  return request<{ submittedAt: string }>('/submit', { method: 'POST', body, timeoutMs: 120_000 });
}
