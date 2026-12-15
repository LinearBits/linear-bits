import { pagePath } from '@/lib/navigation/appRoute';

/**
 * The résumé parser (Linear Jobs, `/jobs/resume-parser`) hands a parsed
 * résumé to ERP Recruitment, which files it as an applicant. The two apps
 * share no code, so the hand-off is this small record in the tab's
 * sessionStorage plus a full-page link: the parser writes it, Recruitment's
 * intake screen reads it and then clears it.
 */
export interface ApplicantHandoff {
  readonly candidateName: string;
  readonly candidateEmail: string;
  /** A recruiter's digest of the résumé, for the application's notes. */
  readonly notes: string;
  /** The résumé's own http(s) links, offered as the résumé link. */
  readonly resumeLinks: readonly string[];
  /** What the parser called the résumé ("maya-chen.pdf", "Pasted résumé"). */
  readonly source: string;
}

const STORAGE_KEY = 'linearbits.applicant-handoff.v1';
/** A hand-off older than this is stale: the visitor left and came back. */
const MAX_AGE_MS = 30 * 60 * 1000;

/** Recruitment's intake screen, which opens the create-applicant form. */
export function applicantIntakeHref(): string {
  return `${pagePath('erp')}/recruitment/intake`;
}

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

/** Keeps the résumé for Recruitment; false when this tab cannot store it. */
export function stashApplicantHandoff(handoff: ApplicantHandoff, now = Date.now()): boolean {
  const store = storage();
  if (!store) return false;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify({ at: now, handoff }));
    return true;
  } catch {
    return false;
  }
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/**
 * The stashed résumé, or null when none is waiting (or it is stale). Leaves it
 * in place, so a screen can read it during render and clear it once mounted.
 */
export function readApplicantHandoff(now = Date.now()): ApplicantHandoff | null {
  const raw = storage()?.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const { at, handoff } = parsed as { at?: unknown; handoff?: unknown };
    if (typeof at !== 'number' || now - at > MAX_AGE_MS || now < at) return null;
    if (!handoff || typeof handoff !== 'object') return null;
    const value = handoff as Record<string, unknown>;
    const links = Array.isArray(value['resumeLinks']) ? value['resumeLinks'] : [];
    return {
      candidateName: text(value['candidateName']),
      candidateEmail: text(value['candidateEmail']),
      notes: text(value['notes']),
      resumeLinks: links.filter((link): link is string => typeof link === 'string'),
      source: text(value['source']),
    };
  } catch {
    return null;
  }
}

/** Forgets the stashed résumé (once Recruitment has it on screen). */
export function clearApplicantHandoff(): void {
  try {
    storage()?.removeItem(STORAGE_KEY);
  } catch {
    // Storage that refuses a removal holds nothing worth clearing.
  }
}

/** Reads the stashed résumé and forgets it. */
export function takeApplicantHandoff(now = Date.now()): ApplicantHandoff | null {
  const handoff = readApplicantHandoff(now);
  clearApplicantHandoff();
  return handoff;
}
