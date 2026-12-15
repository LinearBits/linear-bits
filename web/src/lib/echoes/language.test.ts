import { describe, expect, it } from 'vitest';
import type { EchoGroup } from './types';
import { echoGroupsForLanguage } from './language';

const group = (key: string, languages: string[]): EchoGroup => ({
  key,
  kind: 'statement',
  label: key,
  members: languages.map((lang, index) => ({
    problemId: `${key}-${index}`,
    title: `${lang} problem`,
    difficulty: 'Easy',
    lang,
    sectionIndex: 0,
    snippet: lang,
    level: 'statement',
  })),
  size: languages.length,
});

describe('echoGroupsForLanguage', () => {
  it('keeps only groups and examples in the global language', () => {
    const groups = echoGroupsForLanguage(
      [group('mixed', ['go', 'python', 'java']), group('python-only', ['python'])],
      'go',
    );

    expect(groups).toHaveLength(1);
    expect(groups[0]?.members.map((member) => member.lang)).toEqual(['go']);
    expect(groups[0]?.size).toBe(1);
  });
});
