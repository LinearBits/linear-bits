export interface SiblingSuiteMountSpec {
  readonly alias: string;
  readonly dir: string;
  readonly stub: boolean;
  readonly hostContract: boolean;
}

export interface SiblingSuiteSpec {
  readonly id: string;
  readonly title: string;
  readonly repo: string;
  readonly inRepoDir: string | null;
  readonly requireEnv: string;
  readonly stubDir: string;
  readonly modulesDir: string;
  readonly mounts: readonly SiblingSuiteMountSpec[];
  readonly requiredDirs: readonly string[];
  readonly graphDirs: readonly string[];
  readonly testDirs: readonly string[];
  readonly hostSeams: readonly string[];
}

export interface ResolvedSuiteMount {
  alias: string;
  stub: boolean;
  sourceDir: string;
  root: string;
}

export interface ResolvedSiblingSuite {
  id: string;
  title: string;
  repo: string;
  inRepoDir: string | null;
  requireEnv: string;
  repoRoot: string;
  stubRoot: string;
  modulesDir: string;
  requiredDirs: string[];
  graphDirs: string[];
  testDirs: string[];
  hostSeams: string[];
  mounts: ResolvedSuiteMount[];
}

export const SIBLING_SUITES: readonly SiblingSuiteSpec[];

export function resolveSiblingSuites(webRoot: string): ResolvedSiblingSuite[];

export function resolveSiblingSuite(webRoot: string, id: string): ResolvedSiblingSuite;

export function isSiblingMountAttached(suites: ResolvedSiblingSuite[], alias: string): boolean;

export function suiteMountFor(
  suites: readonly ResolvedSiblingSuite[],
  specifier: string,
): { suite: ResolvedSiblingSuite; mount: ResolvedSuiteMount; rest: string } | null;

export function missingSuiteDirs(
  suite: Pick<ResolvedSiblingSuite, 'requiredDirs'>,
  dirs?: readonly string[],
): string[];
