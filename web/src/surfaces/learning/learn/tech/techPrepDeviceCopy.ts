import { safeLocalStorage } from '@/lib/persistence/safeStorage';
import type {
  TechPrepMastery,
  TechPrepProfile,
  TechPrepSkillState,
  TechPrepSkillStats,
  TechPrepStatePayload,
  TechStudyPackItem,
} from '@/platform/api/techPrepApi';
import { isNewer, mergeNotes } from './accountSaveMode';

/** One viewer's Tech Hub work kept in this browser. */
export interface TechPrepDeviceCopy {
  profile: TechPrepProfile;
  skills: Record<string, TechPrepSkillState>;
  statsBySkill: Record<string, TechPrepSkillStats>;
}

const EMPTY_TECH_PREP_COPY: TechPrepDeviceCopy = {
  profile: { categoryOrder: [], studyPackItems: [] },
  skills: {},
  statsBySkill: {},
};

/** The save routes refuse more than these. */
const MAX_NOTE_CHARS = 4000;
const MAX_PACK_ITEMS = 120;
const MAX_PRACTICED_IDS = 200;

const MASTERY_RANK: Record<TechPrepMastery, number> = { not_started: 0, studying: 1, mastered: 2 };

export function techPrepCopyKey(viewerKey: string): string {
  return `linear-pad:tech-prep:v1:${viewerKey}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string' && entry.trim() !== '')
    : [];
}

function count(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

function isPackItem(value: unknown): value is TechStudyPackItem {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.skillId === 'string' &&
    typeof value.label === 'string' &&
    (value.kind === 'skill' || value.kind === 'interview' || value.kind === 'incident')
  );
}

function parseSkill(skillId: string, value: unknown): TechPrepSkillState | null {
  if (!isRecord(value)) return null;
  const mastery = value.mastery;
  return {
    skillId,
    mastery: mastery === 'studying' || mastery === 'mastered' ? mastery : 'not_started',
    starred: value.starred === true,
    flashcardsReviewed: count(value.flashcardsReviewed),
    incidentsSolved: count(value.incidentsSolved),
    practicedQuestionIds: strings(value.practicedQuestionIds),
    notes: typeof value.notes === 'string' ? value.notes : '',
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : '',
  };
}

export function readTechPrepCopy(viewerKey: string): TechPrepDeviceCopy {
  try {
    const raw = safeLocalStorage()?.getItem(techPrepCopyKey(viewerKey));
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (!isRecord(parsed)) return EMPTY_TECH_PREP_COPY;
    const profile = isRecord(parsed.profile) ? parsed.profile : {};
    const skills: Record<string, TechPrepSkillState> = {};
    for (const [skillId, value] of Object.entries(isRecord(parsed.skills) ? parsed.skills : {})) {
      const row = parseSkill(skillId, value);
      if (row) skills[skillId] = row;
    }
    return {
      profile: {
        categoryOrder: strings(profile.categoryOrder),
        studyPackItems: Array.isArray(profile.studyPackItems)
          ? profile.studyPackItems.filter(isPackItem)
          : [],
        ...(typeof profile.updatedAt === 'string' ? { updatedAt: profile.updatedAt } : {}),
      },
      skills,
      statsBySkill: isRecord(parsed.statsBySkill)
        ? (parsed.statsBySkill as Record<string, TechPrepSkillStats>)
        : {},
    };
  } catch {
    return EMPTY_TECH_PREP_COPY;
  }
}

export function hasProfileWork(profile: TechPrepProfile): boolean {
  return profile.categoryOrder.length > 0 || profile.studyPackItems.length > 0;
}

/** Writes the copy, or removes its key once nothing is left. False when storage refused. */
export function writeTechPrepCopy(viewerKey: string, copy: TechPrepDeviceCopy): boolean {
  try {
    const storage = safeLocalStorage();
    if (!storage) return false;
    const empty =
      !hasProfileWork(copy.profile) &&
      Object.keys(copy.skills).length === 0 &&
      Object.keys(copy.statsBySkill).length === 0;
    if (empty) storage.removeItem(techPrepCopyKey(viewerKey));
    else storage.setItem(techPrepCopyKey(viewerKey), JSON.stringify(copy));
    return true;
  } catch {
    return false;
  }
}

/**
 * Adds device work to a saved skill without lowering or blanking anything
 * already saved. `leftover` is what could not be added and must stay put.
 */
export function mergeTechPrepSkill(
  saved: TechPrepSkillState | undefined,
  device: TechPrepSkillState,
  maxNoteChars = MAX_NOTE_CHARS,
): { skill: TechPrepSkillState; leftover: TechPrepSkillState | null } {
  if (!saved) return { skill: device, leftover: null };
  const raisesMastery =
    MASTERY_RANK[device.mastery] > MASTERY_RANK[saved.mastery] &&
    (saved.mastery === 'not_started' || isNewer(device.updatedAt, saved.updatedAt));
  const notes = mergeNotes(saved.notes, device.notes, maxNoteChars);
  return {
    skill: {
      skillId: saved.skillId,
      mastery: raisesMastery ? device.mastery : saved.mastery,
      starred: saved.starred || device.starred,
      flashcardsReviewed: Math.max(saved.flashcardsReviewed, device.flashcardsReviewed),
      incidentsSolved: Math.max(saved.incidentsSolved, device.incidentsSolved),
      practicedQuestionIds: [
        ...new Set([...(saved.practicedQuestionIds ?? []), ...(device.practicedQuestionIds ?? [])]),
      ].slice(0, MAX_PRACTICED_IDS),
      notes: notes ?? saved.notes,
      updatedAt: isNewer(device.updatedAt, saved.updatedAt) ? device.updatedAt : saved.updatedAt,
    },
    leftover:
      notes === null
        ? {
            ...device,
            mastery: 'not_started',
            starred: false,
            flashcardsReviewed: 0,
            incidentsSolved: 0,
            practicedQuestionIds: [],
          }
        : null,
  };
}

export function sameTechPrepSkill(
  left: TechPrepSkillState | undefined,
  right: TechPrepSkillState,
): boolean {
  return (
    left !== undefined &&
    left.mastery === right.mastery &&
    left.starred === right.starred &&
    left.flashcardsReviewed === right.flashcardsReviewed &&
    left.incidentsSolved === right.incidentsSolved &&
    left.notes === right.notes &&
    (left.practicedQuestionIds ?? []).length === (right.practicedQuestionIds ?? []).length
  );
}

export function mergeTechPrepProfile(
  saved: TechPrepProfile,
  device: TechPrepProfile,
): { profile: TechPrepProfile; leftover: TechPrepProfile } {
  const useDeviceOrder =
    device.categoryOrder.length > 0 &&
    (saved.categoryOrder.length === 0 || isNewer(device.updatedAt, saved.updatedAt));
  const savedIds = new Set(saved.studyPackItems.map((item) => item.id));
  const added = device.studyPackItems.filter((item) => !savedIds.has(item.id));
  const room = Math.max(0, MAX_PACK_ITEMS - saved.studyPackItems.length);
  return {
    profile: {
      ...saved,
      categoryOrder: useDeviceOrder ? device.categoryOrder : saved.categoryOrder,
      studyPackItems: added.length
        ? [...saved.studyPackItems, ...added.slice(0, room)]
        : saved.studyPackItems,
    },
    leftover: { categoryOrder: [], studyPackItems: added.slice(room) },
  };
}

export function sameTechPrepProfile(left: TechPrepProfile, right: TechPrepProfile): boolean {
  return (
    left.studyPackItems.length === right.studyPackItems.length &&
    left.categoryOrder.length === right.categoryOrder.length &&
    left.categoryOrder.every((id, index) => id === right.categoryOrder[index])
  );
}

function mergeStats(
  left: TechPrepSkillStats | undefined,
  right: TechPrepSkillStats,
): TechPrepSkillStats {
  if (!left) return right;
  const latest = isNewer(right.lastAttemptAt, left.lastAttemptAt) ? right : left;
  return {
    ...latest,
    attemptCount: left.attemptCount + right.attemptCount,
    bestScorePct: Math.max(left.bestScorePct, right.bestScorePct),
  };
}

function mergeCopies(
  base: TechPrepDeviceCopy,
  added: TechPrepDeviceCopy,
  combineStats: typeof mergeStats,
  maxNoteChars = MAX_NOTE_CHARS,
): { copy: TechPrepDeviceCopy; leftover: TechPrepDeviceCopy } {
  const profile = mergeTechPrepProfile(base.profile, added.profile);
  const skills = { ...base.skills };
  const leftoverSkills: Record<string, TechPrepSkillState> = {};
  for (const [skillId, row] of Object.entries(added.skills)) {
    const merged = mergeTechPrepSkill(base.skills[skillId], row, maxNoteChars);
    skills[skillId] = merged.skill;
    if (merged.leftover) leftoverSkills[skillId] = merged.leftover;
  }
  const statsBySkill = { ...base.statsBySkill };
  for (const [skillId, stats] of Object.entries(added.statsBySkill)) {
    statsBySkill[skillId] = combineStats(base.statsBySkill[skillId], stats);
  }
  return {
    copy: { profile: profile.profile, skills, statsBySkill },
    leftover: { profile: profile.leftover, skills: leftoverSkills, statsBySkill: {} },
  };
}

/**
 * Hands a guest's work to the account that signed in over it. The guest copy
 * goes only once the account's copy is written. True when anything moved.
 */
export function claimGuestTechPrepCopy(viewerKey: string): boolean {
  if (viewerKey === 'guest') return false;
  const guest = readTechPrepCopy('guest');
  if (
    !hasProfileWork(guest.profile) &&
    Object.keys(guest.skills).length === 0 &&
    Object.keys(guest.statsBySkill).length === 0
  ) {
    return false;
  }
  const merged = mergeCopies(readTechPrepCopy(viewerKey), guest, mergeStats);
  if (!writeTechPrepCopy(viewerKey, merged.copy)) return false;
  writeTechPrepCopy('guest', merged.leftover);
  return true;
}

/** The account state last seen, with this device's own work on top. */
export function copyFromServer(
  server: TechPrepStatePayload,
  device: TechPrepDeviceCopy,
): TechPrepDeviceCopy {
  const { copy, leftover } = mergeCopies(
    {
      profile: server.profile,
      skills: Object.fromEntries(server.skills.map((row) => [row.skillId, row])),
      statsBySkill: server.statsBySkill,
    },
    device,
    (saved, own) => saved ?? own,
    Infinity,
  );
  return {
    ...copy,
    profile: {
      ...copy.profile,
      studyPackItems: [...copy.profile.studyPackItems, ...leftover.profile.studyPackItems],
    },
  };
}
