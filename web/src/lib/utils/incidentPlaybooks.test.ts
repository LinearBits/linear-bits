import { describe, expect, it } from 'vitest';
import {
  incidentWithheld,
  lockPaidIncidents,
  openIncidents,
  paidIncidentStanding,
} from './incidentPlaybooks';
import { TECH_SKILLS } from '@/content/techSkills.data';

const incident = (n: number) => ({ symptom: `s${n}`, rootCause: `r${n}`, mitigation: `m${n}` });

describe('paid incident answers', () => {
  it('keeps the first answer and the later symptoms only', () => {
    const locked = lockPaidIncidents({ incidentPlaybooks: [incident(1), incident(2)] });
    expect(locked.incidentPlaybooks).toEqual([
      incident(1),
      { symptom: 's2', rootCause: '', mitigation: '', locked: true },
    ]);
    expect(openIncidents(locked)).toEqual([incident(1)]);
  });

  it('treats a blanked answer as withheld even without the flag', () => {
    expect(incidentWithheld({ symptom: 's', rootCause: '', mitigation: '' })).toBe(true);
    expect(incidentWithheld(incident(1))).toBe(false);
  });

  it('tells which plan a loaded catalog was answered for', () => {
    const open = { incidentPlaybooks: [incident(1), incident(2)] };
    expect(paidIncidentStanding([{ incidentPlaybooks: [incident(1)] }])).toBe('none');
    expect(paidIncidentStanding([open])).toBe('open');
    expect(paidIncidentStanding([open, lockPaidIncidents(open)])).toBe('withheld');
  });

  it('locks the bundled catalog like a guest response', () => {
    expect(paidIncidentStanding(TECH_SKILLS)).toBe('withheld');
    for (const skill of TECH_SKILLS) expect(openIncidents(skill).length).toBeLessThanOrEqual(1);
  });
});
