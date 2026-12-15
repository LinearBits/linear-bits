export interface StudySuiteStats {
  topics: number;
  lessons: number;
  problems: number;
  checkpoints: number;
  labs: number;
  flashcards: number;
  glossaryTerms: number;
  bugDrills: number;
  examQuestions: number;
  estimatedMinutes: number;
  toolkitTools: number;
}

export interface StudySuiteData extends Record<string, unknown> {
  schema: 1;
  courseId: string;
  courseTitle: string;
  courseSummary: string;
  stats: StudySuiteStats;
}

export function compileNormalizedStudyData(input: Record<string, unknown>): StudySuiteData;
export function compilePackStudySuite(input: Record<string, unknown>): StudySuiteData;
export function buildCoursePackChapters(input: Record<string, unknown>): {
  course: Record<string, unknown>;
  navigation: Record<string, unknown>;
  chapters: Record<string, unknown>[];
  reviewCurriculum: Record<string, unknown>;
};
export function compileCoursePackStudySuite(input: Record<string, unknown>): StudySuiteData;
export function formatCheatSheetMarkdown(studyData: StudySuiteData): string;
export function formatGlossaryMarkdown(studyData: StudySuiteData): string;
export function formatAnkiTsv(studyData: StudySuiteData): string;
