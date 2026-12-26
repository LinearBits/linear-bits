// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { streamAiCoachMessage } from './aiCoachChatApi';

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
