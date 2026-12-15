export function courseTrackPages(input: Record<string, unknown>): Map<string, string>;
export function prepareCourseTrackPages(input: Record<string, unknown>): unknown;
export function compileTrackStudySuite(input: Record<string, unknown>): Record<string, unknown>;
export function prepareJsonTrackExports(input: {
  root: string;
  loadTrack: () => Record<string, unknown>;
}): Record<string, unknown>;
export function loadJsonTrackSuite(root: string): Record<string, unknown>;
export function runJsonTrackCli(loadTrack: () => Record<string, unknown>, argv?: string[]): number;
export function isMainModule(importMetaUrl: string): boolean;
