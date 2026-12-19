---
name: telemetry-standards
description: Product analytics event naming, privacy, and consent rules for LinearBits (PostHog / GTM). Load before adding or editing AnalyticsEvent names or tracking calls.
---

# Telemetry Standards

## Event naming (new events)

Format: `[object]_[verb]` in `snake_case`, ending with an approved verb:

`opened`, `clicked`, `submitted`, `created`, `removed`, `updated`, `evaluated`,
`added`, `enabled`, `disabled`, `copied`, `exposed`, `failed`, `closed`,
`completed`, `applied`.

- `clicked` / `submitted` fire in the user gesture handler.
- Result verbs (`created`, `updated`, `removed`, `completed`, `failed`) fire only after the request resolves.
- Legacy pre-existing names stay frozen in `LEGACY_EVENT_ALLOWLIST` inside `web/src/lib/analytics/eventNaming.test.ts` — never add to it.

## Privacy & consent

- All product events route through `web/src/lib/analytics/track.ts` and drop immediately when analytics consent is denied (no buffering).
- Zero PII, free text, user-defined names, emails, tokens, or raw URLs in event properties.
- Add every new event to both `AnalyticsEvent` (`track.ts`) and `APPROVED_PRODUCT_EVENTS` (`posthogClient.ts`).
