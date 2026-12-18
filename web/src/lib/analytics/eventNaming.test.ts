import { describe, expect, it } from 'vitest';
import { APPROVED_PRODUCT_EVENTS } from './posthogClient';

/**
 * Approved verbs for NEW telemetry events (`[object]_[verb]` snake_case),
 * modeled on Supabase's telemetry-standards contract.
 */
const APPROVED_VERBS = new Set([
  'opened',
  'clicked',
  'submitted',
  'created',
  'removed',
  'updated',
  'evaluated',
  'added',
  'enabled',
  'disabled',
  'copied',
  'exposed',
  'failed',
  'closed',
  'completed',
  'applied',
]);

/**
 * Shrink-only baseline of pre-existing events shipped before the
 * `[object]_[verb]` approved-verb rule. Never add new names here.
 */
const LEGACY_EVENT_ALLOWLIST = new Set([
  'auth_dialog_view',
  'billing_portal_open',
  'blindspot_quiz_answer',
  'blindspot_quiz_complete',
  'checkout_start',
  'coding_signin_gate_complete',
  'coding_signin_gate_view',
  'dashboard_primary_cta_click',
  'dashboard_recommendation_action',
  'first_run',
  'guest_to_account',
  'hero_cta_click',
  'hero_demo_start',
  'hero_demo_verdict',
  'jobs_application_move',
  'jobs_apply',
  'jobs_candidate_advance',
  'jobs_candidate_message',
  'jobs_candidate_reject',
  'jobs_follow_up',
  'jobs_interview_book',
  'jobs_job_open',
  'jobs_job_save',
  'jobs_market_action',
  'jobs_posting_publish',
  'jobs_resume_export',
  'jobs_resume_prepare',
  'jobs_resume_tailor',
  'jobs_resume_upload',
  'jobs_saved_search_create',
  'jobs_search',
  'landed_job_pay_it_forward',
  'lock_view',
  'onboarding_room_complete',
  'onboarding_skip',
  'onboarding_step_view',
  'paywall_view',
  'problem_solved',
  'public_problem_view',
  'public_recall_complete',
  'public_recall_start',
  'purchase',
  'quota_wall_view',
  'referral_claim',
  'reminder_opt_in',
  'review_session_complete',
  'review_session_start',
  'run_quota_exhausted',
  'screen_view',
  'share_click',
  'sign_in',
  'sign_up',
  'token_spend',
  'upgrade_dialog_view',
  'wallet_nudge_click',
  'wallet_nudge_view',
]);

describe('analytics event naming contract', () => {
  it('enforces snake_case [object]_[verb] with approved verbs for all new events', () => {
    const violations: string[] = [];
    for (const event of APPROVED_PRODUCT_EVENTS) {
      if (LEGACY_EVENT_ALLOWLIST.has(event)) continue;
      if (!/^[a-z0-9]+(_[a-z0-9]+)+$/.test(event)) {
        violations.push(`${event} (must be snake_case with at least object_verb)`);
        continue;
      }
      const verb = event.slice(event.lastIndexOf('_') + 1);
      if (!APPROVED_VERBS.has(verb)) {
        violations.push(`${event} (unapproved trailing verb "${verb}")`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('keeps legacy allowlist free of stale removed events', () => {
    const stale = [...LEGACY_EVENT_ALLOWLIST].filter(
      (event) => !APPROVED_PRODUCT_EVENTS.has(event as never),
    );
    expect(stale).toEqual([]);
  });
});
