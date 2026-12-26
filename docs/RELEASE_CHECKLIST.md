# Release checklist

This document covers source releases and hosted Learn releases.

## Source releases

The [license map](../LICENSE-MAP.md#combined-builds) covers BSL 1.1 application code, proprietary Canvas components, AGPL software, MIT packages and separately licensed materials. Verify rights to the actual revisions, content, artwork and third-party dependencies in the release. Preserve notices and include the required corresponding source. Packaging checks alone cannot establish distribution rights. Verify the Software licenses link, the bundled dependency notices in `web/dist/dependency-licenses.txt` and the combined notice in `web/dist/software-licenses.txt` against the final build.

Build the source release from the intended reviewed commit with its committed
`.gitattributes`. Use a new repository initialized from the reviewed export
to keep previous private history out of the release. The exporter
requires a complete set of nonempty license files. It also checks
that archive attributes preserve the required terms, migration, Go module
files and their parent directories.

```bash
make source-export
```

The command writes a local archive named for the current commit under
`.local/source-release/`. Commit the intended release files before exporting.
Working-tree edits and ignored local files are outside the archive.
The platform defaults migration (`platform/002_platform_defaults.sql`) seeds the
daily report disabled with no recipients, so fresh public installations start
with reports off.
Maintainer deployments use their existing migration checksum. Start the public
export on a fresh database and configure recipients and delivery in the admin
console.

**Verify combined-edition rights and private-overlay isolation.** This repository is source available under BUSL-1.1 with proprietary Canvas components; keep private overlays (`../linear-private`), credentials, hidden judge cases, and raw private development history out of public repositories and artifacts. Before any public distribution or release:

- [ ] Record the exact revision, archive digest, file scope, contribution rights, upstream notices and the first public BSL distribution date for this version. Keep [LICENSE](../LICENSE), [LICENSE-AGPL](../LICENSE-AGPL), [NOTICE](../NOTICE) and all package and content terms. Record the earlier of the stated Change Date and the fourth anniversary for follow-up.
- [ ] Review static imports, Go packages, embedded migrations, generated data, binaries and source maps. Exclude uncleared Canvas implementations, proprietary artwork, unreleased lessons and operations data from any public candidate. Confirm independent permission for combined works. Preserve applicable AGPL rights and all required source.
- [ ] Check a clean history and all intended refs, LFS objects, downloads and release attachments for private information. Smoke-test the candidate with cleared examples and verify the security reporting channel. Obtain explicit publication approval for the exact repository, revision, files and audience before changing visibility or uploading artifacts.

Review the exact extracted tree for credentials, personal data, private
infrastructure configuration, and distribution rights for bundled content and
third-party code. The export includes the complete authored curriculum,
artwork, and reference solutions.
Run `npm run check:oss-proof -- --source-export` from the extraction and record
the source commit and archive SHA-256 with the review.
The check also sweeps tests, docs, scripts, and Worker configuration for
maintainer-personal hosts and addresses, Cloudflare account IDs, and Railway
service origins.
Verify locally that the extracted curriculum and scene previews are present
and that the canonical seeds match the reviewed commit byte for byte. The `.gitattributes` rules
omit personal work files, private studio records, private book downloads, and
optional third-party inputs pending redistribution review. See
[Attributions](../ATTRIBUTIONS.md) for the company interview evidence and
agency PDF templates that are excluded. Confirm distribution rights for the
materials in the reviewed tree before uploading it.
Catalog media stored outside Git uses local fixtures in the contributor stack.
Smoke-test [the standalone contributor setup](DEVELOPMENT.md#standalone-contributor-setup)
from the extracted tree. After stopping that stack, build the production artifact
from the same extraction and run its browser, bundle, and backend checks.

```bash
make build
npm --prefix web run check:boot-smoke
npm --prefix web run check:bundle-budget
npm --prefix web run check:pwa-budget
npm --prefix web run check:pwa-offline
make backend-check
```

Hosted backend recovery stages its runtime inputs from the reviewed maintainer commit,
including private inputs needed by the hosted Studio.

The Memory Room source artwork lives in the sibling `../linear-memory-language` repository
and is not part of the export. For a GitHub import, run
`npm run source-export:prepare-repo` (or use `-- --dry-run` to check an extraction
and preview the batches). This verifies the source export and commits it to a new
history-free repository in batches under GitHub's 2 GiB push limit. Before pushing
the commits in order, record the final
public commit and run the contributor smoke test from a fresh clone of that
repository. Base future public contributions on this public history. See
[GitHub's instructions for splitting a large push](https://docs.github.com/en/get-started/using-git/troubleshooting-the-2-gb-push-limit).

For a modified AGPL program supporting remote interaction, prominently offer
all remote users free access to the corresponding source of the running version.
Set `VITE_SOURCE_CODE_URL` to the matching HTTPS revision or archive and check
the link as an ordinary user. Include required sibling sources, interface files,
build and installation scripts. Check [sections 5, 6 and 13](../LICENSE-AGPL) for
the actual delivery method, including browser bundles. The setting has no default.

For production configuration outside Railway, see [self-hosting](DEPLOYMENT.md#self-hosted-production).

## Hosted Learn release

For a customer-facing Learn release. Deploy mechanics are in
[DEPLOYMENT.md](DEPLOYMENT.md); this is the judgement that is not automated.

The deploy path itself only runs a typecheck and the affected unit tests. Every
box below is something you decide to do, not something a script will stop you
over — that keeps the upload path short. The one exception is the
production database: the backend deploy scripts refuse to ship a migration or
seed change without a restore point, and the API refuses to apply a migration
past `MIGRATIONS_APPROVED_THROUGH`.

## Before production

- [ ] `make check` passes on the exact commit being shipped for a normal release.
      For an urgent hotfix, run the affected focused checks and normal ship
      preflight; record that the full gate was skipped.
- [ ] `make db-check` passes (migration numbering/naming and required seeds check).
- [ ] A target database that the retired pre-unification tree migrated has been cut over
      per the [cutover runbook](DATABASE.md#cutover-runbook), with `verify.sql` all `PASS`;
      the backend refuses to migrate such a database in place.
- [ ] `make launch-state` is green, and the maintainer launch-state register is updated for every row it probed.
      A `skip` is recorded in the handoff, not read as a pass.
- [ ] The reviewed change is merged to `main` through a pull request. Use a clean checkout at that commit for the production upload.
- [ ] If Learn animation packages are in the cohort, `packages/anim-*` are
      committed here. `make app-stage-check` confirms the in-repo package
      manifests and lockfile source.
- [ ] If Pad media routes are in the cohort, the Pad backend is on the intended
      revision and its media configuration is present.
- [ ] Node is exactly `24.19.0` locally and in the shipping image.
- [ ] When runner attestation is authorized, run
      `npm --prefix web run check:runner-compat-attestation -- --explain`.
      Refresh with
      `npm --prefix web run check:runner-production-compat -- --write-attestation`
      only when it reports `must`. Never patch `inputDigest` by hand.
      Record a maintainer-directed deferral as a skipped release gate.
- [ ] Pinned runner versions still Go `1.16.2`, Java `15.0.2`, Python `3.12.0`,
      TypeScript `5.0.3`.
- [ ] Commit N is releasable only when its checkout already contains the runner
      attestation it was tested with — regenerating after the fact proves nothing
      about what shipped.
- [ ] If migrations or canonical seeds changed: `BACKUP_DATABASE_URL` uses
      the public Postgres TCP proxy and the live app's database name (or use the scoped
      Railway SSH path). `DEPLOY_DATABASE_BASE_REF` is the previously deployed SHA or is
      inferred from the current verified deployment. A pre-deploy snapshot and restore
      verification succeeded for this release, or a matching verified receipt is accepted
      before shipping `linearbits-app`.
      Fresh disposable-Postgres migrate/seed passes twice.
- [ ] Before applying the identity migration (`003_identity_and_access.sql`) to
      each existing database, `PLATFORM_ADMIN_EMAIL` matches one verified active
      owner and `scripts/release/check-platform-owner-preflight.sh`
      passes with the target's `DATABASE_PUBLIC_URL`, without exposing identities.
- [ ] `APP_ENCRYPTION_KEY` is set on every service that runs the ERP: 64 hex characters,
      and the same value its stored fields were encrypted with. An ERP or Jobs boot that
      fails now [stops the whole server](DEPLOYMENT.md#embedded-erp-on-the-pad-api), so
      check that `https://linearbits.com/api/erp/status` says `"mounted":true` before you
      deploy: `false` means the ERP is failing quietly today and would block the release.
      Jobs has no such address; the running release logs `jobs subsystem mounted in-process`.
- [ ] `OPS_ALERT_WEBHOOK_URL` and `BACKUP_S3_ENDPOINT`, where set, start with `https://`.
      Otherwise operator alerts are not sent and the backup job stops.
- [ ] Before the first release that includes migration `20261221024308` reaches an existing
      database, `scripts/release/check-hardening-rows.sh` passes with `DATABASE_URL` set to
      the target's `DATABASE_PUBLIC_URL`. Run it right before the release. It is read-only
      and prints counts, not contents. One row that breaks a new rule stops the migration,
      so fix it first.
- [ ] That release is planned outside shop hours. `20261221030100` blocks saving to sales,
      stock, purchasing, tax, customer and employee tables while it builds indexes; reading
      still works. It stops the release if busy tills keep those tables locked for about a
      minute.
- [ ] The production app is deployed with `make ship-image` (the Release image workflow's
      image for this commit, by digest), or with `make ship-prod`
      (`../linear-private/linear-bits/scripts/ship.sh app --env production`) until the
      [CI-built image](DEPLOYMENT.md#ci-built-release-image) is set up. Both validate the
      restore point and then set `MIGRATIONS_APPROVED_THROUGH` when needed. ML updates can
      use `make ship-ml-image` after building the approved ML artifact.

## Local release QA

Run integration QA on the topic branch before it merges to `main`. Use the
[isolated local audit](DEVELOPMENT.md#isolated-completion-audit) for provider
contracts and entitlement flows. Railway hosts the single `production`
environment.

For local entitlement QA, reuse the non-admin test profiles
`test19@linearbits.com` (Pro, active) and `test20@linearbits.com` (Free, no
subscription). They are local `is_test` accounts; the ignored `backend/.env`
holds their password under `SEED_TEST_USER_PASSWORD`. Keep the password in the
browser or local environment, never in a report. Confirm `/api/billing/me`
reports the expected tier and `is_admin: false` before using either account as
entitlement evidence; the platform admin and every admin are Pro by default and
bypass ordinary plan gates.
For isolated local auth tests that create throwaway users, use a local database
and disable outbound mail by clearing `RESEND_API_KEY`; otherwise an unverified
signup can return 403 before the Free entitlement check, and mail may be sent.

- [ ] Build and run the planned release revision against an isolated local
      database. Check that the app and API report ready and the canonical
      migrations and seeds are present.
- [ ] Catalog, code runner, realtime, animations, PWA/offline shell and deep
      links behave in the browser.
- [ ] Signed out, open an Easy problem and its Python reference solutions,
      lesson, Memory Room, Doodles, and Similarity. Confirm its Game Dojo and
      the Go, Java, and TypeScript solutions ask for Pro. Run supported
      browser-local code and confirm hosted verification requests sign-in.
- [ ] The local non-admin Free QA profile keeps browser-local notes, drafts,
      progress, and review preferences across a cold reload. Verify the daily
      hosted Run allowance, the upgrade prompt when it runs out or the learner
      submits for hosted judging, and one live Canvas board with one guest.
- [ ] The local non-admin Pro QA profile runs and submits with the shared
      hosted allowance. Confirm the separate debug allowance, idempotent
      retries, live board limits, and downgrade access to saved work.
- [ ] When reducing an existing subscription allowance, coordinate the pricing
      copy, subscriber notice, and effective date before the production cutover.
- [ ] The QA stack uses test accounts, isolated data, and non-live payment configuration.

## Production

- [ ] Deploy the promoted `main` commit (`make ship-prod`), and for a full-stack release
      use `make railway-deploy` (`../linear-private/linear-bits/scripts/ship.sh --only app,ml,worker --archive --env production`).
      The production server refuses a push-built image using its baked release source,
      even if a Railway start command removes the Git branch environment variable.
- [ ] If the backend failed to start with `pending migrations are not
      approved`, nothing was applied and the old release is still serving:
      take the restore point, then redeploy through a script.
- [ ] The server is live before anything that calls it. `linearbits-app` ships the server
      and the web app together; if you host the web app separately, deploy it second.
      Publish the Job Companion extension last, after `/readyz` reports the new release.
- [ ] Every service reached `SUCCESS` — a `SKIPPED` deployment never launched a
      container.
- [ ] `curl -s https://linearbits.com/readyz` reports the new release.
- [ ] Canonical host serves CSP and security headers; HTTP and the `www.` hosts
      redirect while preserving path and query.
- [ ] Smoke the paths the change actually touched.
- [ ] Note anything shipped with `--no-check`.

## Stripe source contract

The deploy script used to verify this automatically before every upload. It no
longer does — the check below is yours to run, and it is read-only.

The production webhook is `https://linearbits.com/api/billing/webhook` using API version `2025-08-27.basil` and exactly these events:

- `charge.dispute.created`
- `charge.refunded`
- `checkout.session.async_payment_failed`
- `checkout.session.async_payment_succeeded`
- `checkout.session.completed`
- `customer.subscription.created`
- `customer.subscription.deleted`
- `customer.subscription.updated`
- `invoice.payment_failed`

Validate the live endpoint read-only:

```bash
stripe webhook_endpoints retrieve "$STRIPE_WEBHOOK_ENDPOINT_ID" --live \
  | node scripts/check-stripe-webhook.mjs --stdin
```

Live checkout, webhook delivery/retry, portal, refund/dispute, and entitlement transitions are separate customer-flow evidence; source/configuration checks alone do not prove them.

## Handoff

Record the production `/readyz` release SHAs, commands run, exact pass/skip counts, migration/seed and snapshot evidence, public URLs checked, authenticated persistence result, and any unverified external flow. Never report a skipped gate as passing.

## After

- [ ] Watch Sentry and `/api/client-errors` for new signatures.
- [ ] Rollback plan is a known-good SHA you can redeploy as described in
      [Rollback](DEPLOYMENT.md#rollback), plus [RUNBOOK-DB-RESTORE.md](RUNBOOK-DB-RESTORE.md) if
      schema moved.
