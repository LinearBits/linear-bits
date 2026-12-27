// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NETWORK_ERROR_MESSAGE, SERVER_ERROR_MESSAGE } from '@linearbits/shared/api';
import { listAiCoachThreads, streamAiCoachMessage } from './aiCoachChatApi';

describe('aiCoachChatApi', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('throws when an SSE stream closes without a terminal done or error event', async () => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode('event: delta\ndata: {"delta":"Partial"}\n\n'));
        controller.close();
      },
    });
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(stream, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      }),
    );
    const events: string[] = [];
    await expect(
      streamAiCoachMessage({ threadId: 't1', content: 'hi', useTools: true }, (ev) => {
        events.push(ev.type);
      }),
    ).rejects.toThrow(/Connection interrupted/);
    expect(events).toEqual(['delta']);
  });

  it('never shows a transport or operator string', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fetchSpy.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(listAiCoachThreads()).rejects.toThrow(NETWORK_ERROR_MESSAGE);
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'pq: deadlock detected' }), { status: 500 }),
    );
    await expect(listAiCoachThreads()).rejects.toThrow(SERVER_ERROR_MESSAGE);
    expect(fetchSpy.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
  });

  it('lets a caller cancel surface as a cancel', async () => {
    const controller = new AbortController();
    const cancelled = new DOMException('stopped', 'AbortError');
    vi.spyOn(globalThis, 'fetch').mockImplementationOnce(() => {
      controller.abort();
      return Promise.reject(cancelled);
    });
    await expect(listAiCoachThreads(controller.signal)).rejects.toBe(cancelled);
  });

  it('says the connection dropped when a stream breaks midway', async () => {
    const stream = new ReadableStream({
      pull(controller) {
        controller.error(new TypeError('network error'));
      },
    });
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } }),
    );
    await expect(
      streamAiCoachMessage({ threadId: 't1', content: 'hi', useTools: true }, () => {}),
    ).rejects.toThrow(/Connection interrupted/);
  });

  it('returns an actionable message on 402 usage_limit_reached', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({ error: 'usage limit reached', reason: 'usage_limit_reached' }),
        { status: 402, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    await expect(
      streamAiCoachMessage({ threadId: 't1', content: 'hi', useTools: true }, () => {}),
    ).rejects.toThrow(/Settings → AI Providers/);
  });
});
