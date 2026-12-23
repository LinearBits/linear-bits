/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it } from 'vitest';
import {
  ANALYTICS_PATTERN_VALUES,
  resetAnalyticsForTests,
  sanitizeAnalyticsParams,
  track,
  trackOnce,
} from './track';
import { captureFirstTouchCampaign, resetAcquisitionCampaignForTests } from './acquisitionCampaign';
import { resetConsentForTests, setConsent } from '@/lib/consent/consentStore';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';

let runtime = createTestRuntime();

function dataLayer(): unknown[] {
  return ((window as Window & { dataLayer?: unknown[] }).dataLayer ?? []).map((entry) =>
    entry && typeof entry === 'object'
      ? Object.fromEntries(Object.entries(entry).filter(([, value]) => value !== undefined))
      : entry,
  );
}

describe('track', () => {
  beforeEach(() => {
    runtime = createTestRuntime();
    window.localStorage.clear();
    delete (window as unknown as Record<string, unknown>).__lpConsent;
    (window as Window & { dataLayer?: unknown[] }).dataLayer = [];
    resetAnalyticsForTests(runtime);
    resetConsentForTests(runtime);
    resetAcquisitionCampaignForTests();
  });

  it('drops events while consent is undecided', () => {
    track('sign_up', {}, runtime);
    expect(dataLayer()).toEqual([]);
  });

  it('drops events after an explicit rejection', () => {
    setConsent(false, runtime);
    track('checkout_start', { plan: 'pro' }, runtime);
    expect(dataLayer()).toEqual([]);
  });

  it('emits once analytics are accepted', () => {
    setConsent(true, runtime);
    track('purchase', { plan: 'pro_annual', price_book: 'access', currency: 'usd' }, runtime);
    expect(dataLayer()).toEqual([
      { event: 'purchase', plan: 'pro_annual', price_book: 'access', currency: 'usd' },
    ]);
  });

  it('does not replay events that happened before consent', () => {
    track('sign_up', {}, runtime);
    track('first_run', { language: 'go' }, runtime);
    setConsent(true, runtime);
    // Only what happens after the grant is measured — no retroactive buffer.
    expect(dataLayer()).toEqual([]);
    track('problem_solved', {}, runtime);
    expect(dataLayer()).toEqual([{ event: 'problem_solved' }]);
  });

  it('stops emitting when consent is withdrawn', () => {
    setConsent(true, runtime);
    track('sign_in', { method: 'google' }, runtime);
    setConsent(false, runtime);
    track('sign_in', { method: 'google' }, runtime);
    expect(dataLayer()).toHaveLength(1);
  });

  it('fires a once-per-load event only once', () => {
    setConsent(true, runtime);
    trackOnce('first_run', { language: 'go' }, runtime);
    trackOnce('first_run', { language: 'python' }, runtime);
    expect(dataLayer()).toEqual([{ event: 'first_run', language: 'go' }]);
  });

  it('does not spend a once-per-load event before consent', () => {
    trackOnce('first_run', { language: 'go' }, runtime);
    setConsent(true, runtime);
    trackOnce('first_run', { language: 'python' }, runtime);
    expect(dataLayer()).toEqual([{ event: 'first_run', language: 'python' }]);
  });

  it('clears parameters from the previous GTM event', () => {
    setConsent(true, runtime);
    track('checkout_start', { plan: 'pro:month', campaign: 'seo' }, runtime);
    track('screen_view', { surface: 'landing' }, runtime);
    const raw = (window as Window & { dataLayer?: Record<string, unknown>[] }).dataLayer ?? [];
    expect(raw[1]).toHaveProperty('plan', undefined);
    expect(raw[1]).toHaveProperty('campaign', undefined);
    expect(dataLayer()[1]).toEqual({ event: 'screen_view', surface: 'landing' });
  });

  it('retains the closed personalization feature', () => {
    setConsent(true, runtime);
    track('paywall_view', { feature: 'personalization' }, runtime);
    expect(dataLayer()).toEqual([{ event: 'paywall_view', feature: 'personalization' }]);
  });

  it('survives a missing dataLayer instead of throwing', () => {
    setConsent(true, runtime);
    delete (window as Window & { dataLayer?: unknown[] }).dataLayer;
    expect(() => track('sign_up', {}, runtime)).not.toThrow();
  });

  it('accepts every published pattern value and nothing else', () => {
    for (const pattern of ANALYTICS_PATTERN_VALUES) {
      expect(sanitizeAnalyticsParams('public_problem_view', { pattern })).toEqual({ pattern });
    }
    expect(
      sanitizeAnalyticsParams('public_problem_view', { pattern: 'hash map' } as never),
    ).toEqual({});
  });

  it('accepts the growth-loop events with their closed parameters only', () => {
    setConsent(true, runtime);
    track(
      'share_click',
      { surface: 'learning_problem', channel: 'copy', url: '/x' } as never,
      runtime,
    );
    track('share_click', { surface: 'memory_scenes', channel: 'telegram' } as never, runtime);
    track('referral_claim', { surface: 'onboarding', code: 'ABCD2345' } as never, runtime);
    track('reminder_opt_in', { surface: 'profile', method: 'email' }, runtime);
    track('quota_wall_view', { surface: 'learning_problem', signed_in: 'no' }, runtime);
    expect(dataLayer()).toEqual([
      { event: 'share_click', surface: 'learning_problem', channel: 'copy' },
      { event: 'share_click', surface: 'memory_scenes' },
      { event: 'referral_claim', surface: 'onboarding' },
      { event: 'reminder_opt_in', surface: 'profile' },
      { event: 'quota_wall_view', surface: 'learning_problem', signed_in: 'no' },
    ]);
  });

  it('attributes a referral claim to the referral campaign', () => {
    setConsent(true, runtime);
    captureFirstTouchCampaign('?ref=ABCD2345', '/start');
    track('referral_claim', { surface: 'onboarding' }, runtime);
    expect(dataLayer()).toEqual([
      { event: 'referral_claim', surface: 'onboarding', campaign: 'referral_v1' },
    ]);
  });

  it('whitelists low-cardinality parameters per event', () => {
    setConsent(true, runtime);
    track(
      'dashboard_primary_cta_click',
      {
        context: 'recommendation',
        variant: 'focused',
        plan: 'pro',
        url: '/learn/studio?problem=private',
      } as never,
      runtime,
    );

    expect(dataLayer()).toEqual([
      {
        event: 'dashboard_primary_cta_click',
        context: 'recommendation',
        variant: 'focused',
      },
    ]);
  });

  it('keeps the Blindspot question, outcome and score and drops ids or free text', () => {
    setConsent(true, runtime);
    track('blindspot_quiz_answer', { question: 'monotonic-stack', outcome: 'wrong' }, runtime);
    track(
      'blindspot_quiz_answer',
      {
        question: 'what-is-a-heap',
        outcome: 'correct',
        questionId: 'two-pointers',
      } as never,
      runtime,
    );
    track('blindspot_quiz_complete', { score: '3' }, runtime);
    track('blindspot_quiz_complete', { score: '42', total: 5 } as never, runtime);
    expect(dataLayer()).toEqual([
      { event: 'blindspot_quiz_answer', question: 'monotonic-stack', outcome: 'wrong' },
      { event: 'blindspot_quiz_answer', outcome: 'correct' },
      { event: 'blindspot_quiz_complete', score: '3' },
      { event: 'blindspot_quiz_complete' },
    ]);
  });

  it('accepts the landing hero events and drops an unknown placement', () => {
    setConsent(true, runtime);
    track(
      'hero_cta_click',
      {
        placement: 'pricing',
        variant: 'category-first',
        surface: 'landing',
      },
      runtime,
    );
    track(
      'hero_cta_click',
      {
        placement: 'sidebar',
        variant: 'problem-first',
        surface: 'landing',
      } as never,
      runtime,
    );
    track('hero_demo_start', { variant: 'problem-first', surface: 'landing' }, runtime);
    track(
      'hero_demo_verdict',
      { outcome: 'wrong', variant: 'problem-first', surface: 'landing' },
      runtime,
    );
    expect(dataLayer()).toEqual([
      {
        event: 'hero_cta_click',
        placement: 'pricing',
        variant: 'category-first',
        surface: 'landing',
      },
      { event: 'hero_cta_click', variant: 'problem-first', surface: 'landing' },
      { event: 'hero_demo_start', variant: 'problem-first', surface: 'landing' },
      {
        event: 'hero_demo_verdict',
        outcome: 'wrong',
        variant: 'problem-first',
        surface: 'landing',
      },
    ]);
  });

  it('accepts closed-set onboarding funnel events', () => {
    setConsent(true, runtime);
    track(
      'onboarding_step_view',
      {
        step: 'done',
        goal: 'loop',
        when: 'month',
        surface: 'onboarding',
      },
      runtime,
    );
    track(
      'onboarding_room_complete',
      {
        pattern: 'two-pointers',
        outcome: 'correct',
        surface: 'onboarding',
      },
      runtime,
    );
    track('purchase', { plan: 'pro', surface: 'onboarding' }, runtime);
    expect(dataLayer()).toEqual([
      {
        event: 'onboarding_step_view',
        step: 'done',
        goal: 'loop',
        when: 'month',
        surface: 'onboarding',
      },
      {
        event: 'onboarding_room_complete',
        pattern: 'two-pointers',
        outcome: 'correct',
        surface: 'onboarding',
      },
      { event: 'purchase', plan: 'pro', surface: 'onboarding' },
    ]);
  });

  it('accepts public acquisition and saved-review funnel events', () => {
    setConsent(true, runtime);
    track(
      'public_problem_view',
      { pattern: 'dynamic-programming', surface: 'learning_problem' },
      runtime,
    );
    track(
      'public_recall_start',
      { pattern: 'dynamic-programming', surface: 'learning_problem' },
      runtime,
    );
    track(
      'public_recall_complete',
      {
        pattern: 'dynamic-programming',
        outcome: 'correct',
        surface: 'learning_problem',
      },
      runtime,
    );
    track(
      'coding_signin_gate_view',
      {
        pattern: 'dynamic-programming',
        surface: 'learning_problem',
      },
      runtime,
    );
    track(
      'coding_signin_gate_complete',
      {
        method: 'google',
        pattern: 'dynamic-programming',
        surface: 'learning_problem',
      },
      runtime,
    );
    track('review_session_start', { surface: 'learning_plans' }, runtime);
    track('review_session_complete', { surface: 'learning_plans' }, runtime);

    expect(dataLayer()).toEqual([
      {
        event: 'public_problem_view',
        pattern: 'dynamic-programming',
        surface: 'learning_problem',
      },
      {
        event: 'public_recall_start',
        pattern: 'dynamic-programming',
        surface: 'learning_problem',
      },
      {
        event: 'public_recall_complete',
        pattern: 'dynamic-programming',
        outcome: 'correct',
        surface: 'learning_problem',
      },
      {
        event: 'coding_signin_gate_view',
        pattern: 'dynamic-programming',
        surface: 'learning_problem',
      },
      {
        event: 'coding_signin_gate_complete',
        method: 'google',
        pattern: 'dynamic-programming',
        surface: 'learning_problem',
      },
      { event: 'review_session_start', surface: 'learning_plans' },
      { event: 'review_session_complete', surface: 'learning_plans' },
    ]);
  });

  it('reads a decision the bootstrap restored from a previous visit', () => {
    (window as unknown as Record<string, unknown>).__lpConsent = {
      get: () => ({ v: 1, analytics: true, ts: 1 }),
      set: () => ({ v: 1, analytics: true, ts: 1 }),
      clear: () => {},
    };
    resetConsentForTests(runtime);

    track('paywall_view', { feature: 'problem_scenes' }, runtime);

    expect(dataLayer()).toEqual([{ event: 'paywall_view', feature: 'problem_scenes' }]);
  });

  it('keeps the code execution feature on paywall events', () => {
    setConsent(true, runtime);
    track('paywall_view', { feature: 'code_execution' }, runtime);

    expect(dataLayer()).toEqual([{ event: 'paywall_view', feature: 'code_execution' }]);
  });

  it('keeps the Jobs features the AnalyticsFeature type allows', () => {
    setConsent(true, runtime);
    track('paywall_view', { feature: 'auto_apply' }, runtime);
    track('paywall_view', { feature: 'resumes' }, runtime);
    track('paywall_view', { feature: 'jobtrace' }, runtime);

    expect(dataLayer()).toEqual([
      { event: 'paywall_view', feature: 'auto_apply' },
      { event: 'paywall_view', feature: 'resumes' },
      { event: 'paywall_view', feature: 'jobtrace' },
    ]);
  });

  it('keeps the lock_view reason and drops free text', () => {
    setConsent(true, runtime);
    track(
      'lock_view',
      {
        reason: 'sign-in',
        feature: 'problem_scenes',
        url: '/learn/studio?problem=private',
      } as never,
      runtime,
    );

    expect(dataLayer()).toEqual([
      { event: 'lock_view', reason: 'sign-in', feature: 'problem_scenes' },
    ]);
  });

  // A lock has three outcomes since the token wallet: an account, a spend the
  // viewer can already afford, or a subscription. Collapsing the middle one
  // into 'plan' would report every affordable unlock as a lost subscription.
  it('tells the three lock outcomes apart on both gate events', () => {
    setConsent(true, runtime);
    track('lock_view', { reason: 'token', feature: 'dojo' }, runtime);
    track('paywall_view', { feature: 'timed_assessments', reason: 'plan' }, runtime);
    track('paywall_view', { feature: 'premium_content', reason: 'nag' } as never, runtime);

    expect(dataLayer()).toEqual([
      { event: 'lock_view', reason: 'token', feature: 'dojo' },
      { event: 'paywall_view', feature: 'timed_assessments', reason: 'plan' },
      { event: 'paywall_view', feature: 'premium_content' },
    ]);
  });

  // The steps between a wall and `checkout_start` used to be invisible: nobody
  // could say which wall produced a signup, whether a spend that was offered was
  // taken, or how often the upgrade dialog opened. Each carries one closed-set
  // dimension and nothing that identifies a viewer or a problem.
  it('accepts the wallet funnel events and drops free text from them', () => {
    setConsent(true, runtime);
    track(
      'token_spend',
      { token_action: 'problem_unlock', target_id: 'two-sum' } as never,
      runtime,
    );
    track('token_spend', { token_action: 'code_run' } as never, runtime);
    track('wallet_nudge_view', { level: 'critical' }, runtime);
    track('wallet_nudge_click', { level: 'welcome' }, runtime);
    track('wallet_nudge_view', { level: 'panic' } as never, runtime);
    track('auth_dialog_view', { origin: 'wall', tab: 'signup' }, runtime);
    track('auth_dialog_view', { origin: 'locked-catalog-item', tab: 'forgot' } as never, runtime);
    track('upgrade_dialog_view', { origin: 'nudge', feature: 'debug_trace' }, runtime);

    expect(dataLayer()).toEqual([
      { event: 'token_spend', token_action: 'problem_unlock' },
      // Runs are consumables with their own activation event; not a token_action.
      { event: 'token_spend' },
      { event: 'wallet_nudge_view', level: 'critical' },
      { event: 'wallet_nudge_click', level: 'welcome' },
      { event: 'wallet_nudge_view' },
      { event: 'auth_dialog_view', origin: 'wall', tab: 'signup' },
      // A raw source label is free text; it must be folded before it gets here.
      { event: 'auth_dialog_view' },
      { event: 'upgrade_dialog_view', origin: 'nudge', feature: 'debug_trace' },
    ]);
  });

  // `event` is the only key GTM evaluates Custom Event triggers against, so a
  // push that carries the name anywhere else reaches no tag.
  it('names the event under the key GTM triggers on', () => {
    setConsent(true, runtime);
    track('lock_view', { reason: 'plan' }, runtime);
    expect(dataLayer()).toEqual([{ event: 'lock_view', reason: 'plan' }]);
  });

  it('attaches a first-touch campaign only on allowlisted funnel events', () => {
    captureFirstTouchCampaign('?utm_campaign=deadline_v1');
    setConsent(true, runtime);
    track('sign_up', { method: 'google' }, runtime);
    track('first_run', { language: 'go' }, runtime);
    track('checkout_start', { plan: 'pro:week', price_book: 'standard', currency: 'usd' }, runtime);
    expect(dataLayer()).toEqual([
      { event: 'sign_up', method: 'google', campaign: 'deadline_v1' },
      { event: 'first_run', language: 'go' },
      {
        event: 'checkout_start',
        plan: 'pro:week',
        price_book: 'standard',
        currency: 'usd',
        campaign: 'deadline_v1',
      },
    ]);
  });

  it('preserves video_creatives feature and Approved PostHog event parity', async () => {
    const { APPROVED_PRODUCT_EVENTS } = await import('./posthogClient');
    const { getTelemetrySnapshot, resetTelemetryLogForTests } = await import('./telemetryLog');
    resetTelemetryLogForTests(runtime);

    setConsent(false, runtime);
    track('paywall_view', { feature: 'video_creatives', reason: 'plan' }, runtime);
    expect(getTelemetrySnapshot(runtime).counts.droppedNoConsent).toBe(1);
    expect(getTelemetrySnapshot(runtime).entries[0]?.params).toEqual({});

    setConsent(true, runtime);
    track('paywall_view', { feature: 'video_creatives', reason: 'plan' }, runtime);
    expect(dataLayer()).toEqual([
      { event: 'paywall_view', feature: 'video_creatives', reason: 'plan' },
    ]);
    expect(getTelemetrySnapshot(runtime).counts.sent).toBe(1);
    expect(getTelemetrySnapshot(runtime).entries[0]?.params).toEqual({
      feature: 'video_creatives',
      reason: 'plan',
    });

    for (const ev of [
      'blindspot_quiz_answer',
      'blindspot_quiz_complete',
      'landed_job_pay_it_forward',
      'jobs_search',
      'jobs_apply',
      'jobs_interview_book',
    ] as const) {
      expect(APPROVED_PRODUCT_EVENTS.has(ev)).toBe(true);
    }
  });
});
