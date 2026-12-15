/**
 * Type-along persistence — personal bests, a short run history, and global
 * preferences (sound / mode toggles). All keyed off the studio item so a
 * learner's records survive across sessions and problems.
 */
import { isRecord } from '@/lib/utils/isRecord';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { eachStorageKey, safeLocalStorage } from '@/lib/persistence/safeStorage';
import { readStorageJson, removeStorageValue, writeStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS, STORAGE_TYPEALONG_RECORD_PREFIXES } from '@/store/storageKeys';

export interface TypeAlongRun {
  /** Net words-per-minute (chars / 5 / minutes). */
  wpm: number;
  /** Accuracy percentage, 0–100. */
  accuracy: number;
  mistakes: number;
  /** Elapsed seconds for the run. */
  seconds: number;
  /** Epoch ms the run finished (stamped by the caller). */
  at: number;
}

export interface TypeAlongBest {
  wpm: number;
  accuracy: number;
  /** Fastest completion, seconds. */
  seconds: number;
}

const HISTORY_LIMIT = 12;

/**
 * Schema version stamped onto every persisted type-along value (best / history /
 * prefs). Bump this whenever one of those shapes changes so the migrate* helpers can
 * migrate (or cleanly reset) old records instead of silently failing validation and
 * wiping a learner's stats.
 */
const SCHEMA_VERSION = 1;

/**
 * Preferences carry their OWN version, separate from best/history above: the
 * pref shape grows often (new toggles) while records rarely change, and bumping
 * one must never reset the other. Any stored prefs at a version we recognize
 * (<= this) migrate forward by coercion — {@link coercePrefs} default-fills new
 * fields.
 */
const PREFS_VERSION = 2;

interface VersionedBest {
  version: number;
  best: TypeAlongBest;
}
interface VersionedHistory {
  version: number;
  runs: TypeAlongRun[];
}
interface VersionedPrefs {
  version: number;
  prefs: TypeAlongPrefs;
}

function num(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}
/** Finite and non-negative — wpm, seconds and mistakes are all counts. */
function nonNegNum(v: unknown): v is number {
  return num(v) && v >= 0;
}
function clampAccuracy(v: number): number {
  return Math.min(100, Math.max(0, v));
}
/**
 * Parse a stored best. A negative wpm/seconds rejects the whole record (→ null) and
 * accuracy is clamped into 0–100, so a corrupt value can never be enshrined as a
 * permanent record.
 */
function sanitizeBest(v: unknown): TypeAlongBest | null {
  if (!isRecord(v)) return null;
  if (!nonNegNum(v.wpm) || !nonNegNum(v.seconds) || !num(v.accuracy)) return null;
  return { wpm: v.wpm, accuracy: clampAccuracy(v.accuracy), seconds: v.seconds };
}

function sanitizeRun(v: unknown): TypeAlongRun | null {
  if (!isRecord(v)) return null;
  if (!nonNegNum(v.wpm) || !nonNegNum(v.mistakes) || !nonNegNum(v.seconds) || !num(v.accuracy))
    return null;
  return {
    wpm: v.wpm,
    accuracy: clampAccuracy(v.accuracy),
    mistakes: v.mistakes,
    seconds: v.seconds,
    at: num(v.at) ? v.at : Date.now(),
  };
}

function sanitizeRuns(v: unknown): TypeAlongRun[] {
  if (!Array.isArray(v)) return [];
  return v.map(sanitizeRun).filter((r): r is TypeAlongRun => r !== null);
}

/** Force a freshly-recorded run into valid ranges before it is stored. */
function clampRun(run: TypeAlongRun): TypeAlongRun {
  return {
    wpm: nonNegNum(run.wpm) ? run.wpm : 0,
    accuracy: num(run.accuracy) ? clampAccuracy(run.accuracy) : 0,
    mistakes: nonNegNum(run.mistakes) ? run.mistakes : 0,
    seconds: nonNegNum(run.seconds) ? run.seconds : 0,
    at: num(run.at) ? run.at : Date.now(),
  };
}

/** A matching `version` validates normally; anything else resets to the default. */
function migrateBest(raw: unknown): TypeAlongBest | null {
  return isRecord(raw) && raw.version === SCHEMA_VERSION ? sanitizeBest(raw.best) : null;
}

function migrateHistory(raw: unknown): TypeAlongRun[] {
  return isRecord(raw) && raw.version === SCHEMA_VERSION ? sanitizeRuns(raw.runs) : [];
}

export function loadBest(itemId: string, variant: string | number): TypeAlongBest | null {
  return migrateBest(readStorageJson<unknown>(STORAGE_KEYS.TYPEALONG_BEST(itemId, variant), null));
}

/**
 * Merge a finished run into the stored best (max WPM / max accuracy / min time),
 * returning which dimensions set a new record so the UI can celebrate them.
 */
export function recordBest(
  itemId: string,
  variant: string | number,
  run: TypeAlongRun,
): { best: TypeAlongBest; records: { wpm: boolean; accuracy: boolean; time: boolean } } {
  const r = clampRun(run); // never enshrine an out-of-range wpm/seconds/accuracy
  const prev = loadBest(itemId, variant);
  // The first completion establishes a baseline — it isn't "beating" anything,
  // so no dimension counts as a record on a fresh problem.
  // A stored 0s best (whole-second rounding of a sub-second run) is no time at all.
  const prevSeconds = prev && prev.seconds > 0 ? prev.seconds : null;
  const records = {
    wpm: !!prev && r.wpm > prev.wpm,
    accuracy: !!prev && r.accuracy > prev.accuracy,
    time: prevSeconds !== null && r.seconds > 0 && r.seconds < prevSeconds,
  };
  const best: TypeAlongBest = {
    wpm: Math.max(r.wpm, prev?.wpm ?? 0),
    accuracy: Math.max(r.accuracy, prev?.accuracy ?? 0),
    seconds:
      prevSeconds === null
        ? r.seconds
        : r.seconds > 0
          ? Math.min(r.seconds, prevSeconds)
          : prevSeconds,
  };
  const stored: VersionedBest = { version: SCHEMA_VERSION, best };
  writeStorageJson(STORAGE_KEYS.TYPEALONG_BEST(itemId, variant), stored);
  return { best, records };
}

export function loadHistory(itemId: string, variant: string | number): TypeAlongRun[] {
  return migrateHistory(
    readStorageJson<unknown>(STORAGE_KEYS.TYPEALONG_HISTORY(itemId, variant), null),
  );
}

export function pushHistory(
  itemId: string,
  variant: string | number,
  run: TypeAlongRun,
): TypeAlongRun[] {
  const next = [...loadHistory(itemId, variant), clampRun(run)].slice(-HISTORY_LIMIT);
  const stored: VersionedHistory = { version: SCHEMA_VERSION, runs: next };
  writeStorageJson(STORAGE_KEYS.TYPEALONG_HISTORY(itemId, variant), stored);
  return next;
}

/** Wipe the stored best + run history for a problem (user-initiated). */
export function resetStats(itemId: string, variant: string | number): void {
  removeStorageValue(STORAGE_KEYS.TYPEALONG_BEST(itemId, variant));
  removeStorageValue(STORAGE_KEYS.TYPEALONG_HISTORY(itemId, variant));
}

/** Which panel the maximized second column shows. */
export type TypeAlongRailTab = 'map' | 'explain' | 'concepts';

/** Rail width is clamped to this range (px) so it can never collapse or eat the code. */
export const RAIL_WIDTH_MIN = 260;
export const RAIL_WIDTH_MAX = 620;
const RAIL_WIDTH_DEFAULT = 360;

/** Whether the learner types the whole solution or one section at a time. */
type TypeAlongFlow = 'continuous' | 'stepped';

/** Guide column width (px) is clamped to this range on the session canvas. */
const GUIDE_WIDTH_MIN = 360;
const GUIDE_WIDTH_MAX = 480;
const GUIDE_WIDTH_DEFAULT = 360;

// ── Feature preference enums (one field per togglable feature) ─────────────────
/** Focus Spotlight context radius: 0 = off, else lit lines around the caret. */
type FocusSpotlight = 0 | 1 | 2;
/** Reading-comfort surface variant. */
type ReadingMode = 'default' | 'dyslexic' | 'wideMono';
/** Pacing companion: off, chase your personal best, or chase a target WPM. */
type GhostPacer = 'off' | 'pb' | 'target';
/** Feedback channel for typing cues. */
type CueMode = 'sound' | 'visual' | 'silent' | 'announce';
/** Synthesized keypress sound pack (used when {@link CueMode} is `sound`). */
type SoundPack = 'off' | 'mech' | 'chip' | 'soft';
/** Active-character caret shape. */
type CaretStyle = 'bar' | 'block' | 'underline' | 'ring';
/** HUD pressure level. */
type CalmHud = 'off' | 'gentle' | 'calm';
/** Hesitation hint level. */
type NextKeyHint = 'off' | 'glow' | 'glow+note';

export const PACE_TARGET_MIN = 20;
export const PACE_TARGET_MAX = 200;
const PACE_TARGET_DEFAULT = 60;

export interface TypeAlongPrefs {
  zen: boolean;
  blind: boolean;
  /** Show the live line-by-line explanation panel. */
  explain: boolean;
  /**
   * Show the in-code section description (title + summary) above each block.
   * Especially useful in Zen, where the guide column is hidden.
   */
  sectionNotes: boolean;
  /** Show line numbers in the code gutter. */
  lineNumbers: boolean;
  /** Which tab the maximized rail (second column) shows. */
  railTab: TypeAlongRailTab;
  /** Learner-chosen width of the maximized rail, in px (clamped on read). */
  railWidth: number;
  /** Typing flow — sticks across problems. */
  flow: TypeAlongFlow;
  /** Session-canvas guide overlay width, in px (clamped on read). */
  guideWidth: number;
  /** Whether the pinned guide overlay is open (Type-along session canvas). */
  guideOpen: boolean;
  /** Whether the Practice Type-along HUD rail is expanded. */
  hudRailExpanded: boolean;

  // ── Focus & readability ──
  /** Dim all but the active line + N of context (0 = show everything). */
  focusSpotlight: FocusSpotlight;
  /** Reading-comfort typography variant for the code surface. */
  readingMode: ReadingMode;
  /** Remap syntax colours to a higher-contrast (AA) variant. */
  contrastBoost: boolean;
  /** Active-character caret shape. */
  caretStyle: CaretStyle;

  // ── Pacing & feedback ──
  /** A ghost caret pacing you against your best (or a target). */
  ghostPacer: GhostPacer;
  /** Target WPM the ghost paces at when `ghostPacer === 'target'`. */
  paceTargetWpm: number;
  /** Live WPM sparkline in the header HUD. */
  liveGraph: boolean;
  /** Live "on pace to beat your best" projection pill. */
  pbProjection: boolean;
  /** Keystroke-consistency dial (rhythm evenness). */
  consistency: boolean;
  /** Reframe the misses counter as a positive clean-lines streak. */
  confidenceRibbon: boolean;

  // ── Gamification ──
  /** Bloom a section's band + minimap block when it completes. */
  sectionFx: boolean;
  /** Synthesized keypress sound pack. */
  soundPack: SoundPack;
  /** Feedback channel (sound / visual / silent / spoken). */
  cueMode: CueMode;

  // ── Learning & explanation ──
  /** After a pause, gently hint the next expected key. */
  nextKeyHint: NextKeyHint;
  /** Underline your historically weakest keys in upcoming code + coach card. */
  weakKeys: boolean;
  /** After 3 misses on one char, reveal it (no penalty) so you never trap. */
  safetyNet: boolean;
  /** Schematic control-flow "shape" of the algorithm in the Concepts popover. */
  shapeMap: boolean;

  // ── Accessibility & calm ──
  /** Force all motion cues off (on top of the OS reduced-motion flag). */
  stillMode: boolean;
  /** Soften / hide competitive HUD tiles. */
  calmHud: CalmHud;
  /** Enable the ⌘/Ctrl-K command palette. */
  commandPalette: boolean;
  /** Show the section minimap gutter on the code node. */
  minimap: boolean;
}

const DEFAULT_PREFS: TypeAlongPrefs = {
  zen: false,
  blind: false,
  explain: false,
  sectionNotes: false,
  lineNumbers: false,
  railTab: 'map',
  railWidth: RAIL_WIDTH_DEFAULT,
  flow: 'continuous',
  guideWidth: GUIDE_WIDTH_DEFAULT,
  guideOpen: true,
  hudRailExpanded: false,
  focusSpotlight: 0,
  readingMode: 'default',
  contrastBoost: false,
  caretStyle: 'block',
  ghostPacer: 'off',
  paceTargetWpm: PACE_TARGET_DEFAULT,
  liveGraph: false,
  pbProjection: false,
  consistency: false,
  confidenceRibbon: false,
  sectionFx: true,
  soundPack: 'off',
  cueMode: 'sound',
  nextKeyHint: 'off',
  weakKeys: false,
  safetyNet: false,
  shapeMap: false,
  stillMode: false,
  calmHud: 'off',
  commandPalette: true,
  minimap: true,
};

/** The reset target for the Customize popover — a copy so callers can't mutate it. */
export function defaultPrefs(): TypeAlongPrefs {
  return { ...DEFAULT_PREFS };
}

function clampRailWidth(v: unknown): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return RAIL_WIDTH_DEFAULT;
  return Math.min(RAIL_WIDTH_MAX, Math.max(RAIL_WIDTH_MIN, Math.round(v)));
}

function coerceRailTab(v: unknown): TypeAlongRailTab {
  return v === 'map' || v === 'explain' || v === 'concepts' ? v : DEFAULT_PREFS.railTab;
}

function coerceFlow(v: unknown): TypeAlongFlow {
  return v === 'continuous' || v === 'stepped' ? v : DEFAULT_PREFS.flow;
}

function clampGuideWidth(v: unknown): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return GUIDE_WIDTH_DEFAULT;
  return Math.min(GUIDE_WIDTH_MAX, Math.max(GUIDE_WIDTH_MIN, Math.round(v)));
}

function clampPaceTarget(v: unknown): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return PACE_TARGET_DEFAULT;
  return Math.min(PACE_TARGET_MAX, Math.max(PACE_TARGET_MIN, Math.round(v)));
}

/** One-of coercion for a small string enum, falling back to `fallback`. */
function oneOf<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
}

function coerceSpotlight(v: unknown): FocusSpotlight {
  return v === 1 ? 1 : v === 2 ? 2 : 0;
}

/** Coerce each field to a strict type; unknown/garbage falls back to default. */
function coercePrefs(raw: Record<string, unknown>): TypeAlongPrefs {
  const bool = (key: 'zen' | 'blind' | 'explain') =>
    typeof raw[key] === 'boolean' ? (raw[key] as boolean) : DEFAULT_PREFS[key];
  const optBool = (key: keyof TypeAlongPrefs) =>
    typeof raw[key] === 'boolean' ? (raw[key] as boolean) : (DEFAULT_PREFS[key] as boolean);

  return {
    zen: bool('zen'),
    blind: bool('blind'),
    explain: bool('explain'),
    sectionNotes: optBool('sectionNotes'),
    lineNumbers: optBool('lineNumbers'),
    railTab: coerceRailTab(raw.railTab),
    railWidth: clampRailWidth(raw.railWidth),
    flow: coerceFlow(raw.flow),
    guideWidth: clampGuideWidth(raw.guideWidth),
    guideOpen: optBool('guideOpen'),
    hudRailExpanded: optBool('hudRailExpanded'),
    focusSpotlight: coerceSpotlight(raw.focusSpotlight),
    readingMode: oneOf<ReadingMode>(
      raw.readingMode,
      ['default', 'dyslexic', 'wideMono'],
      'default',
    ),
    contrastBoost: optBool('contrastBoost'),
    caretStyle: oneOf<CaretStyle>(raw.caretStyle, ['bar', 'block', 'underline', 'ring'], 'block'),
    ghostPacer: oneOf<GhostPacer>(raw.ghostPacer, ['off', 'pb', 'target'], 'off'),
    paceTargetWpm: clampPaceTarget(raw.paceTargetWpm),
    liveGraph: optBool('liveGraph'),
    pbProjection: optBool('pbProjection'),
    consistency: optBool('consistency'),
    confidenceRibbon: optBool('confidenceRibbon'),
    sectionFx: optBool('sectionFx'),
    soundPack: oneOf<SoundPack>(
      raw.soundPack,
      ['off', 'mech', 'chip', 'soft'],
      DEFAULT_PREFS.soundPack,
    ),
    cueMode: oneOf<CueMode>(raw.cueMode, ['sound', 'visual', 'silent', 'announce'], 'sound'),
    nextKeyHint: oneOf<NextKeyHint>(raw.nextKeyHint, ['off', 'glow', 'glow+note'], 'off'),
    weakKeys: optBool('weakKeys'),
    safetyNet: optBool('safetyNet'),
    shapeMap: optBool('shapeMap'),
    stillMode: optBool('stillMode'),
    calmHud: oneOf<CalmHud>(raw.calmHud, ['off', 'gentle', 'calm'], 'off'),
    commandPalette: optBool('commandPalette'),
    minimap: optBool('minimap'),
  };
}

function migratePrefs(raw: unknown): TypeAlongPrefs {
  // Any recognized version (<= current) migrates by coercion; coercePrefs
  // default-fills new fields. Newer or unversioned → reset, since this build
  // can't know that shape.
  return isRecord(raw) && num(raw.version) && raw.version <= PREFS_VERSION && isRecord(raw.prefs)
    ? coercePrefs(raw.prefs)
    : { ...DEFAULT_PREFS };
}

export function loadPrefs(): TypeAlongPrefs {
  return hydrateTypeAlongPrefs(readStorageJson<unknown>(STORAGE_KEYS.TYPEALONG_PREFS, null));
}

export function hydrateTypeAlongPrefs(value: unknown): TypeAlongPrefs {
  return migratePrefs(value);
}

export function serializeTypeAlongPrefs(prefs: TypeAlongPrefs): VersionedPrefs {
  return { version: PREFS_VERSION, prefs };
}

export function savePrefs(prefs: TypeAlongPrefs): void {
  writeStorageJson(STORAGE_KEYS.TYPEALONG_PREFS, serializeTypeAlongPrefs(prefs));
}

// ── Weak-key tally — a global per-character miss count powering the coach ──────
const WEAK_KEYS_LIMIT = 64;

/** Load the persisted global miss-per-character tally (garbage-tolerant). */
export function loadCharMissTotals(): Record<string, number> {
  const raw = readStorageJson<unknown>(STORAGE_KEYS.TYPEALONG_WEAKKEYS, null);
  if (!isRecord(raw)) return {};
  const out: Record<string, number> = {};
  for (const [ch, count] of Object.entries(raw)) {
    if (ch.length === 1 && nonNegNum(count)) out[ch] = count;
  }
  return out;
}

/** Fold one run's per-char misses into the global tally and persist (capped). */
export function mergeCharMissTotals(delta: Record<string, number>): Record<string, number> {
  const totals = loadCharMissTotals();
  for (const [ch, count] of Object.entries(delta)) {
    if (ch.length === 1 && nonNegNum(count) && count > 0) {
      totals[ch] = (totals[ch] ?? 0) + count;
    }
  }
  // Keep only the worst keys so the record can't grow unbounded.
  const trimmed = Object.entries(totals)
    .sort((a, b) => b[1] - a[1])
    .slice(0, WEAK_KEYS_LIMIT);
  const next = Object.fromEntries(trimmed);
  writeStorageJson(STORAGE_KEYS.TYPEALONG_WEAKKEYS, next);
  return next;
}

/** The learner's worst `n` keys by total misses, most-missed first. */
export function worstKeys(totals: Record<string, number>, n: number): string[] {
  return Object.entries(totals)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([ch]) => ch);
}

/**
 * Drop every personal type-along record on this device.
 *
 * These records are device-local (nothing syncs them to an account), so without
 * this the next person to sign in on a shared browser inherits the previous
 * learner's personal bests and weak keys. Preferences are deliberately kept:
 * sound, contrast and reading mode belong to the device, not the account.
 */
export function clearTypeAlongRecords(): void {
  removeStorageValue(STORAGE_KEYS.TYPEALONG_WEAKKEYS);
  const storage = safeLocalStorage();
  if (!storage) return; // quota / privacy mode — nothing readable to clear
  eachStorageKey(STORAGE_TYPEALONG_RECORD_PREFIXES, removeStorageValue, storage);
  // Synced completion evidence — clear so the next account on this browser cannot
  // inherit prior type-along progress toward course certificates.
  import('@/store/persistence/typeAlongProgress')
    .then((m) => m.clearTypeAlongProgress())
    .catch((error: unknown) => {
      // Account cleanup that silently did not run is a cross-account leak.
      reportCrash(error, { where: 'typealong-clear-progress' });
    });
}
