# PostHog operations

The browser integration is inert unless all three `VITE_POSTHOG_*` variables are present and analytics consent is granted. PostHog is loaded directly by the app; do not add a PostHog tag to Google Tag Manager.

## Project settings

- Disable project-side IP address storage. The client also sets `$geoip_disable` on every approved capture so PostHog does not add city, coordinates, or postal code after discarding the IP, and strips raw session-entry URLs and attribution fields.
- Retain product analytics for 12 months and session recordings for 30 days.
- Keep autocapture, surveys, error tracking, logs, web experiments, and project-managed replay triggers disabled. The app sends only the typed events in `src/lib/analytics/track.ts`.
- Keep `APPROVED_PRODUCT_EVENTS` in `src/lib/analytics/posthogClient.ts`, `engagementNames` in `backend/internal/domains/admin/engagement/engagement_events.go`, and `ALLOWED_VALUES.feature` in `track.ts` synchronized with `AnalyticsEvent` / `AnalyticsFeature`. Closed-set monetization, quota, quiz, and Jobs events also forward cleanly via micro-batched `POST /api/engagement/events/batch` (max 20 events, discarded immediately on consent withdrawal), record into the zero-PII client telemetry buffer (`src/lib/analytics/telemetryLog.ts`), and emit Consent-Mode-gated GA4 ecommerce `begin_checkout` / `purchase` objects via `src/lib/analytics/ga4Ecommerce.ts`.
- Keep browser persistence app-scoped. The client uses local storage only, disables campaign/referrer persistence, and sends typed events without SDK batching so withdrawal cannot drain a pending browser batch.
- Set replay sampling to 1%. The SDK also enforces 1% and starts recording only on its closed safe-surface list. Keep a separate replay billing limit in PostHog; sampling controls expected volume, not an absolute spending ceiling.
- Never place a PostHog personal API key in a `VITE_*` variable. The browser receives only the public project token.

## Dashboard CTA experiment

Create a multivariate feature flag and experiment with key `dashboard-primary-cta-copy`:

- `control`: 50%, label `Start recommended`
- `focused`: 50%, label `Start focused practice`
- Primary metric: `first_run` after `$feature_flag_called` in the same session.
- Secondary metric: `dashboard_primary_cta_click` where `context = recommendation`.
- Guardrails: `problem_solved`; `dashboard_recommendation_action` where `action = dismissed`; and the same event where `action = feedback` and `feedback` is one of `not_helpful`, `too_easy`, or `too_hard`.
- Run at least 14 days and through a complete weekly usage cycle. Record low-volume results as inconclusive rather than choosing a winner.

The client requests this flag together with `landing-hero-copy`. It evaluates only when an enabled recommendation CTA is rendered after consent; every missing, blocked, timed-out, false, or unknown response resolves to `control`. First paint uses a remembered arm or `control`; a newly assigned arm is stored for the next view instead of swapping the label mid-render.

## Landing hero experiment

Create a multivariate feature flag and experiment with key `landing-hero-copy` (the words live in `src/surfaces/marketing/home/heroCopy.ts`):

- `problem-first`: 50% — eyebrow "Coding interview prep that plans for forgetting", H1 "You know you've solved it. You can't remember how." This is the shipped default: every missing, blocked, timed-out, or unknown response resolves here, and so does every visitor without analytics consent.
- `category-first`: 50% — eyebrow "Keep forgetting problems you already solved?", H1 "A memory system for algorithm patterns, built for interview day."
- The CTA label ("Try the first room"), its destination (`/start#room`) and the proof line are held constant across arms: `index.html` can mirror only one `PRIMARY_CTA`.
- Primary metric: `onboarding_room_complete` after `screen_view` where `surface = landing` in the same session (guest first-room completion per landing view).
- Secondary metrics: `hero_cta_click` rate, broken down by `placement` (`hero` | `demo` | `final` | `pricing` | `toolkit` | `tracks`); `guest_to_account` and `sign_up` per landing view.
- Guardrail: `hero_demo_start` rate must not drop; `hero_demo_verdict` where `outcome = wrong` must not rise.
- Break down by `utm_campaign` / ad group only. Do not add URL or free-text breakdowns.
- Run at least 14 days and through a complete weekly usage cycle. At roughly 150 landing views a day two arms need 8–12 weeks to detect a 20% relative lift on a ~10% base; record low-volume results as inconclusive. If flat, keep `problem-first`.

The hero events use the same consent-gated `window.dataLayer` path as other product events. The GA4 typed-event tag forwards them; Google Ads has no conversion tag for demo views. The arm is decided once per page view: only visitors whose consent was already granted at mount are assigned, so a visitor who accepts the banner mid-view stays on `problem-first` for that view and is not exposed. First paint always shows words — a remembered arm if one exists, otherwise `problem-first`. `/flags` must not blank the headline; a newly assigned arm is stored for the next view instead of swapping this one.

Visitors who can open Jobs (the `jobs` flag plus Jobs access — `jobs_customers`, or an admin) see the two-sided Jobs + Prep hero (`JOBS_HERO_COPY`) instead of either arm. They are not eligible for `landing-hero-copy`, are never exposed, and their `hero_cta_click` events carry no `variant`; `placement = tracks` is the Prep card in the Jobs + Prep band. When `jobs_customers` turns on for everyone, the experiment only measures visitors whose Jobs access is still closed.

## Growth-loop events

`share_click`, `referral_claim`, `reminder_opt_in` and `quota_wall_view` are typed events on the same consent boundary as the rest of `src/lib/analytics/track.ts`, with closed parameters only (`surface`; `channel` on `share_click`; `signed_in` on `quota_wall_view`; the first-touch `campaign` on `referral_claim`). Break `share_click` down by `channel` and `surface` only.

GTM forwards these through the GA4 typed-event tag. Keep Google Ads conversions limited to explicitly reviewed funnel events.

## Saved product views

Create these saved insights in the same project:

1. `Learn activation`: funnel with first step `sign_up` or `guest_to_account`, then an action of `onboarding_room_complete` OR `first_run` (either activates a Free account since migration 281; Free runs are on a daily allowance), then `problem_solved`.
2. `Learn monetization`: funnel `paywall_view` → `checkout_start` → `purchase`, broken down by the approved `plan` property and, when present, `price_book` (`standard` | `access`). Do not break down by country or estimated FX.
3. `Learn acquisition`: funnel `hero_cta_click` → `onboarding_room_complete` → `sign_up` → `checkout_start` → `purchase`, broken down by the closed `campaign` property (`deadline_v1` | `shorts_v1` | `reddit_v1` | `outbound_v1` | `seo` | `email_drip`) and `plan` (`pro:week` | `pro:month` | `pro:year` on checkout and purchase). Do not break down by raw UTM, URL, or country.
4. `Learn read-tier locks`: insight on `lock_view`, broken down by `reason` (`sign-in` | `token` | `plan`). This is the opposite half of `paywall_view`: the visitor already reached a readable page and met a lock on it. Do not fold the two events into one count.
5. `Weekly learning retention`: weekly retention using the same `onboarding_room_complete` OR `first_run` action as the initial event and `problem_solved` as the return event.
6. `CTA click without activation`: replay playlist/cohort for sessions containing `dashboard_primary_cta_click` and no later `first_run` in that session.
7. `Daily run allowance`: insight on `run_quota_exhausted` by `origin`, beside `reminder_opt_in` by `surface` (`onboarding` | `learning_dashboard`); the allowance wall is the Free tier's paywall, so its view count next to `checkout_start` is the conversion the plan depends on.

Do not add URL, recommendation ID, item ID, free-text, email, or name breakdowns.

## Staging and release verification

- Production sets the all-or-none `VITE_POSTHOG_PROJECT_TOKEN`, `VITE_POSTHOG_HOST`, and `VITE_POSTHOG_ASSET_HOST` build variables. Rebuild after changing them; Vite embeds their values in the browser bundle. When filtering QA traffic against production analytics, filter by the event Host or internal test account flag.
- Before consent: no request to either configured PostHog origin and no PostHog cookie/local-storage entry.
- After consent: typed capture and scoped `/flags` requests arrive; existing GTM events still arrive independently.
- GTM: `lock_view` and `paywall_view` use the GA4 Custom Event tag. Its trigger matches the typed event names in `src/lib/analytics/track.ts` exactly, excluding `gtm.js` and arbitrary pushes. Confirm their `reason` parameter in Tag Assistant and GA4 DebugView; use only `sign-in`, `token`, or `plan` as breakdown values. The published tag must map all closed parameters through Data Layer Variables, and each push must clear parameters left over from the previous event.
- Replay: public, dashboard, gallery, plans, and map/catalog surfaces may record; protected routes stop recording and show blocked DOM. Confirm recommendation details, diagnostic and checkpoint answers, notes, profile/coaching panels, auth/account UI, checkout, and notifications are blocked, and that inputs, headers, bodies, console, canvas, and iframes are absent.
- Identity: signed-in events use the internal profile ID with only `plan` and `account_type`; guest, logout, account switch, consent withdrawal, and impersonation rotate or clear identity as appropriate.
- Layout: verify both CTA labels at desktop and 390px without changes to destination, `Start`, `Why?`, dismiss, feedback, or accessible naming.

## Erasure

An authorized operator handles a privacy request server-side by looking up the PostHog person whose distinct ID equals the Linear Learn internal profile ID, then deleting that person and associated recordings through PostHog's authenticated administrative API or UI. Administrative credentials stay in the operator environment and are never returned to the app or embedded in the frontend bundle.
