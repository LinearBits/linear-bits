// @vitest-environment happy-dom
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { announceAccountStateCleared } from '@/lib/session/accountStateCleared';
import {
  getResumeStudioState,
  resetResumeStudioStoreForTests,
  saveResumeStudioState,
  seedInterviewPrepFromResume,
  useResumeStudioState,
} from './resumeStore';

afterEach(() => {
  localStorage.clear();
  resetResumeStudioStoreForTests();
});

describe('resumeStore (F040 isolation & SSR safety)', () => {
  it('clears in-memory snapshots when account state is cleared', () => {
    saveResumeStudioState('acct-a', { targetCompany: 'Secret Corp', rawText: 'Private CV' });
    expect(getResumeStudioState('acct-a').targetCompany).toBe('Secret Corp');

    localStorage.clear();
    announceAccountStateCleared();

    expect(getResumeStudioState('acct-a').targetCompany).toBe('');
    expect(getResumeStudioState('acct-a').rawText).toBe('');
  });

  it('uses a stable frozen server snapshot so SSR does not loop infinitely', () => {
    function SsrProbe() {
      const [state] = useResumeStudioState('acct-ssr');
      return <div>{state.targetRole}</div>;
    }
    const html = renderToString(<SsrProbe />);
    expect(html).toContain('Staff Distributed Systems Engineer');
  });

  it('does not fabricate a sample resume when seeding interview prep without a resume', () => {
    const draft = seedInterviewPrepFromResume({
      resume: null,
      targetRole: '',
      targetCompany: '',
      questions: [],
      atsScore: null,
    });
    expect(draft.candidate).toBe('');
    expect(draft.questionsOverride).toBeUndefined();
  });
});
