/**
 * Console profiles: the console setup (features, scorecard, length and focus)
 * kept under a name. Saved ones live in the account's template library; ones
 * saved before that library existed are moved over by `moveLocalProfiles`.
 */
import type { InterviewFocus } from '@/lib/interview/interviewLaunch';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import type { SavedTemplate, TemplateDefinition } from '@linearbits/shared/templates';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { currentAccountSession } from '@/lib/session/accountSession';
import { templateLibrary } from '@/lib/templates';
import type { StudioLayoutPrefs } from '@/store/interview/studioApi';
import {
  defaultConsoleConfig,
  getConsoleConfig,
  normalizeConsoleConfig,
  setConsoleConfig,
  type FeatureKey,
  type InterviewConsoleConfig,
} from './consoleConfig';
import { newId } from './interviewDomain';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { applyPrepPlan } from '@/store/interview/prepDraftStore';
import { saveLayoutPrefs } from './studioStore';
import { readStored, writeStored } from '@/lib/persistence/studioStorage';

const TEMPLATES_KEY = STORAGE_KEYS.INTERVIEW_CONSOLE_TEMPLATES;
export const PROFILE_SURFACE = 'interview-console-profiles';

/** What applying a profile sets. A profile without a list sets all of it. */
export const PROFILE_PARTS = ['features', 'scorecard', 'plan'] as const;
export type ProfilePart = (typeof PROFILE_PARTS)[number];

export interface ConsoleTemplate {
  id: string;
  name: string;
  description?: string | undefined;
  builtin?: boolean | undefined;
  layout: StudioLayoutPrefs;
  config: InterviewConsoleConfig;
  durationMinutes: number;
  focus: InterviewFocus[];
  parts?: ProfilePart[] | undefined;
}

export type ProfilePayload = Pick<
  ConsoleTemplate,
  'layout' | 'config' | 'durationMinutes' | 'focus' | 'parts'
>;

interface BuiltInProfile {
  id: string;
  name: string;
  description: string;
  preset?: StudioLayoutPrefs['preset'];
  muted?: string[];
  minutes: number;
  focus: InterviewFocus[];
  rubric: string;
  /** Features this round is better without. */
  off?: FeatureKey[];
}

function template(profile: BuiltInProfile): ConsoleTemplate {
  const config = defaultConsoleConfig();
  for (const key of profile.off ?? []) config.features[key] = false;
  return {
    id: profile.id,
    name: profile.name,
    description: profile.description,
    builtin: true,
    layout: {
      preset: profile.preset ?? 'auto',
      mutedChannels: profile.muted ?? [],
      maximizedKind: null,
    },
    config: { ...config, rubricTemplateId: profile.rubric },
    durationMinutes: profile.minutes,
    focus: profile.focus,
  };
}

export const BUILTIN_TEMPLATES: ConsoleTemplate[] = [
  template({
    id: 'balanced',
    name: 'Balanced screen',
    description: 'General-purpose loop: coding + behavioral, 45 minutes.',
    minutes: 45,
    focus: ['coding', 'behavioral'],
    rubric: 'balanced',
  }),
  template({
    id: 'frontend-screen',
    name: 'Frontend screen',
    description: 'A 60-minute build round with the frontend scorecard.',
    preset: 'code',
    minutes: 60,
    focus: ['coding', 'behavioral'],
    rubric: 'frontend',
  }),
  template({
    id: 'system-design',
    name: 'System-design loop',
    description: 'A 60-minute architecture discussion with the system-design scorecard.',
    preset: 'board',
    minutes: 60,
    focus: ['system-design', 'behavioral'],
    rubric: 'system-design',
  }),
  template({
    id: 'behavioral',
    name: 'Behavioral deep-dive',
    description: 'A 45-minute values and behavioral conversation.',
    muted: ['collab-code', 'whiteboard'],
    minutes: 45,
    focus: ['behavioral'],
    rubric: 'behavioral',
  }),
  template({
    id: 'phone-screen',
    name: 'Phone screen',
    description: 'Thirty minutes, one problem. Pacing nudges stay on, extras stay out of the way.',
    preset: 'code',
    minutes: 30,
    focus: ['coding'],
    rubric: 'coding',
    off: ['noteThreads', 'recordingLibrary', 'resumeAnalysis'],
  }),
  template({
    id: 'backend-api',
    name: 'Backend and API round',
    description: 'Build an endpoint, then make it safe to retry. Scored on failures and security.',
    preset: 'code',
    minutes: 60,
    focus: ['coding', 'system-design'],
    rubric: 'backend-api',
  }),
  template({
    id: 'code-review-round',
    name: 'Code review round',
    description: 'The candidate reviews a pull request instead of writing code from nothing.',
    preset: 'split',
    minutes: 45,
    focus: ['coding'],
    rubric: 'code-review',
    off: ['questionExtraction'],
  }),
  template({
    id: 'manager-round',
    name: 'Engineering manager round',
    description: 'People, delivery and judgment, with timestamped notes and no code panel.',
    muted: ['collab-code'],
    minutes: 60,
    focus: ['behavioral'],
    rubric: 'engineering-manager',
    off: ['practiceMode'],
  }),
  template({
    id: 'onsite-block',
    name: 'Onsite block',
    description:
      'Ninety minutes across coding, design and behavioral, with the full-loop scorecard.',
    preset: 'split',
    minutes: 90,
    focus: ['coding', 'system-design', 'behavioral'],
    rubric: 'full-loop',
  }),
  template({
    id: 'quiet-room',
    name: 'Quiet room',
    description: 'Only questions, notes and the scorecard. No nudges, no recording, no analysis.',
    minutes: 45,
    focus: ['coding', 'behavioral'],
    rubric: 'balanced',
    off: [
      'resumeAnalysis',
      'questionExtraction',
      'followUps',
      'coverageNudge',
      'agendaPacing',
      'nextQuestion',
      'audioRecording',
      'recordingLibrary',
      'practiceMode',
    ],
  }),
  template({
    id: 'mock-practice',
    name: 'Mock with a friend',
    description: 'Practice mode with follow-ups and coverage, scored the way a real loop would be.',
    preset: 'split',
    minutes: 45,
    focus: ['coding', 'behavioral'],
    rubric: 'coding',
    off: ['resumeAnalysis', 'debrief'],
  }),
];

const toPayload = ({
  layout,
  config,
  durationMinutes,
  focus,
  parts,
}: ConsoleTemplate): ProfilePayload => ({
  layout,
  config,
  durationMinutes,
  focus,
  ...(parts ? { parts } : {}),
});

export const PROFILE_DEFINITIONS: readonly TemplateDefinition<ProfilePayload>[] =
  BUILTIN_TEMPLATES.map((profile) => ({
    id: profile.id,
    title: profile.name,
    description: profile.description,
    payload: toPayload(profile),
  }));

function validateLayout(raw: unknown): StudioLayoutPrefs {
  const input = (raw ?? {}) as Partial<StudioLayoutPrefs>;
  const preset = input.preset;
  return {
    preset:
      preset === 'code' || preset === 'board' || preset === 'split' || preset === 'auto'
        ? preset
        : 'auto',
    mutedChannels: Array.isArray(input.mutedChannels)
      ? input.mutedChannels.filter((c): c is string => typeof c === 'string')
      : [],
    maximizedKind: typeof input.maximizedKind === 'string' ? input.maximizedKind : null,
  };
}

function validateTemplate(raw: unknown): ConsoleTemplate | null {
  if (!raw || typeof raw !== 'object') return null;
  const input = raw as Partial<ConsoleTemplate>;
  if (typeof input.id !== 'string' || typeof input.name !== 'string') return null;
  const focus = Array.isArray(input.focus)
    ? input.focus.filter(
        (f): f is InterviewFocus => f === 'coding' || f === 'system-design' || f === 'behavioral',
      )
    : [];
  return {
    id: input.id,
    name: input.name,
    description: typeof input.description === 'string' ? input.description : undefined,
    builtin: false,
    layout: validateLayout(input.layout),
    config: normalizeConsoleConfig(input.config),
    durationMinutes:
      typeof input.durationMinutes === 'number' && input.durationMinutes > 0
        ? input.durationMinutes
        : 45,
    focus,
    ...readParts(input.parts),
  };
}

function readParts(raw: unknown): Pick<ConsoleTemplate, 'parts'> {
  if (!Array.isArray(raw)) return {};
  const parts = PROFILE_PARTS.filter((part) => raw.includes(part));
  return parts.length === 0 || parts.length === PROFILE_PARTS.length ? {} : { parts };
}

/* ── Where saved profiles live ───────────────────────────────────────────── */

const library = () => templateLibrary('learn', PROFILE_SURFACE);

/** The library gives every template its own id; this keeps the one a profile had before. */
const movedFrom = (id: string) => `profile:${id}`;

/** A profile saved before the library, with the copy it became. */
type LocalProfile = ConsoleTemplate & {
  /** The library entry it became. */
  movedTo?: string | undefined;
  /** The account it went to, so the next person on this device does not get a copy. */
  movedFor?: string | undefined;
  /** The page load that moved it. */
  movedIn?: number | undefined;
};

function readLocalProfiles(): LocalProfile[] {
  return readStored(
    'local',
    TEMPLATES_KEY,
    (raw) =>
      Array.isArray(raw)
        ? raw.flatMap((row): LocalProfile[] => {
            const valid = validateTemplate(row);
            if (!valid) return [];
            const { movedTo, movedFor, movedIn } = row as LocalProfile;
            return [
              {
                ...valid,
                ...(typeof movedTo === 'string' ? { movedTo } : {}),
                ...(typeof movedFor === 'string' ? { movedFor } : {}),
                ...(typeof movedIn === 'number' ? { movedIn } : {}),
              },
            ];
          })
        : null,
    () => [],
  );
}

function writeLocalProfiles(rows: LocalProfile[]): void {
  writeStored('local', TEMPLATES_KEY, rows);
}

function savedProfile(item: SavedTemplate): ConsoleTemplate | null {
  return validateTemplate({
    ...(item.payload as object),
    id: item.id,
    name: item.title,
    description: item.when ?? item.description,
  });
}

/** Whether the library has this profile, or had it and the person deleted it there. */
function isInLibrary(row: LocalProfile): boolean {
  const { items, removed } = library().getState();
  return (
    items.some((item) => item.basedOn === movedFrom(row.id)) ||
    (row.movedTo !== undefined && row.movedTo in removed)
  );
}

/** Profiles still kept only on this device, such as one there was no room for. */
export function listLocalProfiles(): ConsoleTemplate[] {
  return readLocalProfiles().filter((row) => !isInLibrary(row));
}

/**
 * Move profiles saved on this device into the account's library. Safe to run
 * any number of times. A row leaves the old key only on a later visit that
 * finds it in the library: until the account's copy has been read and joined,
 * a full library can still drop what was just added.
 */
export function moveLocalProfiles(): void {
  const { accountId } = currentAccountSession();
  if (accountId === null) return;
  const visit = performance.timeOrigin;
  const rows = readLocalProfiles();
  if (rows.length === 0) return;
  const kept = rows.flatMap((row): LocalProfile[] => {
    if (row.movedFor !== undefined && row.movedFor !== accountId) return [row];
    if (row.movedIn === visit) return [row];
    if (isInLibrary(row)) return [];
    try {
      const saved = library().save<ProfilePayload>({
        title: row.name,
        when: row.description,
        payload: toPayload(row),
        basedOn: movedFrom(row.id),
      });
      return [{ ...row, movedTo: saved.id, movedFor: accountId, movedIn: visit }];
    } catch {
      // The library is full: the profile stays usable from this device.
      return [row];
    }
  });
  writeLocalProfiles(kept);
}

/** Built-in profiles, then saved ones. */
export function listTemplates(): ConsoleTemplate[] {
  const saved = library()
    .getState()
    .items.flatMap((item) => savedProfile(item) ?? []);
  return [...BUILTIN_TEMPLATES, ...saved, ...listLocalProfiles()];
}

export function getTemplate(id: string): ConsoleTemplate | undefined {
  const known = listTemplates().find((item) => item.id === id);
  if (known) return known;
  const moved = library()
    .getState()
    .items.find((item) => item.basedOn === movedFrom(id));
  return (moved && savedProfile(moved)) ?? undefined;
}

/**
 * Add a profile, or replace the saved one with this id. Built-in ones never
 * change: an id they use makes a copy. Throws when the library cannot take it.
 */
export function saveTemplate(input: Omit<ConsoleTemplate, 'builtin'>): ConsoleTemplate {
  const own = library()
    .getState()
    .items.find((item) => item.id === input.id || item.basedOn === movedFrom(input.id));
  const saved = library().save<ProfilePayload>({
    ...(own ? { id: own.id } : {}),
    title: input.name,
    when: input.description || undefined,
    payload: toPayload(input),
    basedOn: own ? own.basedOn : movedFrom(input.id),
  });
  return { ...input, id: saved.id, name: saved.title, builtin: false };
}

/** Returns a function that puts the profile back. */
export function deleteTemplate(id: string): () => void {
  const own = library()
    .getState()
    .items.find((item) => item.id === id || item.basedOn === movedFrom(id));
  if (own) {
    // One made on this device may still have a row under the old key.
    const rows = readLocalProfiles();
    const row = rows.find((item) => own.basedOn === movedFrom(item.id));
    if (row) writeLocalProfiles(rows.filter((item) => item !== row));
    return library().remove(own.id);
  }
  const rows = readLocalProfiles();
  const row = rows.find((item) => item.id === id);
  if (!row) return () => undefined;
  writeLocalProfiles(rows.filter((item) => item !== row));
  return () => {
    const now = readLocalProfiles();
    if (!now.some((item) => item.id === id)) writeLocalProfiles([...now, row]);
  };
}

/**
 * Apply a profile to the live stores: features, scorecard, and the prep
 * draft's length and focus, or only the parts it keeps. (`layout` is kept in
 * profile files for older copies; the board has no layout presets.)
 */
export function applyTemplate(t: ConsoleTemplate, runtime: AppRuntime = currentAppRuntime()): void {
  const sets = (part: ProfilePart) => !t.parts || t.parts.includes(part);
  const config = getConsoleConfig(runtime);
  setConsoleConfig(
    {
      ...(sets('features') ? t.config : config),
      rubricTemplateId: (sets('scorecard') ? t.config : config).rubricTemplateId,
    },
    runtime,
  );
  if (sets('features')) saveLayoutPrefs(t.layout, runtime);
  if (sets('plan')) {
    applyPrepPlan({ durationMinutes: t.durationMinutes, focus: t.focus }, runtime);
  }
}

/* ── Profile files (export / import) ─────────────────────────────────────── */

const PROFILE_FILE_KIND = 'interview-console-profile';

/** Serialize a profile for file export (built-in flag never travels). */
export function exportTemplateJson(t: ConsoleTemplate): string {
  return JSON.stringify(
    { kind: PROFILE_FILE_KIND, version: 1, profile: { ...t, builtin: false } },
    null,
    2,
  );
}

/** Suggested download name for an exported profile. */
export function profileFileName(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || 'console'}-profile.json`;
}

export type ImportTemplateResult =
  { ok: true; template: ConsoleTemplate } | { ok: false; error: string };

/**
 * Parse, validate, and save a profile from an exported file. Saved under a
 * fresh id so imports never clobber built-ins or existing saved profiles.
 */
export function importTemplateJson(raw: string): ImportTemplateResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'That file is not valid JSON.' };
  }
  // Accept the wrapped export shape or a bare profile object.
  const candidate =
    parsed &&
    typeof parsed === 'object' &&
    (parsed as { kind?: unknown }).kind === PROFILE_FILE_KIND
      ? (parsed as { profile?: unknown }).profile
      : parsed;
  const input = (candidate ?? {}) as Partial<ConsoleTemplate>;
  if (
    typeof input.name !== 'string' ||
    !input.name.trim() ||
    !input.layout ||
    typeof input.layout !== 'object' ||
    !input.config ||
    typeof input.config !== 'object'
  ) {
    return { ok: false, error: 'That file does not look like a console profile.' };
  }
  const validated = validateTemplate({ ...input, id: newId('tpl') });
  if (!validated) return { ok: false, error: 'That file does not look like a console profile.' };
  try {
    return { ok: true, template: saveTemplate(validated) };
  } catch (reason) {
    return {
      ok: false,
      error: reason instanceof Error ? reason.message : 'The profile could not be saved.',
    };
  }
}
