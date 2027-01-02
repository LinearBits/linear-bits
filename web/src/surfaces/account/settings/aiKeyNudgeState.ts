import { safeLocal } from '@/lib/persistence/safeStorage';
import { jobsPublicSubpath } from '@/lib/navigation/appRoute';

const STORAGE_PREFIX = 'linearbits:ai-key-nudge:v1:';
export const AI_KEY_NUDGE_SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

type AiKeyNudgeSurfaceId = 'resumes' | 'apply' | 'jobs' | 'interview' | 'learn';

export interface AiKeyNudgeSurface {
  id: AiKeyNudgeSurfaceId;
  title: string;
  /** One line: what the key adds here. */
  description: string;
}

const SURFACES: Record<AiKeyNudgeSurfaceId, AiKeyNudgeSurface> = {
  resumes: {
    id: 'resumes',
    title: 'Add an AI key to unlock Résumé Intelligence',
    description: 'Parse uploads once and fill your profile, answers and preferences from them.',
  },
  apply: {
    id: 'apply',
    title: 'Add an AI key for answers, letters and AI Apply',
    description:
      'Draft grounded cover letters and screening answers. You pay your provider directly.',
  },
  jobs: {
    id: 'jobs',
    title: 'Add an AI key to unlock Jobs AI',
    description: 'Fit notes, gap analysis, inbox sorting and mock interviews across Jobs.',
  },
  interview: {
    id: 'interview',
    title: 'Add an AI key for tailored interview prep',
    description: 'Questions grounded in your résumé, with STAR feedback on your answers.',
  },
  learn: {
    id: 'learn',
    title: 'Add an AI key to unlock AI Coach',
    description: 'Hints and explanations grounded in the problem you are working on.',
  },
};

const AI_FREE_JOBS_PATHS =
  /^\/jobs(?:\/(?:search|companies|market|settings|get-started|overview)(?:\/.*)?)?\/?$/;

/**
 * Maps the current pathname (and query) to an AI-enrichable surface, or null on
 * non-eligible routes. The résumé editor and AI Apply are skipped: both offer
 * their own AI setup, and the card would sit over their side panels. So are the
 * Jobs pages a key changes nothing on, and those anyone may open, such as a
 * résumé someone shared.
 */
export function resolveAiKeyNudgeSurface(pathname: string, _search = ''): AiKeyNudgeSurface | null {
  const path = pathname.toLowerCase();
  if (path.startsWith('/jobs/resumes')) return null;
  if (path.startsWith('/jobs/apply/ai')) return null;
  if (path.startsWith('/jobs/apply/profile')) return null;
  if (path.startsWith('/jobs/pipeline/inbox')) return null;
  if (/^\/jobs\/pipeline\/?$/.test(path)) return null;
  if (path.startsWith('/learn/animation-hub')) return null;
  if (path.startsWith('/learn/studio')) return null;
  if (path.startsWith('/learn/map')) return null;
  if (path.startsWith('/learn/articles')) return null;
  if (path.startsWith('/learn/analytics')) return null;
  if (path.startsWith('/learn/dojo')) return null;
  if (path.startsWith('/learn/mobile')) return null;
  if (path.startsWith('/learn/plans')) return null;
  if (path.startsWith('/learn/certifications')) return null;
  if (path.startsWith('/learn/scratch')) return null;
  if (/^\/learn\/?$/.test(path)) return null;
  if (/^\/interview\/?$/.test(path)) return null;
  if (AI_FREE_JOBS_PATHS.test(path) || jobsPublicSubpath(path) !== null) return null;
  if (
    path === '/' ||
    path.startsWith('/admin') ||
    path.startsWith('/auth') ||
    path.startsWith('/legal') ||
    path.startsWith('/pricing') ||
    path.startsWith('/settings') ||
    path.startsWith('/profile')
  ) {
    return null;
  }
  if (path.startsWith('/jobs/resumes')) return SURFACES.resumes;
  if (path.startsWith('/jobs/apply')) return SURFACES.apply;
  if (path.startsWith('/jobs')) return SURFACES.jobs;
  if (path.startsWith('/interview')) return SURFACES.interview;
  if (
    path.startsWith('/learn') ||
    path.startsWith('/workspace') ||
    path.startsWith('/problems') ||
    path.startsWith('/plans')
  ) {
    return SURFACES.learn;
  }
  return null;
}

interface StoredNudgePref {
  status: 'dismissed' | 'snoozed';
  until?: number;
}

export function isAiKeyNudgeSuppressed(userId: string, now = Date.now()): boolean {
  if (!userId) return false;
  const raw = safeLocal.getItem(STORAGE_PREFIX + userId);
  if (!raw) return false;
  try {
    const parsed = JSON.parse(raw) as StoredNudgePref;
    if (parsed.status === 'dismissed') return true;
    if (parsed.status === 'snoozed' && typeof parsed.until === 'number') {
      return parsed.until > now;
    }
    return false;
  } catch {
    return false;
  }
}

export function snoozeAiKeyNudge(userId: string, now = Date.now()): void {
  if (!userId || typeof window === 'undefined') return;
  const payload: StoredNudgePref = {
    status: 'snoozed',
    until: now + AI_KEY_NUDGE_SNOOZE_MS,
  };
  safeLocal.setItem(STORAGE_PREFIX + userId, JSON.stringify(payload));
}

export function dismissAiKeyNudge(userId: string): void {
  if (!userId || typeof window === 'undefined') return;
  const payload: StoredNudgePref = { status: 'dismissed' };
  safeLocal.setItem(STORAGE_PREFIX + userId, JSON.stringify(payload));
}
