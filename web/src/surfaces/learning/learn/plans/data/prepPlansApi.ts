/**
 * Shell re-export of the platform prep-plans API. Prefer importing from
 * `@/platform` or `@/platform/api/prepPlansApi` in new code.
 */
export {
  listPrepPlans,
  listFullPrepPlans,
  createPrepPlan,
  getPrepPlan,
  refreshFreePracticePlan,
  updatePrepPlan,
  deletePrepPlan,
  setPrepPlanArchived,
  isPrepPlanArchived,
  type PrepPlan,
  type PrepPlanSummary,
  type CreatePrepPlanOptions,
} from '@/platform/api/prepPlansApi';
