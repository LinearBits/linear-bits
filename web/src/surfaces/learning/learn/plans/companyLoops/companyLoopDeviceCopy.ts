import { safeLocalStorage } from '@/lib/persistence/safeStorage';
import type {
  CompanyInterviewPlaybook,
  CompanyLoopLevel,
  CompanyLoopProgress,
} from '@/platform/api/companyLoopsApi';
import { isNewer, mergeNotes } from '../../tech/accountSaveMode';

/** One viewer's company loop work kept in this browser, by company. */
export type CompanyLoopDeviceCopy = Record<string, CompanyLoopProgress>;

/** The save route refuses longer notes. */
export const MAX_LOOP_NOTE_CHARS = 4000;

export function companyLoopCopyKey(viewerKey: string): string {
  return `linear-pad:company-loops:v1:${viewerKey}`;
}

function parseLevel(value: unknown): CompanyLoopLevel {
  return value === 'mid' || value === 'senior' ? value : 'junior';
}

export function readCompanyLoopCopy(viewerKey: string): CompanyLoopDeviceCopy {
  try {
    const raw = safeLocalStorage()?.getItem(companyLoopCopyKey(viewerKey));
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const copy: CompanyLoopDeviceCopy = {};
    for (const [companyId, value] of Object.entries(parsed)) {
      if (!value || typeof value !== 'object') continue;
      const row = value as Partial<CompanyLoopProgress>;
      copy[companyId] = {
        companyId,
        targetLevel: parseLevel(row.targetLevel),
        completedRoundIds: Array.isArray(row.completedRoundIds)
          ? row.completedRoundIds.filter((id): id is string => typeof id === 'string')
          : [],
        notes: typeof row.notes === 'string' ? row.notes : '',
        updatedAt: typeof row.updatedAt === 'string' ? row.updatedAt : '',
      };
    }
    return copy;
  } catch {
    return {};
  }
}

/** Writes the copy, or removes its key once nothing is left. False when storage refused. */
export function writeCompanyLoopCopy(viewerKey: string, copy: CompanyLoopDeviceCopy): boolean {
  try {
    const storage = safeLocalStorage();
    if (!storage) return false;
    if (Object.keys(copy).length === 0) storage.removeItem(companyLoopCopyKey(viewerKey));
    else storage.setItem(companyLoopCopyKey(viewerKey), JSON.stringify(copy));
    return true;
  } catch {
    return false;
  }
}

/**
 * Adds device work to saved progress without blanking anything already saved.
 * `leftover` is what could not be added and must stay put.
 */
export function mergeCompanyLoopProgress(
  saved: CompanyLoopProgress | undefined,
  device: CompanyLoopProgress,
  maxNoteChars = MAX_LOOP_NOTE_CHARS,
): { progress: CompanyLoopProgress; leftover: CompanyLoopProgress | null } {
  if (!saved) return { progress: device, leftover: null };
  const deviceNewer = isNewer(device.updatedAt, saved.updatedAt);
  const notes = mergeNotes(saved.notes, device.notes, maxNoteChars);
  return {
    progress: {
      companyId: saved.companyId,
      targetLevel:
        device.targetLevel !== 'junior' && deviceNewer ? device.targetLevel : saved.targetLevel,
      completedRoundIds: [...new Set([...saved.completedRoundIds, ...device.completedRoundIds])],
      notes: notes ?? saved.notes,
      updatedAt: deviceNewer ? device.updatedAt : saved.updatedAt,
    },
    leftover: notes === null ? { ...device, targetLevel: 'junior', completedRoundIds: [] } : null,
  };
}

/**
 * The part of a row the save route accepts: rounds this viewer can open in the
 * live playbook. Rounds behind Pro are reported apart so they can stay on the
 * device; ids the playbook no longer has are dropped.
 */
export function sendableProgress(
  row: CompanyLoopProgress,
  playbook: CompanyInterviewPlaybook,
  hasProLoops: boolean,
): { progress: CompanyLoopProgress; lockedRoundIds: string[] } {
  const locked = new Map(playbook.rounds.map((round) => [round.id, round.locked === true]));
  return {
    progress: {
      ...row,
      targetLevel: hasProLoops ? row.targetLevel : 'junior',
      completedRoundIds: row.completedRoundIds.filter((id) => locked.get(id) === false),
    },
    lockedRoundIds: row.completedRoundIds.filter((id) => locked.get(id) === true),
  };
}

export function sameCompanyLoopProgress(
  left: CompanyLoopProgress | undefined,
  right: CompanyLoopProgress,
): boolean {
  return (
    left !== undefined &&
    left.targetLevel === right.targetLevel &&
    left.notes === right.notes &&
    left.completedRoundIds.length === right.completedRoundIds.length &&
    left.completedRoundIds.every((id) => right.completedRoundIds.includes(id))
  );
}

/**
 * Hands a guest's work to the account that signed in over it. The guest copy
 * goes only once the account's copy is written. True when anything moved.
 */
export function claimGuestCompanyLoopCopy(viewerKey: string): boolean {
  if (viewerKey === 'guest') return false;
  const guest = readCompanyLoopCopy('guest');
  if (Object.keys(guest).length === 0) return false;
  const copy = { ...readCompanyLoopCopy(viewerKey) };
  const leftovers: CompanyLoopDeviceCopy = {};
  for (const [companyId, row] of Object.entries(guest)) {
    const merged = mergeCompanyLoopProgress(copy[companyId], row);
    copy[companyId] = merged.progress;
    if (merged.leftover) leftovers[companyId] = merged.leftover;
  }
  if (!writeCompanyLoopCopy(viewerKey, copy)) return false;
  writeCompanyLoopCopy('guest', leftovers);
  return true;
}
