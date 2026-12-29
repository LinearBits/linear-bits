# Identity domain

`auth/` signs accounts in and out and `people/` reads one person across Learn, Jobs and the ERP
(see [its README](people/README.md)). This file records the
account rules every client (the web app and the native apps in `linear-mobile/apps/`) relies on.

## Package layout

`profile/` owns profiles, settings and account closure. `auth/` owns sign-in with its credential
store (`store*.go`: OAuth state, native OAuth codes, OTP, SIWE, external identities, password
resets). The vocabulary other domains share lives below them, in `internal/platform/identitykit`
(the `Profile` type, roles, console grants, the `Authenticator` interface) and
`internal/platform/aikit` (the AI provider catalogue and per-feature resolver). Plans, offers,
grants and meters are `internal/domains/commerce/entitlement`; the keys and read-side types other
domains check against are `internal/platform/entitlementkit`. A domain that needs more, such as the
admin console's anonymize, declares an interface that `internal/app` fills with the identity
implementation. Email delivery is `internal/platform/notificationemail`: the outbox, its scheduler
and worker, and the `PreferenceSource` hook a domain answers to keep its own opt-in for an event.
Learning review digests, progress summaries, product-update opt-ins and their unsubscribe routes are
`internal/domains/learning/reminders`, which queues through that outbox and is its
`PreferenceSource`.

## Native sign-in

The app calls the existing Pad API through the public Learn host. Shared wire types and the pure
inline lesson tokenizer are reused directly; browser components and Vite transport are not imported.
Native requests use the existing cookie session and the API's allowlisted Origin contract. Password
sign-in and account creation verify `/api/auth/me` before adopting an account. Revalidation aborts
pending requests but keeps the current account data through temporary failures; a confirmed account
change or session loss clears it and remounts detail screens after authentication settles. Failed
sign-in attempts recheck the cookie before changing the displayed account, and cancelling provider
sign-in leaves the current account in place. Native OAuth uses the system authentication browser, the
registered app scheme with the `/auth/callback` path, and S256 PKCE. The API and app configure the
same scheme. A short-lived, hashed,
single-use exchange code establishes a separate native cookie; the browser session is not copied or
replaced. Provider capability metadata gates this flow until the matching backend and migration are
deployed.

## Account lifecycle across clients

Account settings export the authenticated JSON response into private native cache and open the OS
share sheet; startup and session rotation remove cached exports. Account deletion requires the
learner's email and native confirmation, then clears the session only after server acknowledgement.
The erasure transaction revokes all sessions; after commit, the API clears its auth cache and the
current cookie. The API closes an account only from a session signed in within the last 10 minutes,
email accounts included; otherwise it answers 403 "sign in again", and Learn asks for the password
or a fresh OAuth, phone or wallet sign-in. Email activation consumes its one-time token and verifies
the matching profile in one transaction. Exports include the account ID, which Learn and native Pad
check before saving or sharing the file. Profile edits send the displayed account ID as
`expected_profile_id`; the API rejects a write if the cookie now belongs to another account. In
Learn, re-verifying a cookie for a different account or a new guest clears the previous signed-in
account's local learner data before adopting that identity, including on routes where learning sync
is unloaded. The immediate cleanup abandons queued local draft writes before clearing storage, so an
old write cannot restore the next account's draft. Session refreshes ignore responses made stale by
a newer identity. Guest work remains available for guest-to-account migration. When a guest request
carries a valid cookie session, the API returns that profile without issuing a new cookie,
preserving an account signed in from another tab. An `account suspended` refusal from the API clears
privileged local account state in Learn, native Pad, and Admin; other 403 responses do not trigger
that suspension cleanup. Successful account deletion removes that account's local code drafts for
the current API origin; native Pad clears the deleted account locally without waiting for another
session check. Password reset consumes a one-time token, revokes existing sessions, and finishes
signed out in Learn and native Pad. Existing email links keep their website destination because
universal-link hosting has not been changed. Reading saves require the API to echo the saved item.
Missing, malformed, HTML, or embedded lesson blocks cannot silently become completed readings.
Native app development does not enable the website's separately gated mobile/PWA route.
