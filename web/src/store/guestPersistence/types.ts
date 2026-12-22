import type { StoredMultiWeekParams } from '@/domain/learn/multiWeekParams';

/** Guest-local prep plan item (mirrors shell prepPlansApi.PrepPlanItem). */
export interface GuestPrepPlanItem {
  itemId: string;
  position: number;
  completed: boolean;
}

/** Guest-local prep plan summary (mirrors shell prepPlansApi.PrepPlanSummary). */
export interface GuestPrepPlanSummary {
  id: string;
  title: string;
  origin?: LocalPrepPlanOrigin;
  sourceTemplateId?: string;
  itemCount: number;
  itemIds?: string[];
  completedCount: number;
  updatedAt: string;
  archivedAt?: string;
}

/** Guest-local prep plan API shape (mirrors shell prepPlansApi.PrepPlan). */
export interface GuestPrepPlanApi {
  id: string;
  ownerProfileId: string;
  title: string;
  notes: string;
  origin?: LocalPrepPlanOrigin;
  sourceTemplateId?: string;
  generationParams?: LocalPrepPlanGenerationParams;
  items: GuestPrepPlanItem[];
  createdAt: string;
  updatedAt: string;
  archivedAt?: string;
}

/** How a guest plan was created — mirrors cloud PrepPlanOrigin (no 'manual'). */
export type LocalPrepPlanOrigin = 'template' | 'generated';

/** Generator request kept for guest→cloud upload of generated sessions. */
export interface LocalPrepPlanGenerationParams extends Partial<StoredMultiWeekParams> {
  budgetMinutes: number;
  seed: string;
  focusCategories?: string[];
  difficulty?: 'Easy' | 'Medium' | 'Hard';
  includeMastered?: boolean;
  generatedAt?: string;
  policyVersion?: string;
}

export interface LocalPrepPlan {
  id: string;
  title: string;
  notes: string;
  items: GuestPrepPlanItem[];
  /** Published template id when this clone was started from a default plan. */
  sourceTemplateId?: string;
  /** Set on create so migration can upload template vs generated correctly. */
  origin?: LocalPrepPlanOrigin;
  /** Present when origin is generated — echoed into cloud create. */
  generationParams?: LocalPrepPlanGenerationParams;
  /**
   * Account that already tried to migrate this plan and could not finish.
   *
   * Guest plans are deliberately never deleted when their upload fails (they
   * exist nowhere else), and sign-out does not clear them. Without this stamp a
   * plan stranded by account A's failed migration was uploaded to account B on
   * the next sign-in from the same browser — one person's work landing in
   * someone else's account. Unset means genuinely unclaimed guest work, which
   * any first sign-in may still claim.
   */
  claimedBy?: string;
  /**
   * Cloud plan a migration pass already created from this copy. A pass whose
   * completion update failed keeps the guest copy for a retry; the retry merges
   * into this id instead of creating another cloud plan.
   */
  cloudPlanId?: string;
  /** Set while archived on this device: hidden from the working list, kept. */
  archivedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface GuestPendingCounts {
  prepPlans: number;
}

export interface MigrationResult {
  prepPlans: number;
  /**
   * Plans that were attempted but never landed on the server. Without this the
   * caller marked the whole migration done, and a later account switch cleared
   * the guest store — permanently deleting work that was never uploaded.
   */
  failedPlans: number;
  skippedPlans: boolean;
}
