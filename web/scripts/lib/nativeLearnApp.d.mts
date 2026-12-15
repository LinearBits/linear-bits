import type { GeneratedTarget } from './generated.mjs';

type Env = Record<string, string | undefined>;

export function nativeLearnAppRoot(padRoot: string, env?: Env): string | null;

export function nativeLearnAppTargets(
  padRoot: string,
  files: ReadonlyArray<readonly [path: string, body: string]>,
  env?: Env,
): GeneratedTarget[];
