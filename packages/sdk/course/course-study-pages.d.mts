export function safeJsonScript(data: unknown): string;
export function buildCourseDataAsset(studyData: Record<string, unknown>): string;
export function studySuiteBar(
  fromPath: string,
  studyData: Record<string, unknown>,
  active?: string,
): string;
export function itemStudyWidget(
  fromPath: string,
  itemId: string,
  itemKind: string,
  studyData: Record<string, unknown>,
): string;
export function buildStudySuitePages(
  studyData: Record<string, unknown>,
  options?: { math?: unknown },
): Map<string, string>;
