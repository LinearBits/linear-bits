/**
 * @vitest-environment happy-dom
 */
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const authMock = vi.hoisted(() => ({
  value: null as null | {
    loading: boolean;
    isAnonymous: boolean;
    profile: Record<string, unknown> | null;
    userId: string | null;
  },
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => authMock.value,
}));

import { SessionProvider, useSession } from './SessionProvider';

type Session = ReturnType<typeof useSession>;

function readSession(): Session {
  let session: Session | null = null;
  function Probe() {
    session = useSession();
    return null;
  }
  render(
    <SessionProvider>
      <Probe />
    </SessionProvider>,
  );
  if (!session) throw new Error('SessionProvider did not render');
  return session;
}

describe('company SessionProvider', () => {
  beforeEach(() => {
    authMock.value = { loading: false, isAnonymous: true, profile: null, userId: null };
  });
  afterEach(cleanup);

  it('keeps product links on this origin', () => {
    const { appUrl, jobUrl, erpUrl } = readSession();
    const origin = location.origin;
    expect(appUrl('/learn')).toBe(`${origin}/learn`);
    expect(jobUrl('/hub')).toBe(`${origin}/jobs`);
    expect(jobUrl('/hub?billing=success')).toBe(`${origin}/jobs?billing=success`);
    expect(jobUrl('/resumes')).toBe(`${origin}/jobs/resumes`);
    expect(jobUrl()).toBe(`${origin}/jobs`);
    expect(erpUrl()).toBe(`${origin}/erp`);
  });

  it('reads sign-in from the host session', () => {
    expect(readSession().signedIn).toBe(false);
    cleanup();
    authMock.value = { loading: false, isAnonymous: false, profile: null, userId: 'u-1' };
    expect(readSession().signedIn).toBe(true);
  });
});
