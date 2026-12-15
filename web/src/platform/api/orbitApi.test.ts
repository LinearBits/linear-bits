import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearOrbitReaction,
  deleteOrbitComment,
  editOrbitComment,
  fetchOrbit,
  listMyOrbitComments,
  listOrbitComments,
  parseOrbitSnapshot,
  postOrbitComment,
  setOrbitReaction,
} from './orbitApi';

type Call = { path: string; init: RequestInit | undefined };

function stubFetch(status: number, body: unknown): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ path: String(input), init });
      return {
        ok: status >= 200 && status < 300,
        status,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => body,
        text: async () => JSON.stringify(body),
      } as unknown as Response;
    }),
  );
  return calls;
}

const snapshotBody = {
  entityType: 'item',
  entityId: 'two-sum-sorted',
  levels: [
    { reaction: 'locks-in', count: 0 },
    { reaction: 'over-the-top', count: 2 },
    { reaction: 'hard-to-picture', count: 1 },
  ],
  electrons: [
    {
      profileId: 'a',
      displayName: 'Ada',
      avatarSeed: 'buffer',
      reaction: 'hard-to-picture',
      reactedAt: 'x',
    },
    { profileId: 'b', displayName: 'Bob', avatarSeed: 'cache', reaction: 'meh', reactedAt: 'x' },
  ],
  overflow: { 'over-the-top': 3, bogus: 9 },
  mine: 'hard-to-picture',
  comments: [
    {
      id: 'c1',
      entityType: 'item',
      entityId: 'two-sum-sorted',
      author: { profileId: 'a', displayName: 'Ada', avatarSeed: 'buffer' },
      reaction: 'hard-to-picture',
      body: 'tricky pointer dance',
      createdAt: '2026-09-14T12:00:00Z',
      mine: true,
    },
    { id: '', body: 'no id, dropped' },
    { id: 'c2', entityType: 'item', entityId: 'two-sum-sorted', author: null, body: 'orphan' },
  ],
  nextBefore: '2026-09-14T11:00:00Z',
  nextBeforeId: 'c9',
  commentCount: 21,
  canModerate: false,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('orbitApi', () => {
  it('parses a snapshot liberally but keeps the shell vocabulary strict', () => {
    const snapshot = parseOrbitSnapshot(snapshotBody);
    expect(snapshot).not.toBeNull();
    expect(snapshot!.levels.map((level) => level.reaction)).toEqual([
      'locks-in',
      'over-the-top',
      'hard-to-picture',
    ]);
    // Bob reacted with a vote this build does not know: not on any shell.
    expect(snapshot!.electrons.map((electron) => electron.profileId)).toEqual(['a']);
    expect(snapshot!.overflow).toEqual({ 'over-the-top': 3 });
    expect(snapshot!.mine).toBe('hard-to-picture');
    expect(snapshot!.comments.map((comment) => comment.id)).toEqual(['c1', 'c2']);
    expect(snapshot!.comments[1]!.author).toBeNull();
    expect(snapshot!.comments[0]!.editedAt).toBeNull();
    expect(snapshot!.commentCount).toBe(21);
    expect(parseOrbitSnapshot({ entityType: 'planet', entityId: 'x' })).toBeNull();
  });

  it('reads the orbit from the entity route', async () => {
    const calls = stubFetch(200, snapshotBody);
    const result = await fetchOrbit('item', 'two-sum-sorted');
    expect(result.ok).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.path).toContain('/api/orbit/item/two-sum-sorted');
    expect(calls[0]!.init?.method ?? 'GET').toBe('GET');
  });

  it('reports an unreadable 200 as a failure rather than an empty orbit', async () => {
    stubFetch(200, { nope: true });
    const result = await fetchOrbit('item', 'two-sum-sorted');
    expect(result.ok).toBe(false);
  });

  it('puts and deletes the reaction on the reaction route', async () => {
    const put = stubFetch(200, { levels: snapshotBody.levels, mine: 'locks-in' });
    const set = await setOrbitReaction('memory_room', 'two-sum-sorted', 'locks-in');
    expect(set.ok && set.data?.mine).toBe('locks-in');
    expect(put[0]!.path).toContain('/api/orbit/memory_room/two-sum-sorted/reaction');
    expect(put[0]!.init?.method).toBe('PUT');
    expect(JSON.parse(String(put[0]!.init?.body))).toEqual({ reaction: 'locks-in' });

    const del = stubFetch(200, { levels: snapshotBody.levels, mine: null });
    const cleared = await clearOrbitReaction('memory_room', 'two-sum-sorted');
    expect(cleared.ok && cleared.data?.mine).toBeNull();
    expect(del[0]!.init?.method).toBe('DELETE');
  });

  it('posts a comment, omitting the reaction when none was picked', async () => {
    const calls = stubFetch(201, {
      comment: snapshotBody.comments[0],
      levels: snapshotBody.levels,
      mine: 'hard-to-picture',
    });
    const result = await postOrbitComment('item', 'two-sum-sorted', { body: 'hi', reaction: null });
    expect(result.ok && result.data?.comment.id).toBe('c1');
    expect(calls[0]!.path).toContain('/api/orbit/item/two-sum-sorted/comments');
    expect(calls[0]!.init?.method).toBe('POST');
    expect(JSON.parse(String(calls[0]!.init?.body))).toEqual({ body: 'hi' });
  });

  it('reads the signed-in learner’s own comments', async () => {
    const calls = stubFetch(200, { comments: [snapshotBody.comments[0]] });
    const page = await listMyOrbitComments(10);
    expect(page.ok && page.data?.comments).toHaveLength(1);
    const url = new URL(calls[0]!.path, 'http://x');
    expect(url.pathname).toContain('/api/orbit/comments/mine');
    expect(url.searchParams.get('limit')).toBe('10');
  });

  it('pages comments with the keyset cursor', async () => {
    const calls = stubFetch(200, { comments: [snapshotBody.comments[0]] });
    const page = await listOrbitComments(
      'item',
      'two-sum-sorted',
      { before: '2026-09-14T11:00:00Z', beforeId: 'c9' },
      5,
    );
    expect(page.ok && page.data?.comments).toHaveLength(1);
    expect(page.ok && page.data?.nextBefore).toBeNull();
    const url = new URL(calls[0]!.path, 'http://x');
    expect(url.pathname).toContain('/api/orbit/item/two-sum-sorted/comments');
    expect(url.searchParams.get('before')).toBe('2026-09-14T11:00:00Z');
    expect(url.searchParams.get('beforeId')).toBe('c9');
    expect(url.searchParams.get('limit')).toBe('5');
  });

  it('edits and deletes by comment id', async () => {
    const patch = stubFetch(200, { comment: { ...snapshotBody.comments[0], body: 'edited' } });
    const edited = await editOrbitComment('c1', 'edited');
    expect(edited.ok && edited.data?.comment.body).toBe('edited');
    expect(patch[0]!.path).toContain('/api/orbit/comments/c1');
    expect(patch[0]!.init?.method).toBe('PATCH');

    const del = stubFetch(204, null);
    const deleted = await deleteOrbitComment('c1');
    expect(deleted.ok).toBe(true);
    expect(del[0]!.init?.method).toBe('DELETE');
  });

  it('surfaces a 401 so the caller can prompt sign-in', async () => {
    stubFetch(401, { error: 'sign in required' });
    const result = await setOrbitReaction('item', 'two-sum-sorted', 'over-the-top');
    expect(result.ok).toBe(false);
    expect(!result.ok && result.status).toBe(401);
  });
});
