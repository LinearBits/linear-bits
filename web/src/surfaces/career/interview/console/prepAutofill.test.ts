// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import {
  applyJobTextToDraft,
  extractCompanyFromJobText,
  extractRoleFromJobText,
  getSuggestedQuestions,
  inferFocusFromJobText,
  looksLikeJobText,
  setSuggestedQuestions,
} from './prepAutofill';
import {
  __resetPrepStoreForTests,
  getPrepDraft,
  getPrepUnconfirmed,
  updatePrepDraft,
} from '@/store/interview/prepDraftStore';

const JD = `Senior Backend Engineer
Company: Analytical Engines

About the role
We are looking for a senior engineer to design distributed systems at scale.
Responsibilities include architecture reviews, mentoring, and cross-functional collaboration.
Requirements: strong coding skills in Python or Golang, experience with Kafka and microservice
infrastructure, and clear communication with stakeholders.`;

let runtime: AppRuntime;
beforeEach(() => {
  runtime = createTestRuntime();
});

afterEach(() => {
  __resetPrepStoreForTests();
  setSuggestedQuestions([], runtime);
});

describe('JD autofill', () => {
  it('detects job-shaped text and rejects stray pastes', () => {
    expect(looksLikeJobText(JD)).toBe(true);
    expect(looksLikeJobText('hello world')).toBe(false);
  });

  it('extracts role, company, and focus deterministically', () => {
    expect(extractRoleFromJobText(JD)).toBe('Senior Backend Engineer');
    expect(extractCompanyFromJobText(JD)).toBe('Analytical Engines');
    const focus = inferFocusFromJobText(JD);
    expect(focus).toContain('coding');
    expect(focus).toContain('system-design');
    expect(focus).toContain('behavioral');
  });

  it('applies to the draft, marks fields unconfirmed, and fills the suggestion tray', () => {
    const result = applyJobTextToDraft(JD, runtime);
    expect(result.ok).toBe(true);
    expect(result.applied).toContain('role');
    expect(result.applied).toContain('company');
    expect(getPrepDraft().role).toBe('Senior Backend Engineer');
    expect(getPrepDraft().company).toBe('Analytical Engines');
    expect(getPrepUnconfirmed()).toContain('role');
    expect(getSuggestedQuestions(runtime).length).toBeGreaterThan(0);
  });

  it('returns ok:false with a reason when title and company stay empty', () => {
    const vague = `We are looking for someone great.
Responsibilities include shipping features and collaborating with stakeholders.
Requirements: strong coding skills.`;
    const result = applyJobTextToDraft(vague);
    expect(result.ok).toBe(false);
    expect(result.reason).toMatch(/title|company/i);
  });

  it('never clobbers fields the host already edited', () => {
    updatePrepDraft('role', 'Engineering Manager');
    updatePrepDraft('company', 'Existing Co');
    updatePrepDraft('objective', 'My custom objective.');
    updatePrepDraft('focus', ['behavioral']);
    const result = applyJobTextToDraft(JD);
    expect(result.applied).not.toContain('role');
    expect(result.applied).not.toContain('company');
    expect(result.applied).not.toContain('objective');
    expect(result.applied).not.toContain('focus');
    expect(getPrepDraft().role).toBe('Engineering Manager');
    expect(getPrepDraft().objective).toBe('My custom objective.');
    expect(getPrepDraft().focus).toEqual(['behavioral']);
  });

  it('fills focus only while it is still at the defaults', () => {
    const result = applyJobTextToDraft(JD);
    expect(result.applied).toContain('focus');
    expect(getPrepDraft().focus).toEqual(inferFocusFromJobText(JD));
  });
});
