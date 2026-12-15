/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
  addFrameComment,
  buildFrameComment,
  commentsForFrame,
  groupCommentsByFrame,
  isFrameComment,
  loadFrameComments,
} from './frameComments';

describe('frameComments', () => {
  it('validates FrameComment shape', () => {
    expect(
      isFrameComment(
        buildFrameComment({
          frameIndex: 0,
          authorId: 'u',
          authorName: 'You',
          body: 'ok',
        }),
      ),
    ).toBe(true);
    expect(isFrameComment({ id: 'x', body: 'y' })).toBe(false);
  });

  it('groups and filters by frame index', () => {
    const a = buildFrameComment({
      frameIndex: 2,
      authorId: 'u',
      authorName: 'A',
      body: 'late',
      createdAt: 20,
    });
    const b = buildFrameComment({
      frameIndex: 0,
      authorId: 'u',
      authorName: 'A',
      body: 'early',
      createdAt: 10,
    });
    const c = buildFrameComment({
      frameIndex: 0,
      authorId: 'u',
      authorName: 'B',
      body: 'also',
      createdAt: 15,
    });
    expect(groupCommentsByFrame([a, b, c]).map((t) => t.frameIndex)).toEqual([0, 2]);
    expect(commentsForFrame([a, b, c], 0).map((x) => x.body)).toEqual(['early', 'also']);
  });

  it('normalizes pluginId case for localStorage keys', () => {
    localStorage.clear();
    addFrameComment('Two-Sum', 'solo', {
      frameIndex: 0,
      authorId: 'u',
      authorName: 'You',
      body: 'note',
    });
    expect(loadFrameComments('two-sum', 'solo')).toHaveLength(1);
    expect(loadFrameComments('TWO-SUM', 'solo')[0]?.body).toBe('note');
  });
});

afterEach(() => {
  localStorage.clear();
});
