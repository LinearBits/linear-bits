import { describe, expect, it } from 'vitest';
import { parseContentImport } from './contentImport';

describe('parseContentImport', () => {
  it('parses quoted CSV and out-of-order parent rows for preview', () => {
    expect(
      parseContentImport(
        'draft.csv',
        [
          'type,id,title,courseId,topicId,summary,difficulty,sortOrder',
          'problem,p,"Two, then one",c,t,"Read ""once""",Easy,2',
          'topic,t,Topic,c,,,,1',
          'course,c,Course,,,,,0',
        ].join('\n'),
      ),
    ).toEqual([
      {
        type: 'problem',
        id: 'p',
        title: 'Two, then one',
        courseId: 'c',
        topicId: 't',
        summary: 'Read "once"',
        difficulty: 'Easy',
        sortOrder: 2,
      },
      { type: 'topic', id: 't', title: 'Topic', courseId: 'c', sortOrder: 1 },
      { type: 'course', id: 'c', title: 'Course', sortOrder: 0 },
    ]);
  });

  it('accepts a JSON array and rejects unsupported or repeated content', () => {
    expect(
      parseContentImport(
        'draft.json',
        JSON.stringify([
          { type: 'problem', id: 'p', title: 'Problem', courseId: 'c', topicId: 't' },
        ]),
      ),
    ).toHaveLength(1);
    expect(() =>
      parseContentImport(
        'draft.json',
        JSON.stringify([{ type: 'course', id: 'c', title: 'Course', published: true }]),
      ),
    ).toThrow('published is not a supported column');
    expect(() =>
      parseContentImport('draft.csv', 'type,id,title\ncourse,c,First\ncourse,c,Second'),
    ).toThrow('repeat course id c');
  });

  it('carries the access tier of a problem row and refuses it elsewhere', () => {
    const rows = parseContentImport(
      'draft.csv',
      [
        'type,id,title,courseId,topicId,access',
        'problem,open,Open,c,t,Free',
        'problem,paid,Paid,c,t,pro',
        'problem,plain,Plain,c,t,',
      ].join('\n'),
    );
    expect(rows.map((row) => row.access)).toEqual(['free', 'pro', undefined]);
    expect(() =>
      parseContentImport(
        'draft.csv',
        'type,id,title,courseId,topicId,access\nproblem,p,P,c,t,gold',
      ),
    ).toThrow('access must be pro or free');
    expect(() =>
      parseContentImport('draft.csv', 'type,id,title,access\ncourse,c,Course,free'),
    ).toThrow('course cannot set courseId, topicId, difficulty, or access');
  });

  it('blocks missing placement and invalid difficulty before upload', () => {
    expect(() =>
      parseContentImport('draft.csv', 'type,id,title,courseId,topicId\nproblem,p,Problem,c,'),
    ).toThrow('problem needs courseId and topicId');
    expect(() =>
      parseContentImport(
        'draft.json',
        JSON.stringify([
          {
            type: 'problem',
            id: 'p',
            title: 'Problem',
            courseId: 'c',
            topicId: 't',
            difficulty: 'Impossible',
          },
        ]),
      ),
    ).toThrow('difficulty must be Easy, Medium, or Hard');
  });
});
