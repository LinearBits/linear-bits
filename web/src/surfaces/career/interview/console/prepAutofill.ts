/**
 * JD drop-to-autofill — deterministic extraction of role / company / focus
 * from a pasted or dropped job description, plus suggested probing questions
 * via the analysis-provider seam. Extraction is best-effort by design: every
 * applied field is marked "unconfirmed" so the Brief card asks for review.
 */
import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  defaultInterviewPrepDraft,
  type InterviewFocus,
  type InterviewPrepDraft,
} from '@/lib/interview/interviewLaunch';
import type { ResumeMapping } from './analysis/types';
import { getConfiguredAnalysisProvider } from './analysis/analysisProvider';
import { getConsoleConfig } from './consoleConfig';
import {
  getPrepDraft,
  markPrepUnconfirmed,
  setPrepDraft,
  type UnconfirmedField,
} from '@/store/interview/prepDraftStore';

export interface SuggestedQuestion {
  id: string;
  text: string;
  category: string;
  rationale: string;
}

export interface JobTextApplication {
  applied: UnconfirmedField[];
  role: string | null;
  company: string | null;
  focus: InterviewFocus[];
  suggested: SuggestedQuestion[];
  /** False when the JD looked valid but title/company could not be extracted. */
  ok: boolean;
  reason?: string;
}

const TITLE_WORDS =
  /\b(engineer|developer|designer|manager|scientist|analyst|architect|lead|director|consultant|specialist|administrator|devops|sre|product manager|researcher)\b/i;

export function extractRoleFromJobText(text: string): string | null {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  for (const line of lines.slice(0, 20)) {
    const labeled = line.match(/^(?:job title|title|role|position)\s*[:\-–]\s*(.{3,80})$/i);
    if (labeled?.[1]) return labeled[1].trim();
  }
  for (const line of lines.slice(0, 8)) {
    if (line.length <= 80 && TITLE_WORDS.test(line) && !/[.!?]$/.test(line)) {
      return line
        .replace(/\s*[(\-–|]\s*(?:remote|hybrid|on-?site|full[- ]?time)[^)]*\)?\s*$/i, '')
        .trim();
    }
  }
  return null;
}

export function extractCompanyFromJobText(text: string): string | null {
  const labeled = text.match(/^(?:company|employer)\s*[:\-–]\s*(.{2,60})$/im);
  if (labeled?.[1]) return labeled[1].trim();
  const about = text.match(/\babout\s+([A-Z][\w&.'-]*(?:\s+[A-Z][\w&.'-]*){0,3})\s*[:\n]/);
  if (about?.[1]) return about[1].trim();
  const at = text.match(/\bat\s+([A-Z][\w&.'-]*(?:\s+[A-Z][\w&.'-]*){0,2})(?=[\s,.)]|$)/);
  if (at?.[1]) return at[1].trim();
  return null;
}

export function inferFocusFromJobText(text: string): InterviewFocus[] {
  const low = text.toLowerCase();
  const focus: InterviewFocus[] = [];
  if (
    /(algorithm|coding|code review|programming|software develop|typescript|javascript|python|golang|\bjava\b|c\+\+|\brust\b|implementation)/.test(
      low,
    )
  ) {
    focus.push('coding');
  }
  if (
    /(system design|architecture|architect|distributed|scalab|infrastructure|microservice|platform|reliability|high availability)/.test(
      low,
    )
  ) {
    focus.push('system-design');
  }
  if (
    /(leadership|stakeholder|collaborat|communicat|mentor|cross-functional|ownership|culture|influence)/.test(
      low,
    )
  ) {
    focus.push('behavioral');
  }
  return focus;
}

const EMPTY_MAPPING: ResumeMapping = {
  contact: { name: '', email: '', phone: '', location: '', links: [] },
  summary: '',
  skills: [],
  experience: [],
  projects: [],
  education: [],
  certifications: [],
};

/** Suggested probing questions from JD text alone (no résumé needed). */
function suggestQuestionsFromJobText(
  text: string,
  role?: string,
  runtime: AppRuntime = currentAppRuntime(),
): SuggestedQuestion[] {
  return getConfiguredAnalysisProvider(getConsoleConfig(runtime))
    .extractQuestions({
      mapping: EMPTY_MAPPING,
      jobDescription: text,
      ...(role ? { jobTitle: role } : {}),
    })
    .filter((question) => question.source === 'jd')
    .slice(0, 6)
    .map((question) => ({
      id: question.id,
      text: question.text,
      category: question.category,
      rationale: question.rationale,
    }));
}

/** Does this look like a job description rather than a stray paste? */
export function looksLikeJobText(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < 60) return false;
  return (
    TITLE_WORDS.test(trimmed) ||
    /\b(responsibilities|requirements|qualifications|what you.ll do|we are looking)\b/i.test(
      trimmed,
    )
  );
}

/**
 * Merge everything extractable from JD text into the prep draft. Only fills
 * fields that are still at their defaults (never clobbers host edits) and
 * marks each applied field unconfirmed for the Review badge.
 */
export function applyJobTextToDraft(
  text: string,
  runtime: AppRuntime = currentAppRuntime(),
): JobTextApplication {
  const none: JobTextApplication = {
    applied: [],
    role: null,
    company: null,
    focus: [],
    suggested: [],
    ok: true,
  };
  if (!looksLikeJobText(text)) {
    return { ...none, ok: false, reason: 'Paste does not look like a job description.' };
  }

  const current = getPrepDraft(runtime);
  const defaults = defaultInterviewPrepDraft();
  const role = extractRoleFromJobText(text);
  const company = extractCompanyFromJobText(text);
  const focus = inferFocusFromJobText(text);

  const applied: UnconfirmedField[] = [];
  const next: InterviewPrepDraft = { ...current };

  if (role && (current.role.trim() === '' || current.role === defaults.role)) {
    next.role = role;
    applied.push('role');
  }
  if (company && current.company.trim() === '') {
    next.company = company;
    applied.push('company');
  }
  // Focus, like the other fields, is only inferred over the defaults: a host
  // who already narrowed the lanes keeps their choice on a second paste.
  if (
    focus.length > 0 &&
    sameFocus(current.focus, defaults.focus) &&
    !sameFocus(current.focus, focus)
  ) {
    next.focus = focus;
    applied.push('focus');
  }
  if (current.objective === defaults.objective) {
    const effectiveRole = next.role.trim() || 'the role';
    next.objective = `Assess fit for ${effectiveRole}${next.company ? ` at ${next.company}` : ''} against the posted requirements.`;
    applied.push('objective');
  }

  if (applied.length > 0) {
    setPrepDraft(next);
    markPrepUnconfirmed(applied);
  }

  const suggested = suggestQuestionsFromJobText(text, role ?? next.role, runtime);
  if (suggested.length > 0) setSuggestedQuestions(suggested, runtime);

  const effectiveRole = next.role.trim() || role;
  const effectiveCompany = next.company.trim() || company;
  const roleEmpty = !effectiveRole || effectiveRole === defaults.role;
  const companyEmpty = !effectiveCompany;
  if (roleEmpty && companyEmpty) {
    return {
      applied,
      role,
      company,
      focus,
      suggested,
      ok: false,
      reason: 'Could not extract title or company — fill them in the Brief card.',
    };
  }
  if (roleEmpty) {
    return {
      applied,
      role,
      company,
      focus,
      suggested,
      ok: false,
      reason: 'Could not extract a job title — add the role in Brief.',
    };
  }
  if (companyEmpty) {
    return {
      applied,
      role,
      company,
      focus,
      suggested,
      ok: false,
      reason: 'Could not extract a company — add it in Brief.',
    };
  }

  return { applied, role, company, focus, suggested, ok: true };
}

function sameFocus(a: InterviewFocus[], b: InterviewFocus[]): boolean {
  return a.length === b.length && b.every((item) => a.includes(item));
}

/* ── Suggested-question tray (shared between the drop site and the panel) ── */

interface SuggestedTrayStore {
  items: SuggestedQuestion[];
  listeners: Set<() => void>;
}

const SUGGESTED_TRAY_TOKEN = createRuntimeToken<SuggestedTrayStore>(
  'career/prep-autofill-suggested-tray',
);

function trayStoreOf(runtime: AppRuntime): SuggestedTrayStore {
  return runtime.get(SUGGESTED_TRAY_TOKEN, (rt) => {
    const store: SuggestedTrayStore = { items: [], listeners: new Set() };
    rt.onAccountReset(() => {
      store.items = [];
      store.listeners.forEach((listener) => listener());
    });
    return store;
  });
}

export function getSuggestedQuestions(
  runtime: AppRuntime = currentAppRuntime(),
): SuggestedQuestion[] {
  return trayStoreOf(runtime).items;
}

export function setSuggestedQuestions(
  items: SuggestedQuestion[],
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const store = trayStoreOf(runtime);
  store.items = items;
  store.listeners.forEach((listener) => listener());
}

export function dismissSuggestedQuestion(
  id: string,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const store = trayStoreOf(runtime);
  store.items = store.items.filter((item) => item.id !== id);
  store.listeners.forEach((listener) => listener());
}

const NO_SUGGESTED: SuggestedQuestion[] = [];

export function useSuggestedQuestions(): SuggestedQuestion[] {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => {
      const { listeners } = trayStoreOf(runtime);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    [runtime],
  );
  const read = useCallback(() => trayStoreOf(runtime).items, [runtime]);
  return useSyncExternalStore(subscribe, read, () => NO_SUGGESTED);
}
