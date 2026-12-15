/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { collabSession, interviewSession } from '@/lib/session';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  clearHostInterviewSessions,
  readHostInterviewSession,
  saveHostInterviewSession,
} from './hostSessionStore';

describe('hostSessionStore', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    window.localStorage.clear();
  });

  it('round-trips the hosted interview for its room, in this tab only', () => {
    const session = interviewSession('two-sum', undefined, { sessionId: 'sess-1' });
    saveHostInterviewSession('ABCDEFGH', session);

    expect(readHostInterviewSession('abcdefgh')).toEqual(session);
    expect(readHostInterviewSession('OTHERROOM')).toBeNull();
    expect(window.localStorage.length).toBe(0);
  });

  it('keeps a collab room’s copy apart from interview reads', () => {
    saveHostInterviewSession('ABCDEFGH', collabSession());
    expect(readHostInterviewSession('ABCDEFGH')).toBeNull();
    expect(readHostInterviewSession('ABCDEFGH', 'collab')).toEqual({ kind: 'collab' });
  });

  it('stores nothing for a solo board', () => {
    saveHostInterviewSession('ABCDEFGH', { kind: 'solo' });
    expect(readHostInterviewSession('ABCDEFGH')).toBeNull();
    expect(readHostInterviewSession('ABCDEFGH', 'collab')).toBeNull();
  });

  it('rejects a stored value that is not a valid interview session', () => {
    const key = STORAGE_KEYS.INTERVIEW_HOST_SESSION('ABCDEFGH');
    window.sessionStorage.setItem(key, '{not json');
    expect(readHostInterviewSession('ABCDEFGH')).toBeNull();
    window.sessionStorage.setItem(
      key,
      JSON.stringify({ kind: 'interview', interviewRuntime: { timer: { durationMs: 'NaN' } } }),
    );
    expect(readHostInterviewSession('ABCDEFGH')).toBeNull();
  });

  it('clears every stored host session', () => {
    saveHostInterviewSession('ROOMONE1', interviewSession('a'));
    saveHostInterviewSession('ROOMTWO2', interviewSession('b'));
    clearHostInterviewSessions();
    expect(readHostInterviewSession('ROOMONE1')).toBeNull();
    expect(readHostInterviewSession('ROOMTWO2')).toBeNull();
  });
});
