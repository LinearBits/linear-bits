import { beforeEach, describe, expect, it } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import {
  composeSessionCanvas,
  flushInterviewBoard,
  queueInterviewCanvasSave,
  registerInterviewBoardFlush,
} from './boardFlushRegistry';

let runtime: AppRuntime;

beforeEach(() => {
  runtime = createTestRuntime();
});

describe('flushInterviewBoard', () => {
  // The whiteboard and the room board can both be mounted; End used to flush
  // only whichever registered last, and the other's debounced edits were sealed out.
  it('flushes every mounted writer, one after another', async () => {
    const order: string[] = [];
    let releaseFirst = () => {};
    const first = registerInterviewBoardFlush(
      () =>
        new Promise<void>((resolve) => {
          order.push('whiteboard:start');
          releaseFirst = () => {
            order.push('whiteboard:end');
            resolve();
          };
        }),
      undefined,
      runtime,
    );
    const second = registerInterviewBoardFlush(
      async () => {
        order.push('room');
      },
      undefined,
      runtime,
    );
    const done = flushInterviewBoard(undefined, runtime);
    await Promise.resolve();
    expect(order).toEqual(['whiteboard:start']);
    releaseFirst();
    await done;
    expect(order).toEqual(['whiteboard:start', 'whiteboard:end', 'room']);
    first();
    second();
  });

  it('keeps flushing the others when one rejects, and forgets an unregistered writer', async () => {
    const calls: string[] = [];
    const failing = registerInterviewBoardFlush(
      () => Promise.reject(new Error('offline')),
      undefined,
      runtime,
    );
    const gone = registerInterviewBoardFlush(
      async () => {
        calls.push('gone');
      },
      undefined,
      runtime,
    );
    const kept = registerInterviewBoardFlush(
      async () => {
        calls.push('kept');
      },
      undefined,
      runtime,
    );
    gone();
    await expect(flushInterviewBoard(undefined, runtime)).resolves.toBeUndefined();
    expect(calls).toEqual(['kept']);
    failing();
    kept();
  });

  it('serializes canvas writes and waits only for the session being ended', async () => {
    const order: string[] = [];
    let settleWhiteboard!: () => void;
    let settleOtherSession!: () => void;
    const whiteboard = queueInterviewCanvasSave(
      'first',
      () =>
        new Promise<void>((resolve) => {
          order.push('whiteboard');
          settleWhiteboard = resolve;
        }),
      runtime,
    );
    const roomBoard = queueInterviewCanvasSave(
      'first',
      async () => {
        order.push('room board');
      },
      runtime,
    );
    const other = queueInterviewCanvasSave(
      'second',
      () =>
        new Promise<void>((resolve) => {
          settleOtherSession = resolve;
        }),
      runtime,
    );
    const end = flushInterviewBoard('first', runtime).then(() => {
      order.push('end');
    });
    await Promise.resolve();
    expect(order).toEqual(['whiteboard']);

    settleWhiteboard();
    await Promise.all([whiteboard, roomBoard, end]);

    expect(order).toEqual(['whiteboard', 'room board', 'end']);
    settleOtherSession();
    await other;
  });
});

describe('composeSessionCanvas', () => {
  it('keeps the other writer’s part of the canvas', () => {
    const seed = { code: { language: 'go' }, elements: [{ id: 'old' }] };
    const board = composeSessionCanvas('compose-1', { ideaBoard: { notes: [] } }, seed, runtime);
    expect(board).toEqual({ ...seed, ideaBoard: { notes: [] } });
    const scene = composeSessionCanvas(
      'compose-1',
      { elements: [{ id: 'new' }] },
      undefined,
      runtime,
    );
    expect(scene).toEqual({
      code: { language: 'go' },
      elements: [{ id: 'new' }],
      ideaBoard: { notes: [] },
    });
    // The stored canvas only seeds the first write: later ones build on this tab's copy.
    expect(composeSessionCanvas('compose-1', { ideaBoard: {} }, seed, runtime).elements).toEqual([
      { id: 'new' },
    ]);
  });

  it('builds on a newly loaded canvas, so a reopened session keeps its end snapshot', () => {
    const loaded = { elements: [] };
    composeSessionCanvas('compose-4', { ideaBoard: { v: 1 } }, loaded, runtime);
    const reopened = { elements: [], ideaBoard: { v: 1 }, code: { language: 'go' } };
    expect(composeSessionCanvas('compose-4', { ideaBoard: { v: 2 } }, reopened, runtime)).toEqual({
      elements: [],
      code: { language: 'go' },
      ideaBoard: { v: 2 },
    });
  });

  it('keeps sessions apart and ignores a seed that is not an object', () => {
    composeSessionCanvas('compose-2', { ideaBoard: { a: 1 } }, undefined, runtime);
    expect(composeSessionCanvas('compose-3', { elements: [] }, [1, 2], runtime)).toEqual({
      elements: [],
    });
  });
});
