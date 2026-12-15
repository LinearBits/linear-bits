import { COURSE_GROUPS } from './courseGrouping';
import { isRequiredCurriculumItem } from './courseCompletion';
import type { Catalog } from './catalog';

type CurriculumContractStatus = 'ready' | 'blocked';

export interface CurriculumContractResult {
  categoryId: string;
  status: CurriculumContractStatus;
  foundationLessonCount: number;
  corePracticeCount: number;
  checkpointCount: number;
  issues: string[];
}

/** Audit every standard category against the minimum teach-practice-assess contract. */
export function auditCurriculumContract(catalog: Catalog): CurriculumContractResult[] {
  return COURSE_GROUPS.map((category) => {
    const course = catalog.courses.find((candidate) => candidate.id === category.id);
    const items = course?.topics.flatMap((topic) => topic.items) ?? [];
    const required = items.filter(isRequiredCurriculumItem);
    const foundationLessonCount = required.filter(
      (item) => item.kind === 'reading' && item.curriculumRole === 'core',
    ).length;
    const corePracticeCount = required.filter(
      (item) => item.kind === 'problem' && item.curriculumRole === 'practice',
    ).length;
    const checkpointCount = required.filter(
      (item) => item.kind === 'quiz' && item.curriculumRole === 'assessment',
    ).length;
    const issues: string[] = [];
    if (corePracticeCount === 0) issues.push('missing curated core practice');
    if (foundationLessonCount === 0) issues.push('missing foundation lesson');
    if (checkpointCount === 0) issues.push('missing checkpoint');
    if (required.some((item) => item.learningObjectives.length === 0)) {
      issues.push('missing learning objectives');
    }
    return {
      categoryId: category.id,
      status: issues.length === 0 ? 'ready' : 'blocked',
      foundationLessonCount,
      corePracticeCount,
      checkpointCount,
      issues,
    };
  });
}
