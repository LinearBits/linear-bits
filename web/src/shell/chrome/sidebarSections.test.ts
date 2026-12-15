import { describe, expect, it } from 'vitest';
import type { BrowseTrack } from '@/content/taxonomy';
import { splitTrackSections } from './sidebarSections';

const track = (id: string): BrowseTrack =>
  ({ id, title: id, summary: '', icon: 'BookOpen', categoryIds: [] }) as unknown as BrowseTrack;

const shape = (sections: ReturnType<typeof splitTrackSections>) =>
  sections.map((section) => [section.id, section.label, section.tracks.map((t) => t.id)]);

describe('splitTrackSections', () => {
  it('places pack tracks in the section their pack names', () => {
    const tracks = [
      'algorithms',
      'ext-calculus',
      'ext-physics',
      'ext-optics',
      'ext-misc',
      'golang-tiny',
    ];
    const packSections = new Map([
      ['golang-tiny', 'Programming languages'],
      ['ext-calculus', 'mathematics'],
      ['ext-physics', 'Physics'],
      ['ext-optics', ' Physics '],
      ['algorithms', 'Physics'],
    ]);
    expect(shape(splitTrackSections(tracks.map(track), packSections))).toEqual([
      ['prep', 'Interview prep', ['algorithms']],
      ['languages', 'Programming languages', ['golang-tiny']],
      ['mathematics', 'Mathematics', ['ext-calculus']],
      [expect.stringMatching(/^pack-physics-[a-z0-9]+$/), 'Physics', ['ext-physics', 'ext-optics']],
      ['courses', 'Courses', ['ext-misc']],
    ]);
  });

  it('keeps pack tracks under Courses when no section is declared', () => {
    expect(shape(splitTrackSections([track('ext-calculus')]))).toEqual([
      ['courses', 'Courses', ['ext-calculus']],
    ]);
  });

  it('keeps labels that share a slug in separate sections', () => {
    const sections = splitTrackSections(
      ['ext-cpp', 'ext-cs', 'ext-zh', 'ext-ru'].map(track),
      new Map([
        ['ext-cpp', 'C++'],
        ['ext-cs', 'C#'],
        ['ext-zh', '数学'],
        ['ext-ru', 'Математика'],
      ]),
    );
    expect(sections.map((section) => section.label)).toEqual(['C++', 'C#', '数学', 'Математика']);
    expect(new Set(sections.map((section) => section.id)).size).toBe(4);
    for (const section of sections) expect(section.id).toMatch(/^pack-[a-z0-9-]+$/);
  });
});
