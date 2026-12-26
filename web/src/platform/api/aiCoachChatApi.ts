import { apiServerHttpBase } from './config';
import { publishSessionUnauthorized } from '@/lib/session/sessionSignal';

export type AiCoachContextKind = 'general' | 'learn' | 'jobs' | 'erp' | 'workspace';

export interface AiCoachProviderStatus {
  configured: boolean;
  provider?: string;
  model?: string;
  source: string;
  byok: boolean;
}

export interface AiCoachPromptArg {
  name: string;
  description: string;
  required: boolean;
}

export interface AiCoachPromptSpec {
  source: string;
  serverName: string;
  name: string;
  title?: string;
  description: string;
  arguments?: AiCoachPromptArg[];
}

export interface AiCoachExternalServer {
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

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(apiUrl(path), {
    ...init,
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  });
  if (res.status === 401) {
    publishSessionUnauthorized(path);
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error || `Request failed (${res.status})`);
  }
  return (await res.json()) as T;
}

export async function getAiCoachStatus(signal?: AbortSignal): Promise<AiCoachStatusResponse> {
  return fetchJson<AiCoachStatusResponse>('/api/ai-coach/status', signal ? { signal } : undefined);
}

export async function listAiCoachThreads(signal?: AbortSignal): Promise<AiCoachThread[]> {
  const data = await fetchJson<{ threads: AiCoachThread[] }>(
    '/api/ai-coach/threads',
    signal ? { signal } : undefined,
  );
  return data.threads ?? [];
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

async function consumeCoachStream(
  path: string,
  body: unknown,
  onEvent: (event: AiCoachStreamEvent) => void,
  signal?: AbortSignal,
): Promise<AiCoachTurnResponse | null> {
  const res = await fetch(apiUrl(path), {
    method: 'POST',
    credentials: 'include',
    headers: {
      Accept: 'text/event-stream, application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    ...(signal ? { signal } : {}),
  });
  if (res.status === 401) {
    publishSessionUnauthorized(path);
  }
  if (!res.ok) {
    const errBody = (await res.json().catch(() => null)) as {
      error?: string;
      reason?: string;
    } | null;
    if (res.status === 402 && errBody?.reason === 'usage_limit_reached') {
      throw new Error(
        'Daily AI Coach limit reached on your plan. Add your own API key in Settings → AI Providers or upgrade to Pro.',
      );
    }
    throw new Error(errBody?.error || `AI Coach request failed (${res.status})`);
  }
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (!ct.includes('text/event-stream') || !res.body) {
    const json = (await res.json()) as AiCoachTurnResponse;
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
      parsed = JSON.parse(rawData) as Record<string, unknown>;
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
        error: typeof parsed.error === 'string' ? parsed.error : 'AI Coach failed.',
      });
    } else if (eventName === 'done') {
      sawTerminal = true;
      finalResponse = parsed as unknown as AiCoachTurnResponse;
      onEvent({ type: 'done', response: finalResponse });
    }
  };

  while (true) {
    const { done, value } = await reader.read();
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
    throw new Error(
      'Connection interrupted before AI Coach finished. Try reloading the conversation.',
    );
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
