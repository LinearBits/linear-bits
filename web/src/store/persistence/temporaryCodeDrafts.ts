import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';

const TEMP_CODE_DRAFTS_TOKEN = createRuntimeToken<Map<string, string>>('store/temporaryCodeDrafts');

function draftsFor(runtime: AppRuntime): Map<string, string> {
  return runtime.get(TEMP_CODE_DRAFTS_TOKEN, (rt) => {
    const drafts = new Map<string, string>();
    rt.onAccountReset(() => {
      drafts.clear();
    });
    return drafts;
  });
}

export function loadTemporaryCodeDraft(key: string, runtime?: AppRuntime): string {
  return runtime ? (draftsFor(runtime).get(key) ?? '') : '';
}

export function saveTemporaryCodeDraft(key: string, value: string, runtime?: AppRuntime): void {
  if (!runtime) return;
  const drafts = draftsFor(runtime);
  if (value) drafts.set(key, value);
  else drafts.delete(key);
}

export function clearTemporaryCodeDrafts(runtime?: AppRuntime): void {
  if (!runtime) return;
  draftsFor(runtime).clear();
}
