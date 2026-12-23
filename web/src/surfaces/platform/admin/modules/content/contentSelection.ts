import { pullAdminContentCatalog } from '@linearbits/shared/api/contentApi';
import {
  type ApiContentCourse,
  type ApiContentItem,
  type ApiContentSolution,
  type ApiContentTopic,
} from '@linearbits/shared/api/types';
import {
  CATALOG_BROADCAST_CHANNEL,
  isCatalogBroadcastMessage,
  notifyCatalogChanged,
} from '@linearbits/shared/catalogSync';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';

/** What the content workbench is currently editing. */
export type ContentSelection =
  | { kind: 'course'; course: ApiContentCourse }
  | { kind: 'topic'; course: ApiContentCourse; topic: ApiContentTopic }
  | { kind: 'item'; course: ApiContentCourse; topic: ApiContentTopic | null; item: ApiContentItem }
  | null;

interface AdminCatalogPullState {
  inflightCatalogPull: Promise<ApiContentCourse[] | null> | null;
  settledCatalog: { courses: ApiContentCourse[]; at: number } | null;
  crossTabWatch: BroadcastChannel | null;
}

const ADMIN_CATALOG_PULL_TOKEN = createRuntimeToken<AdminCatalogPullState>(
  'admin/contentCatalogPull',
);

function catalogPullState(runtime: AppRuntime): AdminCatalogPullState {
  return runtime.get(ADMIN_CATALOG_PULL_TOKEN, (rt) => {
    const state: AdminCatalogPullState = {
      inflightCatalogPull: null,
      settledCatalog: null,
      crossTabWatch: null,
    };
    rt.onAccountReset(() => {
      state.inflightCatalogPull = null;
      state.settledCatalog = null;
      state.crossTabWatch?.close();
      state.crossTabWatch = null;
    });
    return state;
  });
}

/**
 * Announce a catalog write. The BroadcastChannel never delivers to the context
 * that posted it, so the same-tab event is what the sibling Content Studio
 * channels (Create, Course health, the header counts) actually listen on.
 */
export function refreshAdminCatalog(runtime: AppRuntime) {
  invalidateAdminCatalogPull(runtime);
  notifyCatalogChanged();
  window.dispatchEvent(new Event('linear-pad-admin-catalog-refresh'));
}

/** How long a read-only side panel may reuse the last full catalog. */
const SETTLED_CATALOG_TTL_MS = 60_000;

/**
 * A write in another console tab announces itself on the catalog channel (the
 * one learner tabs refresh from); drop the settled copy so a side panel here
 * does not keep showing the pre-write tree for the rest of the TTL.
 */
function watchCrossTabCatalogWrites(runtime: AppRuntime, state: AdminCatalogPullState) {
  if (state.crossTabWatch || typeof BroadcastChannel === 'undefined') return;
  try {
    state.crossTabWatch = new BroadcastChannel(CATALOG_BROADCAST_CHANNEL);
  } catch {
    return;
  }
  state.crossTabWatch.addEventListener('message', (event: MessageEvent) => {
    if (isCatalogBroadcastMessage(event.data)) invalidateAdminCatalogPull(runtime);
  });
  // Node's channel holds the test worker's event loop open; browsers have no unref.
  (state.crossTabWatch as { unref?: () => void }).unref?.();
}

/**
 * The studio model, Create and Course health all reload on the same refresh
 * event, so each save used to start two or three identical full-catalog GETs.
 * Pulls that overlap share one request.
 *
 * `reuseSettled` is for panels that only read the tree for names and pickers
 * (memory rooms, plan templates, free set): they take the last settled catalog
 * while it is younger than the TTL instead of downloading it again. Editors
 * omit it and always get a fresh read. Any catalog write invalidates it.
 */
export function pullAdminCatalogShared(
  runtime: AppRuntime,
  options: { reuseSettled?: boolean } = {},
): Promise<ApiContentCourse[] | null> {
  const state = catalogPullState(runtime);
  if (
    options.reuseSettled &&
    state.settledCatalog &&
    Date.now() - state.settledCatalog.at < SETTLED_CATALOG_TTL_MS
  ) {
    return Promise.resolve(state.settledCatalog.courses);
  }
  if (state.inflightCatalogPull) return state.inflightCatalogPull;
  const pull: Promise<ApiContentCourse[] | null> = Promise.resolve(pullAdminContentCatalog())
    .then((courses) => {
      // A pull invalidated mid-flight may hold the pre-write tree; never keep it.
      if (courses && state.inflightCatalogPull === pull) {
        state.settledCatalog = { courses, at: Date.now() };
        watchCrossTabCatalogWrites(runtime, state);
      }
      return courses;
    })
    .finally(() => {
      if (state.inflightCatalogPull === pull) state.inflightCatalogPull = null;
    });
  state.inflightCatalogPull = pull;
  return pull;
}

/**
 * Call before any reload that must see a write or an explicit Refresh: a pull
 * that began earlier may already hold the pre-write catalog, so it is not joined,
 * and the settled copy side panels reuse is dropped.
 */
export function invalidateAdminCatalogPull(runtime: AppRuntime) {
  const state = catalogPullState(runtime);
  state.inflightCatalogPull = null;
  state.settledCatalog = null;
}

/** Defaults every create path must send for the completion contract. */
export function defaultItemInput(kind: 'problem' | 'reading' | 'quiz') {
  return {
    kind,
    curriculumRole: kind === 'quiz' ? 'assessment' : 'core',
    requiredForCompletion: true,
    skillIds: [] as string[],
    learningObjectives: [] as string[],
    contentVersion: '1',
    difficulty: kind === 'problem' ? 'Medium' : null,
    ...(kind === 'quiz' ? { passPct: 100 } : {}),
  };
}

export const SOURCE_URL_HINT = 'Use the site’s public origin for new source links.';

/** Validate the URL shape locally. The API checks which site owns the source. */
export function sourceUrlError(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  const invalid = 'Enter a full HTTP or HTTPS URL without credentials.';
  try {
    const url = new URL(value);
    const webURL = url.protocol === 'https:' || url.protocol === 'http:';
    return webURL && !url.username && !url.password ? null : invalid;
  } catch {
    return invalid;
  }
}

export function mapSolutions(sols: ApiContentSolution[] | null | undefined): ApiContentSolution[] {
  return (sols ?? []).map((s, i) => {
    const out: ApiContentSolution = {
      language: s.language,
      file: s.file || 'solution',
      code: s.code,
      isPrimary: s.isPrimary,
      sortOrder: s.sortOrder ?? i,
      ...(s.methodSummary?.trim() ? { methodSummary: s.methodSummary.trim() } : {}),
      ...(s.methodTimeComplexity?.trim()
        ? { methodTimeComplexity: s.methodTimeComplexity.trim() }
        : {}),
      ...(s.methodSpaceComplexity?.trim()
        ? { methodSpaceComplexity: s.methodSpaceComplexity.trim() }
        : {}),
      ...(s.approachId?.trim() ? { approachId: s.approachId.trim() } : {}),
      ...(s.approachLabel?.trim() ? { approachLabel: s.approachLabel.trim() } : {}),
    };
    if (s.id) out.id = s.id;
    return out;
  });
}

/** Returns the first reason a checkpoint body is unusable, or null when valid. */
export function validateCheckpointBody(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return 'Checkpoint body must be a JSON object.';
  }
  const questions = (payload as { questions?: unknown }).questions;
  if (!Array.isArray(questions) || questions.length === 0) {
    return 'Checkpoint body needs at least one question.';
  }
  for (const question of questions) {
    if (!question || typeof question !== 'object' || Array.isArray(question)) {
      return 'Every checkpoint question must be an object.';
    }
    const candidate = question as { id?: unknown; prompt?: unknown; choices?: unknown };
    if (typeof candidate.id !== 'string' || candidate.id.trim() === '') {
      return 'Every checkpoint question needs a stable id.';
    }
    if (typeof candidate.prompt !== 'string' || candidate.prompt.trim() === '') {
      return 'Every checkpoint question needs a prompt.';
    }
    if (!Array.isArray(candidate.choices) || candidate.choices.length < 2) {
      return 'Every checkpoint question needs at least two choices.';
    }
    const correct = candidate.choices.filter((choice) => {
      if (!choice || typeof choice !== 'object' || Array.isArray(choice)) return false;
      const value = choice as { label?: unknown; correct?: unknown; isCorrect?: unknown };
      return value.isCorrect === true || value.correct === true;
    }).length;
    const hasEmptyLabel = candidate.choices.some((choice) => {
      if (!choice || typeof choice !== 'object' || Array.isArray(choice)) return true;
      const label = (choice as { label?: unknown }).label;
      return typeof label !== 'string' || label.trim() === '';
    });
    if (hasEmptyLabel) {
      return 'Every checkpoint choice needs a label.';
    }
    if (correct !== 1) {
      return 'Every checkpoint question needs exactly one correct choice.';
    }
  }
  return null;
}
