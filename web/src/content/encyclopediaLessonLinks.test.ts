import { describe, expect, it } from 'vitest';
import { LESSON_LINKS } from '@linearbits/encyclopedia/course-links';
import { TECH_SKILLS } from '@linearbits/encyclopedia';
import { buildCatalogWithPacks } from '@/plugins/authoringCatalog.testSupport';
import { encyclopediaEntriesForLesson, lessonIdsForEntry } from './encyclopediaLessonLinks';

describe('Tech Encyclopedia lesson links', () => {
  it('link real encyclopedia entries to lessons in the installed course packs', () => {
    const catalog = buildCatalogWithPacks();
    const entryIds = new Set(TECH_SKILLS.map((skill) => skill.id));
    expect(LESSON_LINKS.length).toBeGreaterThan(0);
    expect(LESSON_LINKS.map((link) => link.entryId).filter((id) => !entryIds.has(id))).toEqual([]);
    expect(
      LESSON_LINKS.flatMap((link) =>
        link.lessonIds.filter((id) => catalog.getItem(id)?.kind !== 'reading'),
      ),
    ).toEqual([]);
  });

  it('look up the lessons of an entry and the named entries of a lesson', async () => {
    expect(lessonIdsForEntry('sql')).toContain('database-joins-and-anti-joins');
    expect(lessonIdsForEntry('no-such-entry')).toEqual([]);
    expect(await encyclopediaEntriesForLesson('database-joins-and-anti-joins')).toEqual([
      { id: 'sql', name: 'SQL' },
      { id: 'postgresql', name: 'PostgreSQL' },
    ]);
    expect(await encyclopediaEntriesForLesson('no-such-lesson')).toEqual([]);
  });
});
