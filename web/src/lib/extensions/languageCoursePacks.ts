const courseIds: Readonly<Record<string, string | undefined>> = {
  go: 'golang-tiny',
  java: 'java-micro-coding',
  python: 'python-micro-coding',
};

export function installedTrackId(packId: string): string {
  return languageCourseId(packId) ?? `ext-${packId}`;
}

export function languageCourseId(packId: string): string | undefined {
  return Object.hasOwn(courseIds, packId) ? courseIds[packId] : undefined;
}

/** The editor language a language course teaches (`golang-tiny` → `go`). */
export function courseLanguage(courseId: string): string | undefined {
  return Object.keys(courseIds).find((language) => courseIds[language] === courseId);
}
