import type { StudySuiteData } from './course-study-compiler.mjs';

export function plainText(value: unknown): string;
export function slug(value: unknown): string;
export function formatCheatSheetMarkdown(studyData: StudySuiteData): string;
export function formatGlossaryMarkdown(studyData: StudySuiteData): string;
export function formatAnkiTsv(studyData: StudySuiteData): string;
