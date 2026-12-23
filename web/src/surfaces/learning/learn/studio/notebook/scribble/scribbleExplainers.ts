import { SCRIBBLE_SPEC_IDS } from '@/content/_generated/scribbleSpecIds';
import { getPackProblemLinks } from '@/core/packProblemLinks';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { pullProblemDoodlesResult } from '@/platform/api/contentApi';
import { registerContentAudienceCacheClearer } from '@/platform/api/contentBodyCache';
import type { ScribbleExplainer } from './ScribbleStepLayout';
import type { ScribbleSpec } from './spec/scribbleSpec';

/*
 * Problems that have a doodle explainer. Specs end on the verbatim reference
 * solution, so they never ship in a JS chunk: the browser holds only the id
 * list, and `GET /api/content/problems/{id}/doodles` serves a spec to viewers
 * the problem's solution gate already lets in. The TS files under specs/ are
 * the authoring source (`npm run export-scribble-specs` exports them).
 *
 * A problem's other solutions have explainers too. The reference explainer
 * lists them (`methods`), and `?method=<approachId>` serves one to viewers the
 * problem page shows that alternate's code to.
 */

const IDS: ReadonlySet<string> = new Set(SCRIBBLE_SPEC_IDS);

export function hasScribbleExplainer(itemId: string): boolean {
  return IDS.has(itemId) || getPackProblemLinks(itemId)?.doodles === true;
}

/** The API withheld the explainer: this viewer may not see the solution yet. */
export class ScribbleLockedError extends Error {
  constructor(itemId: string) {
    super(`doodle explainer for ${itemId} is locked`);
    this.name = 'ScribbleLockedError';
  }
}

async function fetchSpec(itemId: string, method: string | undefined): Promise<ScribbleSpec> {
  const result = await pullProblemDoodlesResult(itemId, method);
  if (!result.ok) {
    if (result.status === 401 || result.status === 403) throw new ScribbleLockedError(itemId);
    throw new Error(result.error);
  }
  const spec = result.data as ScribbleSpec | null;
  if (
    !spec ||
    spec.itemId !== itemId ||
    spec.solution?.approachId !== method ||
    !Array.isArray(spec.steps)
  ) {
    throw new Error(`no doodle explainer for ${method ? `${itemId}/${method}` : itemId}`);
  }
  return spec;
}

const SCRIBBLE_PENDING_TOKEN = createRuntimeToken<Map<string, Promise<ScribbleExplainer>>>(
  'learning/scribbleExplainers/pending',
);

function pendingLoadsOf(runtime: AppRuntime): Map<string, Promise<ScribbleExplainer>> {
  return runtime.get(SCRIBBLE_PENDING_TOKEN, (rt) => {
    const pending = new Map<string, Promise<ScribbleExplainer>>();
    // A spec is painted for the viewer who asked; after a sign-out, an account
    // switch or a lost plan the next viewer must ask the API, not reuse it.
    registerContentAudienceCacheClearer(() => pending.clear(), rt);
    rt.onAccountReset(() => pending.clear());
    return pending;
  });
}

function fetchExplainer(itemId: string, method?: string): Promise<ScribbleExplainer> {
  if (!hasScribbleExplainer(itemId)) {
    return Promise.reject(new Error(`no scribble explainer for ${itemId}`));
  }
  return Promise.all([import('./spec/buildSpecExplainer'), fetchSpec(itemId, method)]).then(
    ([builder, spec]) => builder.buildSpecExplainer(spec),
  );
}

/**
 * One shared load per explainer (overlapping import()s race in Vitest): the
 * problem's reference explainer, or with `method`, one of its alternate
 * solutions'. A failed or locked load is forgotten, so the next open — after
 * a sign-in or an upgrade — asks again.
 */
export function loadScribbleExplainer(
  itemId: string,
  method?: string,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<ScribbleExplainer> {
  const pending = pendingLoadsOf(runtime);
  const key = method ? `${itemId}/${method}` : itemId;
  let chunk = pending.get(key);
  if (!chunk) {
    const next = fetchExplainer(itemId, method);
    chunk = next;
    pending.set(key, chunk);
    next.catch(() => {
      if (pending.get(key) === next) pending.delete(key);
    });
  }
  return chunk;
}
