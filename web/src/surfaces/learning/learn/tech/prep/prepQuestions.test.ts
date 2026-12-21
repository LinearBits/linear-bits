import { describe, expect, it } from 'vitest';
import { GUIDE_ENTRY_IDS, loadTechGuide } from '@linearbits/encyclopedia/guides';
import { TECH_SKILLS, type TechSkillDef } from '@/content/techSkills.data';
import {
  buildDueQueue,
  buildPracticeQueue,
  dueByTopic,
  interviewPrepQuestions,
  loadPrepQuestions,
  PREP_TRACKS,
  topicPrepQuestions,
  topicQuestionIds,
  type PrepQuestion,
} from './prepQuestions';
import { prepHomeHref, prepRunHref, readPrepRun, type PrepRun } from './prepRoute';
import { answerPrepQuestion, startPrepSession } from './prepSessionState';
import { gradeTopicCard } from './topicReviewCards';

const NOW = Date.UTC(2026, 11, 21, 12);
const skillById = new Map(TECH_SKILLS.map((skill) => [skill.id, skill]));
const react = skillById.get('react')!;

function question(id: string, patch: Partial<PrepQuestion> = {}): PrepQuestion {
  return {
    id,
    skillId: 'a',
    skillName: 'A',
    level: 'core',
    question: id,
    answer: id,
    points: [],
    redFlags: [],
    followUps: [],
    source: 'guide',
    ...patch,
  };
}

describe('prep questions', () => {
  it('lists the same questions with and without the guide text', async () => {
    for (const id of GUIDE_ENTRY_IDS) {
      const skill = skillById.get(id)!;
      const questions = topicPrepQuestions(skill, await loadTechGuide(id));
      expect(questions.map((item) => item.id)).toEqual(topicQuestionIds(skill));
      expect(new Set(questions.map((item) => item.id)).size).toBe(questions.length);
      expect(questions.some((item) => item.source === 'derived')).toBe(false);
    }
  });

  it('uses assembled questions only where nothing was written, and never asks about your resume', () => {
    const plain = TECH_SKILLS.find((skill) =>
      skill.interviewQuestions?.every((item) => item.source === 'derived'),
    ) as TechSkillDef;
    const questions = topicPrepQuestions(plain, null);
    expect(questions.length).toBeGreaterThan(0);
    expect(questions.every((item) => item.source === 'derived')).toBe(true);
    expect(topicQuestionIds(plain)).toEqual(questions.map((item) => item.id));
    expect(interviewPrepQuestions(react).some((item) => item.id.includes('resume-verify'))).toBe(
      false,
    );
  });

  it('loads several topics at once', async () => {
    const { practice, all } = await loadPrepQuestions([react, skillById.get('redis')!]);
    expect(new Set(practice.map((item) => item.skillId))).toEqual(new Set(['react', 'redis']));
    expect(all.length).toBeGreaterThanOrEqual(practice.length);
  });

  it('only names topics that exist', () => {
    for (const track of PREP_TRACKS) {
      for (const id of track.topicIds) expect(skillById.has(id), `${track.id}: ${id}`).toBe(true);
    }
  });

  it('asks what is due, then new questions mixed across topics, then what is next', () => {
    const pool = [
      question('a-staff', { level: 'staff' }),
      question('a-core'),
      question('a-due'),
      question('a-overdue'),
      question('a-later'),
      question('b-core', { skillId: 'b' }),
    ];
    const card = (id: string, due: number) => ({
      ...gradeTopicCard({ id, skillId: 'a' }, undefined, 3, NOW),
      due,
    });
    const cards = {
      'a-due': card('a-due', NOW - 1),
      'a-overdue': card('a-overdue', NOW - 1000),
      'a-later': card('a-later', NOW + 1000),
    };
    const ids = (list: readonly PrepQuestion[]) => list.map((item) => item.id);
    expect(ids(buildPracticeQueue(pool, cards, 10, 'all', NOW))).toEqual([
      'a-overdue',
      'a-due',
      'a-core',
      'b-core',
      'a-staff',
      'a-later',
    ]);
    expect(ids(buildPracticeQueue(pool, cards, 10, 'staff', NOW))).toEqual(['a-staff']);
    expect(ids(buildDueQueue(pool, cards, 1, NOW))).toEqual(['a-overdue']);
    expect(dueByTopic(cards, new Map([['a', react]]), NOW)).toEqual([{ skill: react, due: 2 }]);
    expect(dueByTopic(cards, new Map(), NOW)).toEqual([]);
  });

  it('brings a missed question back once, after others', () => {
    const list = ['1', '2', '3', '4', '5'].map((id) => question(id));
    let state = answerPrepQuestion(startPrepSession(list), 1);
    expect(state.queue.map((item) => item.id)).toEqual(['2', '3', '4', '1', '5']);
    for (const rating of [3, 3, 3] as const) state = answerPrepQuestion(state, rating);
    state = answerPrepQuestion(state, 1);
    expect(state.queue.map((item) => item.id)).toEqual(['5']);
    expect(state.firstGrades.get('1')).toBe(1);
    expect(state.total).toBe(5);
  });

  it('round-trips a session through the address', () => {
    const run: PrepRun = { kind: 'set', skillIds: ['react', 'c++'], length: 5, level: 'core' };
    const search = (href: string) => new URL(href, 'https://example.test').search;
    expect(readPrepRun(search(prepRunHref(run)))).toEqual(run);
    expect(readPrepRun(search(prepRunHref({ kind: 'due' })))).toEqual({ kind: 'due' });
    expect(readPrepRun(search(prepHomeHref(['react'])))).toBeNull();
    expect(readPrepRun('?mode=prep&run=set&skills=react&n=9999&level=x')).toEqual({
      kind: 'set',
      skillIds: ['react'],
      length: 10,
      level: 'all',
    });
    expect(readPrepRun('?mode=prep&run=set')).toBeNull();
  });
});
