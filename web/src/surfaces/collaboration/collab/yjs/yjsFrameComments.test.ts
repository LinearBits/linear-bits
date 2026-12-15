import { describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { buildFrameComment } from '../frameComments';
import {
  deleteFrameComment,
  observeFrameComments,
  readFrameComments,
  writeFrameComment,
} from './yjsFrameComments';

describe('yjsFrameComments', () => {
  it('round-trips comments per plugin id', () => {
    const doc = new Y.Doc();
    const a = buildFrameComment({
      frameIndex: 0,
      authorId: 'u1',
      authorName: 'Ada',
      body: 'check mid',
      createdAt: 100,
    });
    const b = buildFrameComment({
      frameIndex: 2,
      authorId: 'u2',
      authorName: 'Bob',
      body: 'edge case',
      createdAt: 200,
    });
    writeFrameComment(doc, 'two-sum', a);
    writeFrameComment(doc, 'two-sum', b);
    writeFrameComment(
      doc,
      'binary-search',
      buildFrameComment({
        frameIndex: 0,
        authorId: 'u1',
        authorName: 'Ada',
        body: 'other plugin',
        createdAt: 150,
      }),
    );

    expect(readFrameComments(doc, 'two-sum')).toEqual([a, b]);
    expect(readFrameComments(doc, 'TWO-SUM')).toEqual([a, b]);
    expect(readFrameComments(doc, 'binary-search')).toHaveLength(1);
  });

  it('syncs across two docs via CRDT update', () => {
    const host = new Y.Doc();
    const guest = new Y.Doc();
    host.on('update', (update: Uint8Array) => {
      Y.applyUpdate(guest, update);
    });

    const comment = buildFrameComment({
      frameIndex: 1,
      authorId: 'host',
      authorName: 'Host',
      body: 'shared note',
      createdAt: 1,
    });
    writeFrameComment(host, 'two-sum', comment);

    expect(readFrameComments(guest, 'two-sum')).toEqual([comment]);
  });

  it('observeFrameComments emits on add and delete', () => {
    const doc = new Y.Doc();
    const seen: number[] = [];
    const stop = observeFrameComments(doc, 'two-sum', (comments) => {
      seen.push(comments.length);
    });
    expect(seen[0]).toBe(0);

    const comment = buildFrameComment({
      frameIndex: 0,
      authorId: 'u1',
      authorName: 'Ada',
      body: 'hi',
      createdAt: 1,
    });
    writeFrameComment(doc, 'two-sum', comment);
    expect(seen.at(-1)).toBe(1);

    deleteFrameComment(doc, 'two-sum', comment.id);
    expect(seen.at(-1)).toBe(0);
    stop();
  });

  it('observeFrameComments emits when the plugin map already exists', () => {
    // A guest joining a synced room already holds the plugin map, so the deep
    // observer has to be attached on subscribe, not only on root create.
    const doc = new Y.Doc();
    writeFrameComment(
      doc,
      'two-sum',
      buildFrameComment({
        frameIndex: 0,
        authorId: 'u1',
        authorName: 'Ada',
        body: 'first',
        createdAt: 1,
      }),
    );

    const seen: number[] = [];
    const stop = observeFrameComments(doc, 'two-sum', (comments) => {
      seen.push(comments.length);
    });
    expect(seen[0]).toBe(1);

    writeFrameComment(
      doc,
      'two-sum',
      buildFrameComment({
        frameIndex: 1,
        authorId: 'u2',
        authorName: 'Bob',
        body: 'later',
        createdAt: 2,
      }),
    );

    expect(seen.at(-1)).toBe(2);
    stop();
  });

  it('keeps both first comments when two peers write the same plugin concurrently', () => {
    const a = new Y.Doc();
    const b = new Y.Doc();
    const fromA = buildFrameComment({
      frameIndex: 0,
      authorId: 'a',
      authorName: 'Ada',
      body: 'from a',
      createdAt: 1,
    });
    const fromB = buildFrameComment({
      frameIndex: 0,
      authorId: 'b',
      authorName: 'Bob',
      body: 'from b',
      createdAt: 2,
    });
    writeFrameComment(a, 'two-sum', fromA);
    writeFrameComment(b, 'two-sum', fromB);

    const updateA = Y.encodeStateAsUpdate(a);
    const updateB = Y.encodeStateAsUpdate(b);
    Y.applyUpdate(a, updateB);
    Y.applyUpdate(b, updateA);

    expect(readFrameComments(a, 'two-sum')).toEqual([fromA, fromB]);
    expect(readFrameComments(b, 'two-sum')).toEqual([fromA, fromB]);
  });

  it('ignores invalid comment payloads', () => {
    const doc = new Y.Doc();
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    writeFrameComment(doc, 'two-sum', { id: 'bad' } as never);
    expect(readFrameComments(doc, 'two-sum')).toEqual([]);
    spy.mockRestore();
  });
});
