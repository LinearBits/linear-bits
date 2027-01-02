import {
  NETWORK_ERROR_MESSAGE,
  SERVER_ERROR_MESSAGE,
  isServerFailureStatus,
  requestSignal,
} from '@linearbits/shared/api';
import { apiServerHttpBase } from '@/lib/network/apiServer';
import { publishSessionUnauthorized } from '@/lib/session/sessionSignal';

export type AiCoachContextKind = 'general' | 'learn' | 'jobs' | 'erp' | 'workspace';

interface AiCoachProviderStatus {
  configured: boolean;
  provider?: string;
  model?: string;
  source: string;
  byok: boolean;
}

interface AiCoachPromptArg {
  name: string;
  description: string;
  required: boolean;
}

interface AiCoachPromptSpec {
  source: string;
  serverName: string;
  name: string;
  title?: string;
  description: string;
  arguments?: AiCoachPromptArg[];
}

interface AiCoachExternalServer {
  id: string;
  name: string;
  status?: string;
  toolCount: number;
  resourceCount: number;
  promptCount: number;
}

export interface AiCoachStatusResponse {
  enabled: boolean;
  signedIn: boolean;
  provider: AiCoachProviderStatus;
  mcpAvailable: boolean;
  toolCount: number;
  toolDomains?: Record<string, number>;
  resourceCount: number;
  promptCount: number;
  externalServers?: AiCoachExternalServer[];
  prompts?: AiCoachPromptSpec[];
}

export interface AiCoachToolStep {
  name: string;
  source?: string;
  ok: boolean;
  durationMs: number;
}

export interface AiCoachPendingConfirmation {
  kind?: 'tool' | 'resource';
  toolCallId?: string;
  source: string;
  serverName: string;
  name: string;
  qualifiedName: string;
  arguments?: unknown;
}

export interface AiCoachThread {
  id: string;
  title: string;
  contextKind: AiCoachContextKind;
  contextItemId?: string;
  contextMeta?: Record<string, unknown>;
  pendingConfirmation?: AiCoachPendingConfirmation;
  createdAt: string;
  updatedAt: string;
}

export interface AiCoachMessage {
  id: string;
  threadId: string;
  seq: number;
  role: 'user' | 'assistant' | 'tool';
  content: string;
  toolCallId?: string;
  toolName?: string;
  toolCalls?: Array<{ id: string; name: string; arguments?: unknown }>;
  toolTrace?: AiCoachToolStep[];
  provider?: string;
  model?: string;
  isError?: boolean;
  createdAt: string;
}

export interface AiCoachTurnResponse {
  thread: AiCoachThread;
  appendedMessages: AiCoachMessage[];
  toolTrace?: AiCoachToolStep[];
  pendingConfirmation?: AiCoachPendingConfirmation;
  provider: string;
  model: string;
  quotaRemaining?: number;
}

export type AiCoachStreamEvent =
  | { type: 'delta'; delta: string }
  | { type: 'tool_start'; toolCallId?: string; name: string; source?: string; arguments?: unknown }
  | {
      type: 'tool_result';
      toolCallId?: string;
      name: string;
      source?: string;
      ok: boolean;
      durationMs: number;
    }
  | { type: 'pending_confirmation'; pendingConfirmation: AiCoachPendingConfirmation }
  | { type: 'done'; response: AiCoachTurnResponse }
  | { type: 'error'; error: string };

function apiUrl(path: string): string {
  const base = apiServerHttpBase().replace(/\/+$/, '');
  return `${base}${path}`;
}

/** `fetch` whose transport failure reads as a sentence; a caller's own cancel passes through. */
async function coachFetch(
  path: string,
  init: RequestInit,
  callerSignal: AbortSignal | null | undefined,
): Promise<Response> {
  try {
    return await fetch(apiUrl(path), init);
  } catch (err) {
    if (callerSignal?.aborted) throw err;
    throw new Error(NETWORK_ERROR_MESSAGE, { cause: err });
  }
}

/** The server's own sentence for a refusal; a 5xx body is written for operators. */
function coachErrorMessage(status: number, error: string | undefined): string {
  if (isServerFailureStatus(status)) return SERVER_ERROR_MESSAGE;
  return error || `AI Coach request failed (${status})`;
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const request: RequestInit = {
    ...init,
    signal: requestSignal(init?.signal),
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  };
  const res = await coachFetch(path, request, init?.signal);
  if (res.status === 401) {
    publishSessionUnauthorized(path);
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as {
      detail?: unknown;
      error?: unknown;
      title?: unknown;
    } | null;
    const msg = [body?.detail, body?.error, body?.title].find(
      (v): v is string => typeof v === 'string' && v.trim() !== '',
    );
    throw new Error(coachErrorMessage(res.status, msg?.trim()));
  }
  const text = await res.text();
  if (!text.trim()) {
    throw new Error('The server returned an empty response. Please try again.');
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error('The server returned an unexpected response. Please try again.');
  }
}

export async function getAiCoachStatus(signal?: AbortSignal): Promise<AiCoachStatusResponse> {
  return fetchJson<AiCoachStatusResponse>('/api/ai-coach/status', signal ? { signal } : undefined);
}

export async function listAiCoachThreads(signal?: AbortSignal): Promise<AiCoachThread[]> {
  const data = await fetchJson<{ threads?: AiCoachThread[] } | null>(
    '/api/ai-coach/threads',
    signal ? { signal } : undefined,
  );
  return Array.isArray(data?.threads) ? data.threads : [];
}

export async function createAiCoachThread(input: {
  title?: string;
  contextKind?: AiCoachContextKind;
  contextItemId?: string;
  contextMeta?: Record<string, unknown>;
}): Promise<AiCoachThread> {
  return fetchJson<AiCoachThread>('/api/ai-coach/threads', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function getAiCoachThread(
  id: string,
  signal?: AbortSignal,
): Promise<{ thread: AiCoachThread; messages: AiCoachMessage[] }> {
  return fetchJson<{ thread: AiCoachThread; messages: AiCoachMessage[] }>(
    `/api/ai-coach/threads/${encodeURIComponent(id)}`,
    signal ? { signal } : undefined,
  );
}

export async function deleteAiCoachThread(id: string): Promise<void> {
  await fetchJson<{ ok: boolean }>(`/api/ai-coach/threads/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

const INTERRUPTED_MESSAGE =
  'Connection interrupted before AI Coach finished. Try reloading the conversation.';

async function consumeCoachStream(
  path: string,
  body: unknown,
  onEvent: (event: AiCoachStreamEvent) => void,
  signal?: AbortSignal,
): Promise<AiCoachTurnResponse | null> {
  const res = await coachFetch(
    path,
    {
      method: 'POST',
      credentials: 'include',
      headers: {
        Accept: 'text/event-stream, application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      ...(signal ? { signal } : {}),
    },
    signal,
  );
  if (res.status === 401) {
    publishSessionUnauthorized(path);
  }
  if (!res.ok) {
    const errBody = (await res.json().catch(() => null)) as {
      detail?: unknown;
      error?: unknown;
      title?: unknown;
      reason?: string;
    } | null;
    if (res.status === 402 && errBody?.reason === 'usage_limit_reached') {
      throw new Error(
        'Daily AI Coach limit reached on your plan. Add your own API key in Settings → AI Providers or upgrade to Pro.',
      );
    }
    const msg = [errBody?.detail, errBody?.error, errBody?.title].find(
      (v): v is string => typeof v === 'string' && v.trim() !== '',
    );
    throw new Error(coachErrorMessage(res.status, msg?.trim()));
  }
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (!ct.includes('text/event-stream') || !res.body) {
    let json: AiCoachTurnResponse | null = null;
    try {
      json = (await res.json()) as AiCoachTurnResponse;
    } catch {
      throw new Error('The server returned an unexpected response. Please try again.');
    }
    if (!json || typeof json !== 'object' || typeof json.thread?.id !== 'string') {
      throw new Error('The server returned an incomplete AI Coach response. Please try again.');
    }
    onEvent({ type: 'done', response: json });
    return json;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalResponse: AiCoachTurnResponse | null = null;
  let sawTerminal = false;

  const dispatchBlock = (block: string) => {
    const lines = block.split('\n');
    let eventName = 'message';
    const dataLines: string[] = [];
    for (const raw of lines) {
      const line = raw.trimEnd();
      if (line.startsWith('event:')) eventName = line.slice(6).trim();
      else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
    }
    if (!dataLines.length) return;
    const rawData = dataLines.join('\n');
    let parsed: Record<string, unknown>;
    try {
      const candidate: unknown = JSON.parse(rawData);
      if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return;
      parsed = candidate as Record<string, unknown>;
    } catch {
      return;
    }
    if (eventName === 'delta' && typeof parsed.delta === 'string') {
      onEvent({ type: 'delta', delta: parsed.delta });
    } else if (eventName === 'tool_start' && typeof parsed.name === 'string') {
      onEvent({
        type: 'tool_start',
        name: parsed.name,
        ...(typeof parsed.toolCallId === 'string' ? { toolCallId: parsed.toolCallId } : {}),
        ...(typeof parsed.source === 'string' ? { source: parsed.source } : {}),
        ...(parsed.arguments !== undefined ? { arguments: parsed.arguments } : {}),
      });
    } else if (eventName === 'tool_result' && typeof parsed.name === 'string') {
      onEvent({
        type: 'tool_result',
        name: parsed.name,
        ok: Boolean(parsed.ok),
        durationMs: typeof parsed.durationMs === 'number' ? parsed.durationMs : 0,
        ...(typeof parsed.toolCallId === 'string' ? { toolCallId: parsed.toolCallId } : {}),
        ...(typeof parsed.source === 'string' ? { source: parsed.source } : {}),
      });
    } else if (eventName === 'pending_confirmation' && parsed.pendingConfirmation) {
      onEvent({
        type: 'pending_confirmation',
        pendingConfirmation: parsed.pendingConfirmation as AiCoachPendingConfirmation,
      });
    } else if (eventName === 'error') {
      sawTerminal = true;
      onEvent({
        type: 'error',
        error:
          typeof parsed.detail === 'string' && parsed.detail
            ? parsed.detail
            : typeof parsed.error === 'string' && parsed.error
              ? parsed.error
              : typeof parsed.title === 'string' && parsed.title
                ? parsed.title
                : 'AI Coach failed.',
      });
    } else if (eventName === 'done') {
      sawTerminal = true;
      const candidate = parsed as unknown as AiCoachTurnResponse;
      if (candidate?.thread && typeof candidate.thread.id === 'string') {
        finalResponse = candidate;
        onEvent({ type: 'done', response: finalResponse });
      } else {
        onEvent({
          type: 'error',
          error: 'AI Coach returned an incomplete response. Please try again.',
        });
      }
    }
  };

  while (true) {
    const { done, value } = await reader.read().catch((err: unknown) => {
      if (signal?.aborted) throw err;
      throw new Error(INTERRUPTED_MESSAGE, { cause: err });
    });
    if (done) break;
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
    let splitIdx = buffer.indexOf('\n\n');
    while (splitIdx !== -1) {
      const block = buffer.slice(0, splitIdx);
      buffer = buffer.slice(splitIdx + 2);
      if (block.trim()) dispatchBlock(block);
      splitIdx = buffer.indexOf('\n\n');
    }
  }
  if (buffer.trim()) dispatchBlock(buffer);
  if (!sawTerminal && !signal?.aborted) {
    throw new Error(INTERRUPTED_MESSAGE);
  }
  return finalResponse;
}

export async function streamAiCoachMessage(
  input: {
    threadId: string;
    content: string;
    useTools: boolean;
    contextKind?: AiCoachContextKind;
    contextItemId?: string;
    contextMeta?: Record<string, unknown>;
  },
  onEvent: (event: AiCoachStreamEvent) => void,
  signal?: AbortSignal,
): Promise<AiCoachTurnResponse | null> {
  return consumeCoachStream('/api/ai-coach/messages', input, onEvent, signal);
}

export async function confirmAiCoachTool(
  input: {
    threadId: string;
    approved: boolean;
    toolCallId?: string;
    arguments?: unknown;
  },
  onEvent: (event: AiCoachStreamEvent) => void,
  signal?: AbortSignal,
): Promise<AiCoachTurnResponse | null> {
  return consumeCoachStream('/api/ai-coach/confirm', input, onEvent, signal);
}
