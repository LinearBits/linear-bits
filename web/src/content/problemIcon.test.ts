import { describe, expect, it } from 'vitest';
import { Code2Icon, GitMergeIcon, SearchIcon, XIcon } from 'lucide-react';
import { patternQuestIcon } from './patternQuests/icons';
import { problemIconFor } from './problemIcon';

describe('problemIconFor', () => {
  it('uses pattern tags first', () => {
    expect(problemIconFor({ title: 'Two Sum', tags: ['binary-search'] })).toBe(
      patternQuestIcon('binary-search'),
    );
    expect(problemIconFor({ title: 'Two Sum', tags: ['bfs'] })).toBe(patternQuestIcon('bfs'));
  });

  it('maps familiar title cues to normal icons', () => {
    expect(
      problemIconFor(
        {
          title: 'Find intersection of two sorted',
          tags: ['array'],
        },
        'Two pointers',
      ),
    ).toBe(GitMergeIcon);
    expect(
      problemIconFor({
        title: 'Maximum product subarray',
        tags: ['array'],
      }),
    ).toBe(XIcon);
    expect(
      problemIconFor({
        title: 'Binary search in rotated array',
        tags: ['array'],
      }),
    ).toBe(SearchIcon);
    expect(
      problemIconFor({
        title: 'Find peak element',
        tags: ['array'],
      }),
    ).toBe(SearchIcon);
  });

  it('falls back to structure tags and then Code2', () => {
    expect(problemIconFor({ title: 'Kth largest in stream', tags: ['heap'] })).toBe(
      patternQuestIcon('heap'),
    );
    expect(problemIconFor({ title: 'Pair with target sum', tags: ['array'] }, 'Two pointers')).toBe(
      patternQuestIcon('two-pointers'),
    );
    expect(problemIconFor({ title: 'Mystery drill', tags: [] })).toBe(Code2Icon);
  });
});
