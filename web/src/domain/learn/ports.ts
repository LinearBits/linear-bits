/**
 * Structural ports for the learning domain. The domain layer never imports
 * `store` or `shell`; store-side adapters satisfy these shapes (e.g. a
 * persistence `ProblemStat` is an `ItemStat` as-is), the same way the map's
 * `GraphInputs` injects store signals into pure graph builders.
 */

import type { MasteryBand } from '@/lib/mastery/proficiency';

export interface ItemStat {
  attempts: number;
  correct: number;
  mastered: boolean;
  /**
   * A successful independent run against the canonical testcase set.
   * Optional while legacy progress records migrate; new completion evidence
   * must set this explicitly.
   */
  runPassed?: boolean;
  /** Content version whose canonical testcase set was passed. */
  runPassedVersion?: string;
  /** Epoch ms of the most recent attempt. */
  lastAttempt?: number;
}

export interface AssessmentEvidence {
  bestPct: number;
  attempts: number;
  passedAt?: number;
  /** Scored only on this device; the account never graded it. */
  unverified?: boolean;
}

export interface ReviewCard {
  /** Due timestamp (ms). */
  due: number;
  /** FSRS stability in days (0 when the item has no review card yet). */
  stability: number;
  reps: number;
  lapses?: number;
  /**
   * ts-fsrs `State`: 0 New, 1 Learning, 2 Review, 3 Relearning.
   * Mastery requires a graduated Review card — not Learning after Again-only grades.
   */
  state?: number;
  /** Epoch ms of the last review. */
  last?: number;
}

interface MistakeInput {
  problemId: string;
  problemTitle: string;
  prompt: string;
  picked: string;
  answer: string;
}

export interface ProgressPort {
  statFor(id: string): ItemStat | undefined;
  recordAttempt(id: string, correct: boolean): void;
  setMastered(id: string, on: boolean): void;
  logMistake(mistake: MistakeInput): void;
}

export interface SchedulerPort {
  scheduleReview(id: string, correct: boolean): void;
  /** Due item ids at `now`, most overdue first. */
  dueCards(now: number): string[];
}

export interface MasteryPort {
  /** Blended FSRS/accuracy proficiency 0..1. */
  proficiencyFor(id: string): number;
  bandFor(id: string): MasteryBand;
}

interface PlanItem {
  itemId: string;
  position: number;
  completed: boolean;
}

interface PlanRecord {
  id: string;
  title: string;
  notes: string;
  items: PlanItem[];
  createdAt: string;
  updatedAt: string;
}

export interface PlanPatch {
  title?: string;
  notes?: string;
  itemIds?: string[];
  /** The whole completed set. Replaces what is stored — prefer the delta. */
  completedItems?: string[];
  /**
   * Completion as a delta against the stored plan: items newly done / no longer
   * done. Everything unnamed keeps its stored state, so a copy of the plan
   * loaded before another device's progress cannot erase that progress.
   */
  completedAdd?: string[];
  completedRemove?: string[];
}

type MaybePromise<T> = T | Promise<T>;

/** Satisfied by both the guest (sync) and server (async) plan stores — always `await` results. */
export interface PlanRepository<P extends PlanRecord = PlanRecord> {
  list(): MaybePromise<P[]>;
  get(id: string): MaybePromise<P | null>;
  create(title: string, itemIds?: string[]): MaybePromise<P>;
  update(id: string, patch: PlanPatch): MaybePromise<P | null>;
  delete(id: string): MaybePromise<boolean>;
}

export interface ActivePlanState {
  planId: string;
  running: boolean;
  /** Runner position — persisted so a reload resumes mid-plan instead of at 0. */
  index: number;
}

export interface ActivePlanPointer {
  read(): ActivePlanState | null;
  write(state: ActivePlanState): void;
  clear(): void;
}
