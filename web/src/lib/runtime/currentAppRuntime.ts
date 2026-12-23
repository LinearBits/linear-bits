import type { AppRuntime } from './appRuntimeTypes';
import { createAppRuntime } from './createAppRuntime';

let installed: AppRuntime | null = null;

/**
 * The runtime of this browser tab, for code that was not handed one.
 *
 * Every function that takes a `runtime` defaults to this, so a caller that
 * leaves it out still reads and writes the state the app is using. Before this
 * default, such a call did nothing and said nothing.
 */
export function currentAppRuntime(): AppRuntime {
  installed ??= createAppRuntime();
  return installed;
}

/** Makes `runtime` the tab's runtime. `RuntimeProvider` calls this. */
export function installAppRuntime(runtime: AppRuntime): void {
  installed = runtime;
}
