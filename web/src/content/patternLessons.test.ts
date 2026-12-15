import { describe, expect, it } from 'vitest';
import { javaLanguage } from '@codemirror/lang-java';
import { pythonLanguage } from '@codemirror/lang-python';
import { staticCatalog } from './staticCatalog';
import { getTag } from './tags';
import { allPatternLessons, getPatternLesson, normalizePatternLessonId } from './patternLessons';

function hasSyntaxError(code: string, language: 'java' | 'python'): boolean {
  const cursor = (language === 'java' ? javaLanguage : pythonLanguage).parser.parse(code).cursor();
  do {
    if (cursor.type.isError) return true;
  } while (cursor.next());
  return false;
}

describe('pattern lessons', () => {
  it('covers every pattern tag used by catalog problems', () => {
    const patternIds = Array.from(
      new Set(
        staticCatalog.items.flatMap((item) =>
          (item.tags ?? []).filter((tag) => getTag(tag).kind === 'pattern'),
        ),
      ),
    ).sort();

    const missing = patternIds
      .filter((id) => !getPatternLesson(normalizePatternLessonId(id)))
      .sort();

    expect(missing).toEqual([]);
  });

  it('supports pattern id normalization in lookups', () => {
    expect(getPatternLesson(' MST ')).toBeDefined();
    expect(getPatternLesson('minimum-spanning-tree')).toBeUndefined();
  });

  it('provides valid Java and Python implementations for every lesson', () => {
    const failures = allPatternLessons().flatMap((lesson) =>
      (['java', 'python'] as const).flatMap((language) => {
        const implementation = lesson.implementations.find((item) => item.lang === language);
        return implementation && !hasSyntaxError(implementation.code, language)
          ? []
          : [`${lesson.id}:${language}`];
      }),
    );

    expect(failures).toEqual([]);
  });

  it('enriches every pattern lesson with an explicit invariant and boundary checklist', () => {
    for (const lesson of allPatternLessons()) {
      expect(lesson.invariant?.trim().length, `${lesson.id} invariant`).toBeGreaterThan(20);
      expect(lesson.boundaryChecks?.length, `${lesson.id} boundaryChecks`).toBeGreaterThanOrEqual(
        3,
      );
      expect(lesson.pitfalls.length, `${lesson.id} pitfalls`).toBeGreaterThanOrEqual(2);
    }
  });
});
