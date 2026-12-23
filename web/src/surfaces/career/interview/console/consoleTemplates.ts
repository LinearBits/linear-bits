/**
 * Console profiles — save/load the whole console setup (layout + config +
 * duration + focus) as a named template. Built-in seeds cover the common
 * interview shapes; user templates persist locally. This is the capstone of the
 * "customizable & configurable" console.
 */
import type { InterviewFocus } from '@/lib/interview/interviewLaunch';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import type { StudioLayoutPrefs } from './studioApi';
import {
  defaultConsoleConfig,
  normalizeConsoleConfig,
  setConsoleConfig,
  type InterviewConsoleConfig,
} from './consoleConfig';
import { newId } from './interviewDomain';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { applyPrepPlan } from '@/store/interview/prepDraftStore';
import { saveLayoutPrefs } from './studioStore';
import { readStored, writeStored } from '@/lib/persistence/studioStorage';

const TEMPLATES_KEY = STORAGE_KEYS.INTERVIEW_CONSOLE_TEMPLATES;

export interface ConsoleTemplate {
  id: string;
  name: string;
  description?: string | undefined;
  builtin?: boolean | undefined;
  layout: StudioLayoutPrefs;
  config: InterviewConsoleConfig;
  durationMinutes: number;
  focus: InterviewFocus[];
}

function template(
  id: string,
  name: string,
  description: string,
  layout: StudioLayoutPrefs,
  durationMinutes: number,
  focus: InterviewFocus[],
  rubricTemplateId: string,
): ConsoleTemplate {
  return {
    id,
    name,
    description,
    builtin: true,
    layout,
    config: { ...defaultConsoleConfig(), rubricTemplateId },
    durationMinutes,
    focus,
  };
}

export const BUILTIN_TEMPLATES: ConsoleTemplate[] = [
  template(
    'balanced',
    'Balanced screen',
    'General-purpose loop: coding + behavioral, 45 minutes.',
    { preset: 'auto', mutedChannels: [], maximizedKind: null },
    45,
    ['coding', 'behavioral'],
    'balanced',
  ),
  template(
    'frontend-screen',
    'Frontend screen',
    'A 60-minute coding screen with the coding scorecard.',
    { preset: 'code', mutedChannels: [], maximizedKind: null },
    60,
    ['coding', 'behavioral'],
    'coding',
  ),
  template(
    'system-design',
    'System-design loop',
    'A 60-minute architecture discussion with the system-design scorecard.',
    { preset: 'board', mutedChannels: [], maximizedKind: null },
    60,
    ['system-design', 'behavioral'],
    'system-design',
  ),
  template(
    'behavioral',
    'Behavioral deep-dive',
    'A 45-minute values and behavioral conversation.',
    { preset: 'auto', mutedChannels: ['collab-code', 'whiteboard'], maximizedKind: null },
    45,
    ['behavioral'],
    'behavioral',
  ),
];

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
  };
}

function loadUserTemplates(): ConsoleTemplate[] {
  return readStored(
    'local',
    TEMPLATES_KEY,
    (raw) =>
      Array.isArray(raw) ? (raw.map(validateTemplate).filter(Boolean) as ConsoleTemplate[]) : null,
    () => [],
  );
}

function persistUserTemplates(rows: ConsoleTemplate[]): void {
  writeStored('local', TEMPLATES_KEY, rows);
}

/** Built-in seeds followed by user-saved profiles. */
export function listTemplates(): ConsoleTemplate[] {
  return [...BUILTIN_TEMPLATES, ...loadUserTemplates()];
}

export function getTemplate(id: string): ConsoleTemplate | undefined {
  return listTemplates().find((t) => t.id === id);
}

/** Upsert a user template (built-ins are immutable — an id clash forks a user copy). */
export function saveTemplate(input: Omit<ConsoleTemplate, 'builtin'>): ConsoleTemplate {
  const rows = loadUserTemplates();
  const next: ConsoleTemplate = { ...input, builtin: false };
  const idx = rows.findIndex((t) => t.id === next.id);
  if (idx >= 0) rows[idx] = next;
  else rows.push(next);
  persistUserTemplates(rows);
  return next;
}

export function deleteTemplate(id: string): void {
  persistUserTemplates(loadUserTemplates().filter((t) => t.id !== id));
}

/**
 * Apply a template to the live studio stores: config and the prep draft's
 * duration + focus — everything the profile copy promises. (`layout` is kept
 * in profile files for older copies; the board has no layout presets.)
 */
export function applyTemplate(t: ConsoleTemplate, runtime: AppRuntime = currentAppRuntime()): void {
  setConsoleConfig(t.config, runtime);
  saveLayoutPrefs(t.layout, runtime);
  applyPrepPlan({ durationMinutes: t.durationMinutes, focus: t.focus }, runtime);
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
  return { ok: true, template: saveTemplate(validated) };
}
