export interface SiblingCoursePack {
  slug: string;
  dir: string;
  relDir: string;
  packageName: string;
  pkg: Record<string, unknown>;
}

export declare function resolveSiblingCoursesDir(
  repoRoot?: string,
  env?: NodeJS.ProcessEnv,
): string | null;

export declare function resolveSiblingEncyclopediaDir(
  repoRoot?: string,
  env?: NodeJS.ProcessEnv,
): string | null;

export declare function discoverSiblingCoursePacks(
  repoRoot?: string,
  env?: NodeJS.ProcessEnv,
): SiblingCoursePack[];
