import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { onAccountDeparture } from '@/lib/session/accountDeparture';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';

const TEMP_CODE_DRAFTS_TOKEN = createRuntimeToken<Map<string, string>>('store/temporaryCodeDrafts');

function draftsFor(runtime: AppRuntime): Map<string, string> {
  return runtime.get(TEMP_CODE_DRAFTS_TOKEN, (rt) => {
    const drafts = new Map<string, string>();
    onAccountDeparture(rt, () => {
      drafts.clear();
    });
    return drafts;
  });
}

export function loadTemporaryCodeDraft(
  key: string,
  runtime: AppRuntime = currentAppRuntime(),
): string {
  return draftsFor(runtime).get(key) ?? '';
}

export function saveTemporaryCodeDraft(
  key: string,
  value: string,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const drafts = draftsFor(runtime);
  if (value) drafts.set(key, value);
  else drafts.delete(key);
}

export function clearTemporaryCodeDrafts(runtime: AppRuntime = currentAppRuntime()): void {
  draftsFor(runtime).clear();
}
