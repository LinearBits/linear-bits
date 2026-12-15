import { describe, expect, it } from 'vitest';
import { MISSION_STAGES, MISSION_TEN_LINES, missionStageForRoute } from './missionStage';

describe('missionStage', () => {
  it('defines all four stages in order from 01 Picture to 04 Prove & land', () => {
    expect(MISSION_STAGES.map((stage) => `${stage.numeral} ${stage.verb}`)).toEqual([
      '01 Picture it',
      '02 Rebuild it',
      '03 Keep it',
      '04 Prove & land it',
    ]);
  });

  it('defines the canonical 10-line Purpose & Mission points', () => {
    expect(MISSION_TEN_LINES).toHaveLength(10);
    expect(MISSION_TEN_LINES[0]?.numeral).toBe('01');
    expect(MISSION_TEN_LINES[9]?.numeral).toBe('10');
  });

  it('keeps spaced review free and sells only account-saved review history as Pro', () => {
    const keep = MISSION_TEN_LINES.find((point) => point.numeral === '05')?.body ?? '';
    expect(keep).toMatch(/^Every solve feeds/);
    expect(keep).toContain('Review history is saved in this browser; Pro saves it to your account');
  });

  it('retires the free-core-set and Pro-only-language claims', () => {
    const prose = MISSION_TEN_LINES.map((point) => point.body).join(' ');
    expect(prose).not.toMatch(/core set|full library|Java free|Go and Python with Pro/i);
  });

  it('maps every internal module route to its corresponding mission stage', () => {
    expect(missionStageForRoute('memory-rooms')).toMatchObject({
      moduleLabel: 'Memory Rooms',
      stage: { id: 'picture', numeral: '01' },
    });
    expect(missionStageForRoute('memory-language')).toMatchObject({
      moduleLabel: 'BigO City',
      stage: { id: 'picture', numeral: '01' },
    });
    expect(missionStageForRoute('workspace')).toMatchObject({
      moduleLabel: 'Coding Studio',
      stage: { id: 'rebuild', numeral: '02' },
    });
    expect(missionStageForRoute('plans', 'browse')).toMatchObject({
      moduleLabel: 'Problem Library',
      stage: { id: 'rebuild', numeral: '02' },
    });
    expect(missionStageForRoute('plans', 'plans')).toMatchObject({
      moduleLabel: 'Practice Plans',
      stage: { id: 'rebuild', numeral: '02' },
    });
    expect(missionStageForRoute('dojo')).toMatchObject({
      moduleLabel: 'Recall Dojos',
      stage: { id: 'rebuild', numeral: '02' },
    });
    expect(missionStageForRoute('learn')).toMatchObject({
      moduleLabel: 'My Learning & Spaced Review',
      stage: { id: 'keep', numeral: '03' },
    });
    expect(missionStageForRoute('analytics')).toMatchObject({
      moduleLabel: 'Calibration Analytics',
      stage: { id: 'keep', numeral: '03' },
    });
    expect(missionStageForRoute('certifications')).toMatchObject({
      moduleLabel: 'Certifications',
      stage: { id: 'prove', numeral: '04' },
    });
    expect(missionStageForRoute('interviews')).toMatchObject({
      moduleLabel: 'Live Interview Rooms',
      stage: { id: 'prove', numeral: '04' },
    });
    expect(missionStageForRoute('jobs')).toMatchObject({
      moduleLabel: 'Jobs',
      stage: { id: 'prove', numeral: '04' },
    });
    expect(missionStageForRoute('tech')).toMatchObject({
      moduleLabel: 'Tech Encyclopedia',
      stage: { id: 'picture', numeral: '01' },
    });
    expect(missionStageForRoute('experiments')).toMatchObject({
      moduleLabel: 'Experiments Lab',
      stage: { id: 'rebuild', numeral: '02' },
    });
  });

  it('returns null on marketing and non-module routes', () => {
    expect(missionStageForRoute(undefined)).toBeNull();
    expect(missionStageForRoute('home')).toBeNull();
    expect(missionStageForRoute('pricing')).toBeNull();
    expect(missionStageForRoute('about')).toBeNull();
    expect(missionStageForRoute('privacy')).toBeNull();
  });
});
