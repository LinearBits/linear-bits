import { describe, expect, it } from 'vitest';
import { duplicateIdCandidates, duplicateItemBody, isIdConflict } from './duplicateItem';

const draft = {
  title: 'Intro',
  summary: 's',
  kind: 'reading',
  problemId: '',
  svg: '',
  icon: '',
  prereqs: 'a, b',
  curriculumRole: 'core',
  requiredForCompletion: true,
  skillIds: '',
  learningObjectives: 'one\ntwo',
  contentVersion: '',
  estimatedMinutes: 10,
  lessonBody: JSON.stringify({ blocks: [{ kind: 'prose', text: 'hi' }] }),
};
const target = { id: 'intro-copy', courseId: 'c', topicId: 't', sortOrder: 3 };

describe('duplicateIdCandidates', () => {
  it('starts at -copy and skips taken ids', () => {
    expect(duplicateIdCandidates('intro', new Set(['intro-copy']), 3)).toEqual([
      'intro-copy-2',
      'intro-copy-3',
      'intro-copy-4',
    ]);
  });

  it('does not stack -copy suffixes', () => {
    expect(duplicateIdCandidates('intro-copy-2', new Set(), 1)).toEqual(['intro-copy']);
  });
});

describe('duplicateItemBody', () => {
  it('copies the editable fields into a create body', () => {
    const res = duplicateItemBody(draft, target);
    expect(res.ok && res.body).toMatchObject({
      id: 'intro-copy',
      title: 'Intro (copy)',
      prereqs: ['a', 'b'],
      learningObjectives: ['one', 'two'],
      contentVersion: '1',
      problemId: null,
      lessonBody: { blocks: [{ kind: 'prose', text: 'hi' }] },
    });
  });

  it('refuses a problem item and an unparseable body', () => {
    expect(duplicateItemBody({ ...draft, kind: 'problem' }, target).ok).toBe(false);
    expect(duplicateItemBody({ ...draft, lessonBody: '{nope' }, target).ok).toBe(false);
  });
});

describe('isIdConflict', () => {
  it('recognises a 409 or the duplicate-id message', () => {
    expect(isIdConflict({ ok: false, error: 'x', status: 409 } as never)).toBe(true);
    expect(isIdConflict({ ok: false, error: 'an item with this id already exists' })).toBe(true);
    expect(isIdConflict({ ok: false, error: 'bad topic' })).toBe(false);
    expect(isIdConflict({ ok: true, data: {} })).toBe(false);
  });
});
