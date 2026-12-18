import type { StudySuiteData } from './course-study-compiler.mjs';

export function isMainModule(importMetaUrl: string): boolean;
export function runCourseCli(
  studyData: StudySuiteData | Record<string, unknown>,
  argv?: string[],
): number;
export function runCoursePackCli(packInput: Record<string, unknown>, argv?: string[]): number;
