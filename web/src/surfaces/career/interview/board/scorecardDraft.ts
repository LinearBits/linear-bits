import { DEFAULT_RUBRIC_TEMPLATE_ID } from '../console/logic/rubricTemplates';
import { onBoardLocalOwnerChange, ownedStorageKey, useBoardLocalOwner } from './boardLocalOwner';
import { createLocalDraftStore } from './localDraftStore';

/** A guest's draft; an account's is this key tagged with its id (`boardLocalOwner`). */
const DRAFT_KEY = 'linear-pad:scorecard-draft';

export interface ScorecardDraft {
  templateId: string;
  candidateName: string;
  candidateRole: string;
  /** Keyed by criterion label, the same key the rubric templates use. */
  scores: Record<string, number>;
  criterionNotes: Record<string, string>;
  strengths: string;
  concerns: string;
  summaryNotes: string;
}

function emptyDraft(): ScorecardDraft {
  return {
    templateId: DEFAULT_RUBRIC_TEMPLATE_ID,
    candidateName: '',
    candidateRole: 'Full Stack Software Engineer',
    scores: {},
    criterionNotes: {},
    strengths: '',
    concerns: '',
    summaryNotes: '',
  };
}

function parseDraft(parsed: unknown): ScorecardDraft | null {
  if (!parsed || typeof parsed !== 'object') return null;
  const draft = parsed as Partial<ScorecardDraft>;
  const empty = emptyDraft();
  return {
    templateId: typeof draft.templateId === 'string' ? draft.templateId : empty.templateId,
    candidateName: typeof draft.candidateName === 'string' ? draft.candidateName : '',
    candidateRole:
      typeof draft.candidateRole === 'string' ? draft.candidateRole : empty.candidateRole,
    scores:
      draft.scores && typeof draft.scores === 'object'
        ? (draft.scores as Record<string, number>)
        : {},
    criterionNotes:
      draft.criterionNotes && typeof draft.criterionNotes === 'object'
        ? (draft.criterionNotes as Record<string, string>)
        : {},
    strengths: typeof draft.strengths === 'string' ? draft.strengths : '',
    concerns: typeof draft.concerns === 'string' ? draft.concerns : '',
    summaryNotes: typeof draft.summaryNotes === 'string' ? draft.summaryNotes : '',
  };
}

/**
 * The scorecard in progress: one draft for every mounted scorecard (the Tools
 * view and the rail's panel can both show it), autosaved while typing so a
 * reload or a tab switch never loses an evaluation.
 */
const draftStore = createLocalDraftStore<ScorecardDraft>({
  key: () => ownedStorageKey(DRAFT_KEY),
  parse: parseDraft,
  empty: emptyDraft,
  delayMs: 400,
});

// Another account (or a guest after one) never sees, or saves over, this evaluation.
onBoardLocalOwnerChange(() => draftStore.rekey());

export function useScorecardDraft(): ScorecardDraft {
  useBoardLocalOwner();
  return draftStore.use();
}

export function useScorecardSavedAt(): number | null {
  return draftStore.useSavedAt();
}

/** The evaluation could not be written to this device (storage full or blocked). */
export function useScorecardSaveFailed(): boolean {
  return draftStore.useSaveFailed();
}

export function updateScorecardDraft(
  patch: Partial<ScorecardDraft> | ((draft: ScorecardDraft) => Partial<ScorecardDraft>),
): void {
  draftStore.set((draft) => ({
    ...draft,
    ...(typeof patch === 'function' ? patch(draft) : patch),
  }));
}

/**
 * Clear the evaluation: the candidate's name, every score and note. The role
 * and template stay, for the next candidate on the same loop.
 */
export function resetScorecardDraft(): void {
  updateScorecardDraft({
    candidateName: '',
    scores: {},
    criterionNotes: {},
    strengths: '',
    concerns: '',
    summaryNotes: '',
  });
}

/** The draft as it stands now (including an unsaved edit), or null when there is none. */
export function readScorecardDraft(): ScorecardDraft | null {
  return draftStore.peek();
}
