import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import {
  getPlatformFetchAudienceKey,
  platformFetchResult,
  type PlatformResult,
} from './platformClient';
import {
  DEFAULT_THEME,
  DEFAULT_THEME_PRESET,
  type ThemePreset,
} from '@/styles/themes/themePresets';
import type { LayoutPreset } from '@/lib/canvas/layoutPrefs';
import { DEFAULT_PROGRAMMING_LANGUAGE, type ProgrammingLanguage } from '@/lib/programmingLanguage';

type Theme = 'dark' | 'light';
type Density = 'compact' | 'ultra' | 'spacious';
type Palette = 'default' | 'cb';

export interface UserSettings {
  theme?: Theme;
  themePreset?: ThemePreset;
  palette?: Palette;
  density?: Density;
  layoutPreset?: LayoutPreset;
  sound?: boolean;
  narrate?: boolean;
  animate?: boolean;
  /** Whether the global transport (play/step) bar is shown — mirrors tweaks.controls. */
  autoplay?: boolean;
  programmingLanguage?: ProgrammingLanguage;
  /**
   * The Jobs namespace (saved-search presets and other Jobs preferences). Jobs
   * owns its shape and writes it through {@link mergeSettingsNamespace}.
   */
  jobs?: unknown;
  /**
   * Learn-dashboard preparation profile (target role, experience, interview date).
   * Round-tripped opaquely — the dashboard owns and normalizes the shape, so a
   * value written by a newer client is preserved rather than dropped here.
   */
  learnProfile?: unknown;
  /** Weekly problem target for the learn dashboard. */
  weeklyGoal?: number;
  /** Unified onboarding choices (focus, role, completedAt). */
  onboarding?: unknown;
  /** Preferred top-level platform module focus/enablement choices. */
  modulePrefs?: unknown;
  memoryAlphabet?: unknown;
  memoryAlphabetStories?: unknown;
  memoryAlphabetRoom?: unknown;
  roomsStudio?: unknown;
  typeAlongPrefs?: unknown;
  /**
   * Server-owned change counters for the document-sized entries (memory
   * alphabet namespaces, rooms studio, type-along prefs, learn profile). A write
   * that passes the revisions it read as `expectedRevisions` is refused with a
   * 409 when another tab or device changed one of them since.
   */
  settingsRevisions?: Record<string, number>;
}

/**
 * The appearance/behaviour half of the blob — everything with an app-wide default.
 * The feature-owned entries (the Jobs namespace, learn profile, weekly goal) are opaque
 * to the settings sync and deliberately have no default here.
 */
export type AppearanceSettings = Omit<
  UserSettings,
  | 'jobs'
  | 'learnProfile'
  | 'weeklyGoal'
  | 'onboarding'
  | 'modulePrefs'
  | 'memoryAlphabet'
  | 'memoryAlphabetStories'
  | 'memoryAlphabetRoom'
  | 'roomsStudio'
  | 'typeAlongPrefs'
  | 'settingsRevisions'
>;

export const DEFAULT_USER_SETTINGS: Required<AppearanceSettings> = {
  theme: DEFAULT_THEME,
  themePreset: DEFAULT_THEME_PRESET,
  palette: 'default',
  density: 'compact',
  layoutPreset: 'TraceFocus',
  sound: false,
  narrate: false,
  animate: true,
  autoplay: true, // keep transport bar visible by default (matches app default)
  programmingLanguage: DEFAULT_PROGRAMMING_LANGUAGE,
};

const SETTINGS_PATH = '/api/profiles/me/settings';
const USER_SETTINGS_CACHE_TTL_MS = 5_000;

// Deduplicate simultaneous and back-to-back boot reads per account, invalidated on write.
interface UserSettingsRuntimeState {
  readonly pendingGets: Map<string, Promise<PlatformResult<UserSettings>>>;
  readonly resolvedGets: Map<string, { fetchedAt: number; result: PlatformResult<UserSettings> }>;
  writeEpoch: number;
  /** Serialize this client's writes; the server shallow-merges each top-level patch. */
  mergeQueue: Promise<unknown>;
}

const USER_SETTINGS_TOKEN = createRuntimeToken<UserSettingsRuntimeState>(
  'platform/api/userSettingsApi',
);

function settingsStateFor(runtime: AppRuntime): UserSettingsRuntimeState {
  return runtime.get(USER_SETTINGS_TOKEN, (rt) => {
    const state: UserSettingsRuntimeState = {
      pendingGets: new Map(),
      resolvedGets: new Map(),
      writeEpoch: 0,
      mergeQueue: Promise.resolve(),
    };
    rt.onAccountReset(() => {
      state.writeEpoch += 1;
      state.pendingGets.clear();
      state.resolvedGets.clear();
    });
    return state;
  });
}

export function invalidateUserSettingsCache(runtime: AppRuntime = currentAppRuntime()): void {
  const state = settingsStateFor(runtime);
  state.writeEpoch += 1;
  state.pendingGets.clear();
  state.resolvedGets.clear();
}

export function getUserSettings(
  runtime: AppRuntime = currentAppRuntime(),
): Promise<PlatformResult<UserSettings>> {
  const state = settingsStateFor(runtime);
  const audience = getPlatformFetchAudienceKey();
  const pending = state.pendingGets.get(audience);
  if (pending) return pending;
  const cached = state.resolvedGets.get(audience);
  if (cached && Date.now() - cached.fetchedAt < USER_SETTINGS_CACHE_TTL_MS) {
    return Promise.resolve(cached.result);
  }
  const epoch = state.writeEpoch;
  const request = platformFetchResult<UserSettings>(SETTINGS_PATH)
    .then((result) => {
      if (result.ok && epoch === state.writeEpoch && getPlatformFetchAudienceKey() === audience) {
        state.resolvedGets.set(audience, { fetchedAt: Date.now(), result });
      }
      return result;
    })
    .finally(() => {
      if (state.pendingGets.get(audience) === request) state.pendingGets.delete(audience);
    });
  state.pendingGets.set(audience, request);
  return request;
}

/** Revision per document-sized key that a write expects to still be current. */
export type ExpectedSettingsRevisions = Record<string, number>;

/** A refused settings write; `status` 409 means an expected revision moved on. */
class UserSettingsWriteError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'UserSettingsWriteError';
  }
}

async function putUserSettings(
  settings: UserSettings,
  expectedRevisions?: ExpectedSettingsRevisions,
  keepalive = false,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<PlatformResult<UserSettings>> {
  const audience = getPlatformFetchAudienceKey();
  const state = settingsStateFor(runtime);
  let writeEpoch = 0;
  if (state) {
    state.writeEpoch += 1;
    state.pendingGets.delete(audience);
    state.resolvedGets.delete(audience);
    writeEpoch = state.writeEpoch;
  }
  const result = await platformFetchResult<UserSettings>(SETTINGS_PATH, {
    method: 'PUT',
    body: JSON.stringify(expectedRevisions ? { ...settings, expectedRevisions } : settings),
    ...(keepalive ? { keepalive: true } : {}),
  });
  if (
    state &&
    result.ok &&
    writeEpoch === state.writeEpoch &&
    getPlatformFetchAudienceKey() === audience
  ) {
    state.resolvedGets.set(audience, { fetchedAt: Date.now(), result });
  }
  return result;
}

/**
 * Send only the changed fields. The server merges the patch into the stored blob
 * and refuses the write (5xx) when it cannot read that blob, so no client-side
 * read is needed first. A refusal rejects with `UserSettingsWriteError`.
 */
export function mergeUserSettings(
  patch: Partial<UserSettings>,
  isCurrent: () => boolean = () => true,
  expectedRevisions?: ExpectedSettingsRevisions,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<UserSettings | null> {
  return mergeUserSettingsResult(patch, isCurrent, expectedRevisions, runtime).then((put) => {
    if (put === null) return null;
    if (!put.ok)
      throw new UserSettingsWriteError(put.status, put.error || 'Could not save settings');
    return put.data ?? null;
  });
}

/**
 * Same serialized merge, but the HTTP outcome comes back as a `PlatformResult`
 * so a sync adapter can keep the status (401/413 must not look like a network
 * blip). `null` means the write was skipped because the audience or caller
 * context moved on.
 */
export function mergeUserSettingsResult(
  patch: Partial<UserSettings>,
  isCurrent: () => boolean = () => true,
  expectedRevisions?: ExpectedSettingsRevisions,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<PlatformResult<UserSettings> | null> {
  const audience = getPlatformFetchAudienceKey();
  const canWrite = () => audience === getPlatformFetchAudienceKey() && isCurrent();
  const execute = async () => {
    if (!canWrite()) return null;
    return await putUserSettings(patch, expectedRevisions, false, runtime);
  };
  const state = settingsStateFor(runtime);
  const run = state.mergeQueue.then(execute);
  // Keep the chain alive even if this run rejects, so later merges still proceed.
  state.mergeQueue = run.catch(() => undefined);
  return run;
}

/**
 * One keepalive PUT for a page that is going away: no read first and no wait
 * behind this client's write queue, because neither would finish after unload.
 * The caller merges against what it last read and passes that revision, so a
 * write another tab or device made since is refused (409) rather than lost.
 */
export function putUserSettingsOnPageHide(
  patch: Partial<UserSettings>,
  expectedRevisions?: ExpectedSettingsRevisions,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<PlatformResult<UserSettings>> {
  return putUserSettings(patch, expectedRevisions, true, runtime);
}

/** Feature namespaces a module owns whole and edits by read-modify-write. */
type SettingsNamespace = 'jobs' | 'roomsStudio';

/**
 * Read-modify-write one feature-owned namespace of the blob. The namespace is
 * replaced whole on PUT, so the stored value is read fresh (never the cached
 * boot read) right before the write, on this client's serialized write queue.
 * When the server keeps a revision for the namespace it is sent as the
 * expected revision; a 409 (another tab or device wrote it since) re-reads and
 * applies `update` once more instead of dropping that write. `null` means the
 * read or the write failed, or the account changed on the way.
 */
export function mergeSettingsNamespace(
  key: SettingsNamespace,
  update: (current: unknown) => unknown,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<UserSettings | null> {
  const audience = getPlatformFetchAudienceKey();
  const execute = async () => {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      if (audience !== getPlatformFetchAudienceKey()) return null;
      const read = await platformFetchResult<UserSettings>(SETTINGS_PATH, { cache: 'no-store' });
      if (!read.ok || !read.data || audience !== getPlatformFetchAudienceKey()) return null;
      const revision = read.data.settingsRevisions?.[key];
      const put = await putUserSettings(
        { [key]: update(read.data[key]) },
        typeof revision === 'number' ? { [key]: revision } : undefined,
        false,
        runtime,
      );
      if (put.ok) return put.data ?? null;
      if (put.status !== 409) return null;
    }
    return null;
  };
  const state = settingsStateFor(runtime);
  const run = state.mergeQueue.then(execute);
  state.mergeQueue = run.catch(() => undefined);
  return run;
}
