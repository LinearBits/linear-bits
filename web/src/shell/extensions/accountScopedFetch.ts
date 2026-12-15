import { currentAccountSession, type AccountSession } from '@/lib/session/accountSession';
import { combinedAbortScope } from '@/lib/session/abortScope';

export async function accountScopedFetch(
  accountSession: AccountSession,
  fetchImpl: typeof fetch,
  path: string,
  init?: RequestInit,
): Promise<Response> {
  const assertCurrentAccount = () => {
    if (
      accountSession.signal.aborted ||
      currentAccountSession().identityEpoch !== accountSession.identityEpoch
    ) {
      throw new DOMException('The module account session changed.', 'AbortError');
    }
  };
  assertCurrentAccount();
  const request = combinedAbortScope([accountSession.signal, init?.signal]);
  let response: Response;
  try {
    request.assertActive();
    response = await fetchImpl(path, {
      ...init,
      credentials: 'include',
      signal: request.signal,
    });
    assertCurrentAccount();
    request.assertActive();
  } catch (error) {
    request.cleanup();
    throw error;
  }
  const readers = new Set(['json', 'text', 'arrayBuffer', 'blob', 'formData', 'bytes']);
  let pendingBodies = 0;
  const scopedResponse = (value: Response): Response => {
    let pending = value.body !== null;
    if (pending) pendingBodies += 1;
    const release = () => {
      if (pending) {
        pending = false;
        pendingBodies -= 1;
      }
      if (pendingBodies === 0) request.cleanup();
    };
    return new Proxy(value, {
      get(target, key) {
        assertCurrentAccount();
        const member: unknown = Reflect.get(target, key, target);
        if (key === 'clone') {
          return () => {
            assertCurrentAccount();
            return scopedResponse(target.clone());
          };
        }
        if (typeof member !== 'function') return member;
        if (typeof key === 'string' && readers.has(key)) {
          return async (...args: unknown[]) => {
            try {
              assertCurrentAccount();
              request.assertActive();
              const body: unknown = await Reflect.apply(member, target, args);
              assertCurrentAccount();
              request.assertActive();
              return body;
            } finally {
              release();
            }
          };
        }
        return member.bind(target);
      },
    });
  };
  const result = scopedResponse(response);
  if (pendingBodies === 0) request.cleanup();
  return result;
}
