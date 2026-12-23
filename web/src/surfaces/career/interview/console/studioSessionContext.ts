import { createContext, useContext } from 'react';
import type {
  InterviewQuestion,
  Recommendation,
  RubricCriterion,
  UpdateInterviewPatch,
} from '@/platform/api/interviewApi';
import type { InterviewBrief } from '@/lib/interview/interviewLaunch';
import type { InterviewSettings } from '@/lib/session';

export type StudioSaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export interface StudioSessionHydrate {
  sessionId: string | null;
  loading: boolean;
  /** True once this exact session has been read back from the server (or when
   *  there is no session to read). Panels must not treat empty state as real
   *  content, and nothing may be persisted, until this flips. */
  hydrated: boolean;
  /** The read failed — the panels are showing emptiness, not an empty session. */
  loadError: boolean;
  saveStatus: StudioSaveStatus;
  brief: Partial<InterviewBrief> | null;
  questions: InterviewQuestion[];
  notes: string;
  rubric: RubricCriterion[];
  recommendation: Recommendation;
  canvas: unknown;
  guestLinkEnabled: boolean;
  status: 'active' | 'ended';
  /** Candidate-permission settings as last read back; null until hydrated or when the server has none. */
  settings: InterviewSettings | null;
  setQuestions: (q: InterviewQuestion[]) => void;
  setNotes: (n: string) => void;
  setRubric: (r: RubricCriterion[]) => void;
  setRecommendation: (r: Recommendation) => void;
  setGuestLinkEnabled: (v: boolean) => void;
  setStatus: (s: 'active' | 'ended') => void;
  /** Debounced REST patch (default 800ms). Pass 0 to flush immediately. */
  patch: (partial: UpdateInterviewPatch, debounceMs?: number) => void;
  refresh: () => Promise<void>;
  /** Latest notes without subscribing to them — for code that reads notes only on an action. */
  getNotes: () => string;
  /** The session's stored canvas as last read, without subscribing (see `getNotes`). */
  getCanvas: () => unknown;
}

/** The session id and actions: unchanged until the session or room changes. */
export type StudioSessionActions = Pick<
  StudioSessionHydrate,
  | 'sessionId'
  | 'setQuestions'
  | 'setNotes'
  | 'setRubric'
  | 'setRecommendation'
  | 'setGuestLinkEnabled'
  | 'setStatus'
  | 'patch'
  | 'refresh'
  | 'getNotes'
  | 'getCanvas'
>;

/**
 * Ids, load flags and actions — no document content. `saveStatus` lives in its
 * own context ({@link useStudioSaveStatus}): it flips twice per PATCH and only
 * the save chips show it.
 */
export type StudioSessionMeta = StudioSessionActions &
  Pick<StudioSessionHydrate, 'loading' | 'hydrated' | 'loadError'>;

/** Document content minus `notes`, which changes on every Notes keystroke. */
export type StudioSessionData = Pick<
  StudioSessionHydrate,
  | 'brief'
  | 'questions'
  | 'rubric'
  | 'recommendation'
  | 'canvas'
  | 'guestLinkEnabled'
  | 'status'
  | 'settings'
>;

export const StudioSessionContext = createContext<StudioSessionHydrate | null>(null);
export const StudioSessionActionsContext = createContext<StudioSessionActions | null>(null);
export const StudioSessionMetaContext = createContext<StudioSessionMeta | null>(null);
export const StudioSessionDataContext = createContext<StudioSessionData | null>(null);
export const StudioSaveStatusContext = createContext<StudioSaveStatus | null>(null);

const EMPTY_HYDRATE: StudioSessionHydrate = {
  sessionId: null,
  loading: false,
  // No provider (practice, solo prep) means nothing to hydrate — stay inert so
  // the guards below never gate a surface that has no server session at all.
  hydrated: true,
  loadError: false,
  saveStatus: 'idle',
  brief: null,
  questions: [],
  notes: '',
  rubric: [],
  recommendation: '',
  canvas: null,
  guestLinkEnabled: true,
  status: 'active',
  settings: null,
  setQuestions: () => undefined,
  setNotes: () => undefined,
  setRubric: () => undefined,
  setRecommendation: () => undefined,
  setGuestLinkEnabled: () => undefined,
  setStatus: () => undefined,
  patch: () => undefined,
  refresh: async () => undefined,
  getNotes: () => '',
  getCanvas: () => null,
};

export function useStudioSession(): StudioSessionHydrate {
  return useContext(StudioSessionContext) ?? EMPTY_HYDRATE;
}

export function useStudioSessionActions(): StudioSessionActions {
  return useContext(StudioSessionActionsContext) ?? EMPTY_HYDRATE;
}

export function useStudioSessionMeta(): StudioSessionMeta {
  return useContext(StudioSessionMetaContext) ?? EMPTY_HYDRATE;
}

export function useStudioSessionData(): StudioSessionData {
  return useContext(StudioSessionDataContext) ?? EMPTY_HYDRATE;
}

/** Whether a provider is mounted above — surfaces outside it (the HUD) have no hydrated session to read. */
export function useHasStudioSessionProvider(): boolean {
  return useContext(StudioSessionMetaContext) != null;
}

export function useStudioSaveStatus(): StudioSaveStatus {
  return useContext(StudioSaveStatusContext) ?? 'idle';
}
