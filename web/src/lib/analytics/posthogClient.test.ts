// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PostHog } from 'posthog-js';

import { resetConsentForTests, setConsent } from '@/lib/consent/consentStore';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import {
  capturePostHogEvent,
  captureExperimentExposure,
  experimentStickyStorageKey,
  getExperimentContextVersion,
  initProductAnalytics,
  peekExperimentVariant,
  rememberExperimentVariant,
  resetProductAnalyticsForTests,
  resolveExperimentVariant,
  setAnalyticsIdentity,
  setAnalyticsSurface,
  setPostHogTestRuntime,
} from './posthogClient';

let runtime = createTestRuntime();

const TEST_CONFIG = {
  assetHost: 'https://eu-assets.i.posthog.com',
  host: 'https://eu.i.posthog.com',
  token: 'phc_test',
};

function makeClient(featureFlag: unknown = undefined, errorsLoading = false) {
  const fake: Record<string, ReturnType<typeof vi.fn>> = {};
  fake.init = vi.fn(() => fake);
  fake.capture = vi.fn();
  fake.identify = vi.fn();
  fake.getFeatureFlag = vi.fn(() => featureFlag);
  fake.onFeatureFlags = vi.fn((callback: (...args: unknown[]) => void) => {
    callback([], {}, { errorsLoading });
    return vi.fn();
  });
  fake.opt_in_capturing = vi.fn();
  fake.opt_out_capturing = vi.fn();
  fake.reset = vi.fn();
  fake.reloadFeatureFlags = vi.fn();
  fake.set_config = vi.fn();
  fake.startSessionRecording = vi.fn();
  fake.stopSessionRecording = vi.fn();
  return fake as unknown as PostHog & Record<string, ReturnType<typeof vi.fn>>;
}

async function settle(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe('PostHog consent boundary', () => {
  beforeEach(() => {
    runtime = createTestRuntime();
    resetProductAnalyticsForTests(runtime);
    delete (window as unknown as Record<string, unknown>).__lpConsent;
    resetConsentForTests(runtime);
  });

  it('does not load before consent and drops pre-consent events', async () => {
    const fake = makeClient();
    const load = vi.fn(async () => fake);
    setPostHogTestRuntime(TEST_CONFIG, load, runtime);
    initProductAnalytics(runtime);

    capturePostHogEvent('sign_up', { method: 'password' }, runtime);
    setConsent(false, runtime);
    await settle();

    expect(load).not.toHaveBeenCalled();
    expect(fake.capture).not.toHaveBeenCalled();
  });

  it('queues only post-consent events while the SDK loads', async () => {
    const fake = makeClient();
    let finishLoad: (client: PostHog) => void = () => undefined;
    const load = vi.fn(
      () =>
        new Promise<PostHog>((resolve) => {
          finishLoad = resolve;
        }),
    );
    setPostHogTestRuntime(TEST_CONFIG, load, runtime);
    initProductAnalytics(runtime);
    capturePostHogEvent('sign_up', { method: 'password' }, runtime);

    setConsent(true, runtime);
    capturePostHogEvent('first_run', { language: 'go' }, runtime);
    finishLoad(fake);
    await settle();

    expect(fake.capture).toHaveBeenCalledTimes(1);
    expect(fake.capture).toHaveBeenCalledWith('first_run', { language: 'go' });
  });

  it('clears an in-flight queue when consent is withdrawn', async () => {
    const fake = makeClient();
    let finishLoad: (client: PostHog) => void = () => undefined;
    setPostHogTestRuntime(
      TEST_CONFIG,
      () =>
        new Promise<PostHog>((resolve) => {
          finishLoad = resolve;
        }),
      runtime,
    );
    initProductAnalytics(runtime);
    setConsent(true, runtime);
    capturePostHogEvent('first_run', { language: 'java' }, runtime);
    setConsent(false, runtime);
    finishLoad(fake);
    await settle();

    expect(fake.init).not.toHaveBeenCalled();
    expect(fake.capture).not.toHaveBeenCalled();
  });

  it('restarts loading when consent is regranted during an in-flight import', async () => {
    const staleClient = makeClient();
    const activeClient = makeClient();
    let finishStaleLoad: (client: PostHog) => void = () => undefined;
    const load = vi
      .fn<() => Promise<PostHog>>()
      .mockImplementationOnce(
        () =>
          new Promise<PostHog>((resolve) => {
            finishStaleLoad = resolve;
          }),
      )
      .mockResolvedValueOnce(activeClient);
    setPostHogTestRuntime(TEST_CONFIG, load, runtime);
    initProductAnalytics(runtime);

    setConsent(true, runtime);
    setConsent(false, runtime);
    setConsent(true, runtime);
    capturePostHogEvent('first_run', { language: 'go' }, runtime);
    finishStaleLoad(staleClient);
    await settle();
    await settle();

    expect(load).toHaveBeenCalledTimes(2);
    expect(staleClient.init).not.toHaveBeenCalled();
    expect(activeClient.init).toHaveBeenCalledOnce();
    expect(activeClient.capture).toHaveBeenCalledWith('first_run', { language: 'go' });
  });

  it('uses conservative capture and replay defaults', async () => {
    const fake = makeClient();
    setPostHogTestRuntime(TEST_CONFIG, async () => fake, runtime);
    initProductAnalytics(runtime);
    setConsent(true, runtime);
    await settle();

    const config = vi.mocked(fake.init).mock.calls[0]?.[1];
    expect(config).toBeDefined();
    if (!config) throw new Error('PostHog config was not passed to init');
    expect(config).toMatchObject({
      advanced_disable_feature_flags_on_first_load: true,
      autocapture: false,
      capture_dead_clicks: false,
      capture_exceptions: false,
      capture_pageleave: false,
      capture_pageview: false,
      capture_performance: false,
      cross_subdomain_cookie: false,
      disable_capture_url_hashes: true,
      disableDeviceModel: true,
      disable_session_recording: true,
      enable_recording_console_log: false,
      feature_flag_request_timeout_ms: 1_500,
      ip: false,
      mask_all_element_attributes: true,
      mask_personal_data_properties: true,
      opt_out_capturing_by_default: true,
      opt_out_persistence_by_default: true,
      persistence: 'localStorage',
      rageclick: false,
      request_batching: false,
      save_campaign_params: false,
      save_referrer: false,
      strict_script_versioning: true,
    });
    const beforeSend = Array.isArray(config.before_send)
      ? config.before_send[0]
      : config.before_send;
    expect(beforeSend?.({ event: 'rogue_event', properties: {}, uuid: 'test-1' })).toBeNull();
    expect(beforeSend?.({ event: 'toString', properties: {}, uuid: 'test-prototype' })).toBeNull();
    expect(beforeSend?.({ event: 'first_run', properties: {}, uuid: 'test-2' })?.event).toBe(
      'first_run',
    );
    expect(
      beforeSend?.({
        event: 'hero_cta_click',
        properties: {
          $session_entry_referrer: 'https://example.com/private?id=123',
          $session_entry_pathname: '/private/123',
          $session_entry_utm_source: 'private free text',
          $session_entry_gclid: 'private-click-id',
          placement: 'hero',
        },
        uuid: 'test-geoip',
      })?.properties,
    ).toEqual({ $geoip_disable: true, placement: 'hero' });
    // The landing hero events feed the `landing-hero-copy` experiment's
    // secondary and guardrail metrics; an unlisted name is nulled here silently.
    for (const event of ['hero_cta_click', 'hero_demo_start', 'hero_demo_verdict']) {
      expect(beforeSend?.({ event, properties: {}, uuid: `test-${event}` })?.event).toBe(event);
    }
    expect(config.session_recording).toMatchObject({
      maskAllInputs: true,
      recordBody: false,
      captureCanvas: { recordCanvas: false },
      recordCrossOriginIframes: false,
      recordHeaders: false,
      sampleRate: 0.01,
    });
    window.history.replaceState({}, '', '/learn/studio?problem=private#answer');
    expect(config.get_current_url?.(window.location.href)).not.toMatch(/[?#]/);
    const maskRequest = config.session_recording?.maskCapturedNetworkRequestFn;
    if (!maskRequest) throw new Error('Replay URL mask was not configured');
    const redacted = maskRequest({
      duration: 0,
      entryType: 'navigation',
      isInitial: true,
      name: window.location.href,
      startTime: 0,
    });
    expect(redacted?.name).not.toMatch(/[?#]/);
  });

  it('resets capture, identity, replay, and queued work on withdrawal', async () => {
    const fake = makeClient();
    setPostHogTestRuntime(TEST_CONFIG, async () => fake, runtime);
    initProductAnalytics(runtime);
    setConsent(true, runtime);
    await settle();
    setAnalyticsSurface('learning_dashboard', true, runtime);

    setConsent(false, runtime);
    capturePostHogEvent('problem_solved', { language: 'python' }, runtime);

    expect(fake.stopSessionRecording).toHaveBeenCalled();
    expect(fake.reset).toHaveBeenCalledWith(true);
    expect(fake.opt_out_capturing).toHaveBeenCalled();
    expect(fake.set_config).toHaveBeenCalledWith({ advanced_disable_flags: true });
    expect(vi.mocked(fake.opt_out_capturing).mock.invocationCallOrder[0]!).toBeLessThan(
      vi.mocked(fake.reset).mock.invocationCallOrder[0]!,
    );
    expect(fake.capture).not.toHaveBeenCalled();
  });
});

describe('PostHog identity, replay, and flags', () => {
  beforeEach(() => {
    runtime = createTestRuntime();
    resetProductAnalyticsForTests(runtime);
    delete (window as unknown as Record<string, unknown>).__lpConsent;
    resetConsentForTests(runtime);
  });

  it('identifies only registered accounts with approved properties and resets transitions', async () => {
    const fake = makeClient();
    setPostHogTestRuntime(TEST_CONFIG, async () => fake, runtime);
    initProductAnalytics(runtime);
    setConsent(true, runtime);
    await settle();

    setAnalyticsIdentity(
      {
        accountType: 'learner',
        impersonating: false,
        isAnonymous: true,
        plan: 'free',
        profileId: 'guest-profile',
      },
      runtime,
    );
    expect(fake.identify).not.toHaveBeenCalled();

    setAnalyticsIdentity(
      {
        accountType: 'learner',
        impersonating: false,
        isAnonymous: false,
        plan: 'free',
        profileId: null,
      },
      runtime,
    );
    capturePostHogEvent('first_run', { language: 'go' }, runtime);
    expect(fake.identify).not.toHaveBeenCalled();
    expect(fake.capture).not.toHaveBeenCalled();

    setAnalyticsIdentity(
      {
        accountType: 'learner',
        impersonating: false,
        isAnonymous: false,
        plan: 'pro',
        profileId: 'profile-123',
      },
      runtime,
    );
    expect(fake.identify).toHaveBeenLastCalledWith('profile-123', {
      account_type: 'learner',
      plan: 'pro',
    });

    const resetsBeforePlanChange = vi.mocked(fake.reset).mock.calls.length;
    setAnalyticsIdentity(
      {
        accountType: 'learner',
        impersonating: false,
        isAnonymous: false,
        plan: 'starter',
        profileId: 'profile-123',
      },
      runtime,
    );
    expect(fake.reset).toHaveBeenCalledTimes(resetsBeforePlanChange);

    setAnalyticsIdentity(
      {
        accountType: 'learner',
        impersonating: true,
        isAnonymous: false,
        plan: 'pro',
        profileId: 'profile-impersonated',
      },
      runtime,
    );
    expect(fake.reset).toHaveBeenCalledWith(true);
    expect(fake.opt_out_capturing).toHaveBeenCalled();
  });

  it('applies the stable profile identity before the first flag reload', async () => {
    const fake = makeClient();
    setPostHogTestRuntime(TEST_CONFIG, async () => fake, runtime);
    setAnalyticsIdentity(
      {
        accountType: 'learner',
        impersonating: false,
        isAnonymous: false,
        plan: 'pro',
        profileId: 'profile-before-flags',
      },
      runtime,
    );
    initProductAnalytics(runtime);
    setConsent(true, runtime);
    await settle();

    expect(vi.mocked(fake.identify).mock.invocationCallOrder[0]!).toBeLessThan(
      vi.mocked(fake.reloadFeatureFlags).mock.invocationCallOrder[0]!,
    );
  });

  it('starts replay only on approved semantic surfaces', async () => {
    const fake = makeClient();
    setPostHogTestRuntime(TEST_CONFIG, async () => fake, runtime);
    setAnalyticsSurface('learning_dashboard', true, runtime);
    initProductAnalytics(runtime);
    setConsent(true, runtime);
    await settle();
    expect(fake.startSessionRecording).toHaveBeenCalled();

    setAnalyticsSurface('learning_problem', false, runtime);
    expect(fake.stopSessionRecording).toHaveBeenCalled();
  });

  it('exposes known experiment variants and falls back to control for unknown values', async () => {
    const focusedClient = makeClient('focused');
    setPostHogTestRuntime(TEST_CONFIG, async () => focusedClient, runtime);
    initProductAnalytics(runtime);
    setConsent(true, runtime);
    await settle();

    await expect(resolveExperimentVariant('dashboard-primary-cta-copy', runtime)).resolves.toEqual({
      assigned: true,
      variant: 'focused',
    });
    expect(focusedClient.getFeatureFlag).toHaveBeenCalledWith('dashboard-primary-cta-copy', {
      fresh: true,
      send_event: false,
    });
    expect(focusedClient.getFeatureFlag).not.toHaveBeenCalledWith(
      'dashboard-primary-cta-copy',
      expect.objectContaining({ send_event: true }),
    );

    captureExperimentExposure('dashboard-primary-cta-copy', 'focused', runtime);
    expect(focusedClient.getFeatureFlag).toHaveBeenCalledWith('dashboard-primary-cta-copy', {
      fresh: true,
      send_event: true,
    });

    resetProductAnalyticsForTests(runtime);
    resetConsentForTests(runtime);
    const unknownClient = makeClient('unexpected');
    setPostHogTestRuntime(TEST_CONFIG, async () => unknownClient, runtime);
    initProductAnalytics(runtime);
    setConsent(true, runtime);
    await settle();
    await expect(resolveExperimentVariant('dashboard-primary-cta-copy', runtime)).resolves.toEqual({
      assigned: false,
      variant: 'control',
    });
  });

  it('treats a failed flag request as control without an exposure', async () => {
    const failedClient = makeClient('focused', true);
    setPostHogTestRuntime(TEST_CONFIG, async () => failedClient, runtime);
    initProductAnalytics(runtime);
    setConsent(true, runtime);
    await settle();

    await expect(resolveExperimentVariant('dashboard-primary-cta-copy', runtime)).resolves.toEqual({
      assigned: false,
      variant: 'control',
    });
    expect(failedClient.getFeatureFlag).not.toHaveBeenCalled();
  });

  it('invalidates experiment state when the effective account changes', () => {
    const initialVersion = getExperimentContextVersion(runtime);
    setAnalyticsIdentity(
      {
        accountType: 'learner',
        impersonating: false,
        isAnonymous: true,
        plan: 'free',
        profileId: 'guest-profile',
      },
      runtime,
    );
    expect(getExperimentContextVersion(runtime)).toBe(initialVersion + 1);

    setAnalyticsIdentity(
      {
        accountType: 'learner',
        impersonating: false,
        isAnonymous: false,
        plan: 'pro',
        profileId: 'profile-1',
      },
      runtime,
    );
    expect(getExperimentContextVersion(runtime)).toBe(initialVersion + 2);

    setAnalyticsIdentity(
      {
        accountType: 'learner',
        impersonating: false,
        isAnonymous: false,
        plan: 'starter',
        profileId: 'profile-2',
      },
      runtime,
    );
    expect(getExperimentContextVersion(runtime)).toBe(initialVersion + 3);
  });

  it('remembers an assigned arm only after consent and forgets it on withdrawal', async () => {
    rememberExperimentVariant('landing-hero-copy', 'category-first', runtime);
    expect(peekExperimentVariant('landing-hero-copy', runtime)).toBeNull();

    setConsent(true, runtime);
    rememberExperimentVariant('landing-hero-copy', 'category-first', runtime);
    expect(peekExperimentVariant('landing-hero-copy', runtime)).toBe('category-first');
    expect(localStorage.getItem(experimentStickyStorageKey('landing-hero-copy'))).toBe(
      'category-first',
    );

    setPostHogTestRuntime(TEST_CONFIG, async () => makeClient(), runtime);
    initProductAnalytics(runtime);
    setConsent(false, runtime);
    expect(peekExperimentVariant('landing-hero-copy', runtime)).toBeNull();
    expect(localStorage.getItem(experimentStickyStorageKey('landing-hero-copy'))).toBeNull();
  });

  it('ignores a stored value that is not a known arm', () => {
    setConsent(true, runtime);
    localStorage.setItem(experimentStickyStorageKey('landing-hero-copy'), 'unexpected');
    expect(peekExperimentVariant('landing-hero-copy', runtime)).toBeNull();
  });

  it('falls back to control when the SDK cannot load before the deadline', async () => {
    vi.useFakeTimers();
    try {
      setPostHogTestRuntime(TEST_CONFIG, () => new Promise<PostHog>(() => undefined), runtime);
      initProductAnalytics(runtime);
      setConsent(true, runtime);

      const variant = resolveExperimentVariant('dashboard-primary-cta-copy', runtime);
      await vi.advanceTimersByTimeAsync(1_500);
      await expect(variant).resolves.toEqual({ assigned: false, variant: 'control' });
    } finally {
      vi.useRealTimers();
    }
  });
});
