/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
  applicantIntakeHref,
  readApplicantHandoff,
  stashApplicantHandoff,
  takeApplicantHandoff,
  type ApplicantHandoff,
} from './applicantHandoff';

const HANDOFF: ApplicantHandoff = {
  candidateName: 'Maya Chen',
  candidateEmail: 'maya@example.com',
  notes: 'Staff engineer',
  resumeLinks: ['https://mayachen.dev/'],
  source: 'maya-chen.pdf',
};

describe('applicant hand-off', () => {
  afterEach(() => sessionStorage.clear());

  it('hands a résumé over once', () => {
    expect(stashApplicantHandoff(HANDOFF, 1000)).toBe(true);
    expect(readApplicantHandoff(1500)).toEqual(HANDOFF);
    expect(takeApplicantHandoff(2000)).toEqual(HANDOFF);
    expect(takeApplicantHandoff(3000)).toBeNull();
  });

  it('drops a stale or malformed hand-off', () => {
    stashApplicantHandoff(HANDOFF, 0);
    expect(takeApplicantHandoff(31 * 60 * 1000)).toBeNull();
    sessionStorage.setItem('linearbits.applicant-handoff.v1', '{nope');
    expect(takeApplicantHandoff()).toBeNull();
    sessionStorage.setItem(
      'linearbits.applicant-handoff.v1',
      JSON.stringify({ at: 5, handoff: { candidateName: 7, resumeLinks: ['a', 3] } }),
    );
    expect(takeApplicantHandoff(10)).toEqual({
      candidateName: '',
      candidateEmail: '',
      notes: '',
      resumeLinks: ['a'],
      source: '',
    });
  });

  it('opens Recruitment’s intake screen', () => {
    expect(applicantIntakeHref()).toBe('/erp/recruitment/intake');
  });
});
