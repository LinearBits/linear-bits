import { describe, expect, it } from 'vitest';
import type { ResumeMapping } from '@/platform/api/resumesApi';
import { toLearnResumeMapping } from './learnResumeAdapter';

function jobsMapping(overrides: Partial<ResumeMapping> = {}): ResumeMapping {
  return {
    contact: {
      name: ' Jordan Rivera ',
      email: 'jordan@example.com',
      phone: '',
      location: 'Austin, TX',
      links: ['github.com/jrivera', '', 'github.com/jrivera'],
    },
    summary: '  Backend engineer.  ',
    skills: [
      { name: 'Go', category: 'Languages', tags: ['golang'], weight: 3 },
      { name: 'go', category: 'parsed', tags: [], weight: 1 },
      { name: 'Kafka', category: 'Streaming', tags: [], weight: 2 },
      { name: ' ', category: 'Languages', tags: [], weight: 1 },
      { name: 'PostgreSQL', category: 'general', tags: [], weight: 1 },
    ],
    experience: [
      {
        company: 'Northwind Payments ()',
        role: 'Senior Software Engineer',
        location: '',
        start: '2021',
        end: 'Present',
        current: true,
        bullets: [
          { text: 'Cut p99 latency 42%.', tags: ['perf'] },
          { text: '   ', tags: [] },
        ],
      },
      { company: '', role: '', start: '', end: '', bullets: [] },
    ],
    projects: [
      { name: 'RaftKV', link: 'github.com/jrivera/raftkv', tags: ['Go', 'Raft'], bullets: [] },
      { name: '', tags: [], bullets: [] },
    ],
    education: [
      {
        school: 'University of Texas at Austin',
        degree: 'B.S. Computer Science',
        start: '',
        end: '2018',
        details: '',
      },
      { school: '', degree: '', start: '', end: '', details: '' },
    ],
    certifications: ['CKA', { name: 'AWS SA Pro', issuer: 'Amazon', date: '2024' }, { name: '' }],
    awards: ['', 'Hackathon winner'],
    ...overrides,
  };
}

describe('toLearnResumeMapping', () => {
  it('flattens structured skills into unique names and keeps real categories', () => {
    const learn = toLearnResumeMapping(jobsMapping());

    expect(learn.skills).toEqual(['Go', 'Kafka', 'PostgreSQL']);
    expect(learn.skillCategories).toEqual([
      { category: 'Languages', skills: ['Go'] },
      { category: 'Streaming', skills: ['Kafka'] },
    ]);
  });

  it('uses the most recent role as the headline and tidies parser husks', () => {
    const learn = toLearnResumeMapping(jobsMapping());

    expect(learn.headline).toBe('Senior Software Engineer');
    expect(learn.experience).toEqual([
      {
        company: 'Northwind Payments',
        role: 'Senior Software Engineer',
        start: '2021',
        end: 'Present',
        current: true,
        bullets: [{ text: 'Cut p99 latency 42%.', tags: ['perf'] }],
      },
    ]);
  });

  it('drops blank rows and maps projects, education, and credentials', () => {
    const learn = toLearnResumeMapping(jobsMapping());

    expect(learn.contact).toEqual({
      name: 'Jordan Rivera',
      email: 'jordan@example.com',
      phone: '',
      location: 'Austin, TX',
      links: ['github.com/jrivera'],
    });
    expect(learn.summary).toBe('Backend engineer.');
    expect(learn.projects).toEqual([
      { name: 'RaftKV', link: 'github.com/jrivera/raftkv', technologies: ['Go', 'Raft'] },
    ]);
    expect(learn.education).toEqual([
      { school: 'University of Texas at Austin', degree: 'B.S. Computer Science', end: '2018' },
    ]);
    expect(learn.certifications).toEqual(['CKA', 'AWS SA Pro — Amazon — 2024']);
    expect(learn.awards).toEqual(['Hackathon winner']);
    expect(learn.publications).toBeUndefined();
  });

  it('omits optional fields an empty résumé has nothing for', () => {
    const learn = toLearnResumeMapping({
      contact: { name: '', email: '', phone: '', location: '', links: [] },
      summary: '',
      skills: [],
      experience: [],
      projects: [],
      education: [],
      certifications: [],
    });

    expect(learn).toEqual({
      contact: { name: '', email: '', phone: '', location: '', links: [] },
      summary: '',
      skills: [],
      experience: [],
      education: [],
      projects: [],
    });
  });
});
