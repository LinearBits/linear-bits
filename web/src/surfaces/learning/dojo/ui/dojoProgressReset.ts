import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { platformFetchResult } from '@/platform';
import { resetAllDojoProgress } from '@/store/dojo/dojoProgressExport';

/**
 * Erase every Dojo game's progress. A signed-in learner's completions also live
 * on the server, which only ever raises them, so a browser-only reset came back
 * on the next sync: the server copy goes first. False when that fails, and then
 * nothing is erased here either.
 */
export async function eraseDojoProgress(
  account: boolean,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<boolean> {
  if (account) {
    const result = await platformFetchResult<unknown>('/api/dojo/progress', { method: 'DELETE' });
    if (!result.ok) return false;
    // The reload's page-hide flush would push the old levels straight back.
    const { suspendDojoProgressSync } = await import('@/store/dojo/dojoProgressSync');
    suspendDojoProgressSync(runtime);
  }
  resetAllDojoProgress();
  return true;
}
