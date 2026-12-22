# Running code from the Learning Studio

The Learn workspace has a dedicated **Run** node (`⌘⏎`). It combines the visible
solution with a generated hidden harness, passes the selected example or custom
JSON input into the solution function, and renders stdout/stderr in the node.

| Language           | Engine                                        | Config    |
| ------------------ | --------------------------------------------- | --------- |
| JavaScript         | In-browser sandboxed Web Worker, 5s timeout   | none      |
| Go                 | macOS local sandbox or Piston `POST /execute` | see below |
| Python / Java / TS | local or explicitly enabled Piston runtime    | see below |
| anything else      | Run button disabled with a tooltip            | —         |

The worker shim captures `console.log/info/debug` as stdout and
`console.warn/error` as stderr; uncaught errors surface as a non-zero exit.

A snippet can be someone else's code (a shared board card), so the worker starts
inside a hidden `sandbox="allow-scripts"` iframe (`lib/run/jsWorkerRunner.ts`).
Its origin is opaque: requests carry no session cookie and the app's IndexedDB,
caches and storage are unreachable. The shim also removes `fetch`, `XMLHttpRequest`,
`WebSocket`, `EventSource`, `importScripts`, nested workers, `BroadcastChannel`,
`indexedDB`, `caches` and `navigator.storage`/`locks` before the snippet runs. A
browser that cannot start a worker in an opaque origin falls back to a page-origin
worker with that lockdown only, and logs a console warning. The policy must keep
`worker-src blob:` and inline scripts allowed for the frame's bootstrap.

## Production: same-origin proxy → privileged Piston

The learning-hub image proxies browser runs through `/__runner/api/v2` to
whatever HTTPS host `CODE_RUNNER_URL` points at. JavaScript still runs in a
Web Worker and does not need Piston.

Set `CODE_RUNNER_DISABLED=true` on the hub and API to run without remote judging.
The trusted judge, remote execute, and run-token endpoints report unavailable,
and the hub readiness probe accepts that choice. Leave the switch unset to
require the runner configuration for production readiness.

**Recommended:** Linode/Akamai VPS with privileged Docker
([Cloud Manager](https://cloud.linode.com/linodes)):

```sh
export LINODE_TOKEN=…   # https://cloud.linode.com/profile/tokens
make piston-linode-deploy
```

That creates a small Linode, runs privileged Piston behind Caddy HTTPS, installs
Go/Python/Java/TS runtimes, and sets `CODE_RUNNER_URL`,
`CODE_RUNNER_AUTH_TOKEN` on the app and the same generated
`RUNNER_SESSION_SECRET` on both the API and app. Deploy the reviewed
backend and web cohort via `make ship-prod` (`PISTON_RAILWAY_ENVIRONMENT=production` is the default). See
[linear-services/piston/README.md](../linear-services/piston/README.md).

Piston runs on a separate host that supports privileged Docker.

### Runner keys for a fresh deployment

```sh
mkdir -p .local
node scripts/release/generate-runner-keys.mjs .local/runner-keys
```

Apply `pad-api.env` to the API and `learn-hub.env` to the Learn server as runtime
environment variables. Each file contains its own Ed25519 signing seed, the
peer's public verification key, and their shared run-metering secret. The
generator creates a new private directory and refuses to overwrite an existing
one. Configure the runner URL and its separate gateway token on the Learn
server using the deployment steps below. Check `/__runner/status` and
`/readyz` after starting the services.

The proxy accepts Go, Python, Java, and TypeScript (the aliases `golang`, `py`,
`python3`, and `ts` resolve to them) and enforces a 64 KiB source limit, 16 KiB
stdin limit, 8 second compile limit, 3 second run limit, 512 MiB compile memory,
128 MiB run memory, 256 KiB response limit, 15 second upstream deadline, a
concurrency cap sized to the sandbox host, a per-client-IP rate limit (15 requests / 60s by
default), and a service-wide ceiling (120 requests / 60s by default).
Client-supplied limits, file names, versions, and arguments are discarded:
every request names the exact pinned runtime from
`linear-services/piston/runtime-versions.env` (Go 1.16.2, Java 15.0.2,
Python 3.12.0, TypeScript 5.0.3), so a sandbox with another version installed
fails the run instead of silently compiling with it. Set
`CODE_RUNNER_PIN_RUNTIME_VERSIONS=false` only while migrating a sandbox.
The cap is `CODE_RUNNER_VCPUS` (the Piston host's vCPU count, default 2);
`CODE_RUNNER_MAX_CONCURRENT` (1–32) overrides it. A run that finds every slot
busy waits in a FIFO queue for up to `CODE_RUNNER_QUEUE_WAIT_MS` (default
3000) before a 429.
Same-origin plus the rate limits always apply; override them with
`CODE_RUNNER_RATE_LIMIT_MAX`, `CODE_RUNNER_RATE_LIMIT_GLOBAL_MAX`, and
`CODE_RUNNER_RATE_LIMIT_WINDOW_MS` if needed. The per-client limit keys on the
visitor address, which needs `TRUST_PROXY_HEADERS` behind a reverse proxy.

Every execute carries a single-use run token in `X-Run-Token`: `exp.nonce.hmac`,
signed with `RUNNER_SESSION_SECRET` and valid for 5 minutes. The token comes
from the pad API, not from this server. The SPA calls
`POST /api/learning/run-token` with its session; the API mints for signed-in
accounts within their daily `sandbox_runs` allowance. The hosted site gives Pro
100 runs per UTC day and Free a 3-run daily taste (seeded by
`009_platform_defaults_and_cms.sql`; retune it in Billing Catalog → Usage
limits). The API returns 401 for guests, 402 `pro_required` for a plan with no
allowance, and 402 `usage_limit_reached` when an allowance is spent. Browser-local JavaScript has no account or quota
requirement. Browser-local JavaScript debug traces also stay in the worker, but
every debug trace, hosted or local, needs the Pro `debug_trace` entitlement.
Learners can copy code to a local editor and toolchain. The proxy rejects an
execute without a valid token, and answers 409 for one whose nonce was already
spent. So the API needs the same `RUNNER_SESSION_SECRET` as the proxy; without
it the route answers 503. Once `CODE_RUNNER_URL` is set, the proxy and `/readyz`
fail closed unless both `CODE_RUNNER_AUTH_TOKEN` and `RUNNER_SESSION_SECRET` are
present.

Verified submissions are explicit in Run Studio and the mobile editor. They
use the same `sandbox_runs` allowance as an example or suite run. The trusted
challenge and sample execution use distinct charge keys, so retrying one does
not charge the other or grant a new execution. Run All batches hosted examples
into a single sandbox job. The catalog publishes the initial problem revision as
`1.0.0`, while the older certified bundle labels that same revision `1`. The
judge accepts this pair, and the API records the result against `1.0.0`. Later
revisions require matching certification. Server-backed debug traces use the
separate `debug_traces` allowance. The hosted execute and judge handlers share the hub's
concurrency gate. Proxy execution reservations and replay protection are
process-local, so the proxy refuses any run token minted before the process
booted: a restart cannot reopen a spent token's 5-minute window. This assumes
one Learn replica; a second replica would accept each token once more, so
scaling out needs shared single-use token tracking first.

The API also reserves capacity against `CODE_RUN_DAILY_PER_USER_MAX` (default 500)
and `CODE_RUN_DAILY_GLOBAL_MAX` (default 5000) before spending the run allowance.
An exhausted ceiling returns 429; an accounting failure returns a retryable 503
without minting a token or spending the allowance. Refused requests and metered
nonce retries release their reserved capacity. Setting a limit to zero disables
that limit.

The proxy's own `POST /__runner/token` answers `410 Gone` unless
`RUNNER_LOCAL_TOKEN_MINT=true`. That switch exists for a local runner with no API
in front of it. The proxy has no session, so with it on the route hands out free,
unmetered tokens to anyone who can load the page: never set it on a deployed
service.

Production deployment requires:

1. Run `linear-services/piston/Dockerfile` on a host that permits
   `docker run --privileged`, expose it through HTTPS, and restrict access to
   the learning-hub service where possible.
2. Install and verify the exact Go 1.16.2, Java 15.0.2, Python 3.12.0, and
   TypeScript 5.0.3 contract:

   ```sh
   ./linear-services/piston/scripts/install-runtimes.sh https://runner.example.com
   ```

3. Set this runtime variable on the Learn server:

   ```sh
   CODE_RUNNER_URL=https://runner.example.com/api/v2
   ```

4. Set `CODE_RUNNER_AUTH_TOKEN` to the runner gateway token. Use the same
   generated `RUNNER_SESSION_SECRET` on the API and Learn server for each
   deployment. Set `CODE_RUNNER_VCPUS` to the Piston host's vCPU count;
   `CODE_RUNNER_MAX_CONCURRENT` (1–32) overrides the derived cap.
5. Keep `RUNNER_REQUIRE_SAME_ORIGIN=true`. The proxy rejects requests whose
   browser `Origin` does not match the request `Host` (and
   `Sec-Fetch-Site` must be `same-origin` when present). Behind Cloudflare the
   Node `Host` is often `*.up.railway.app` while the browser Origin stays on the
   custom domain — set `RUNNER_ALLOWED_ORIGINS=https://linearbits.com`
   (or rely on runtime `VITE_PUBLIC_APP_URL`, which the hub also allowlists).

When `CODE_RUNNER_URL` is missing, invalid, insecure, unreachable, or slow, the
learner gets an explicit runner error; requests never fall back to a public
third-party endpoint. Production also serves `GET /__runner/status`
(`configured: true|false`), and both it and `/readyz` return 503 when any
required runner key is missing. The SPA probes status once per page and withholds
Run for Go/Python/Java/TypeScript when the answer is `configured: false`. A
missing route from unsupported hosting, preview, or an external
`VITE_PISTON_URL` is treated as no evidence — the build-time gate stays in
charge. JavaScript still runs in a Worker either way.

`/readyz` also reports `runner.sandbox`: the hub asks the sandbox for
`GET /api/v2/runtimes` with the gateway bearer (cached 30 s when healthy, 5 s
otherwise) and lists any pinned runtime it lacks. It is reported, not gated, so
a sandbox outage cannot roll back an app deploy; `scripts/qa/learn-doctor.mjs`
fails on it. Start Piston with `PISTON_OUTPUT_MAX_SIZE=262144` (the deploy
script does): its default 1024-character stream cap cuts every judge suite.

### Trusted judge: the hidden suite

Submit is judged on the public samples plus a hidden suite that never enters
this repository. The corpus lives in the private checkout at
`$LINEARBITS_PRIVATE_ROOT/linear-bits/judge/hidden-cases.json` (default
`../linear-private`; `LINEARBITS_JUDGE_CORPUS` names the file directly). It
holds, per problem, random inputs inside the constraints the samples share,
edge families (smallest, duplicates, extremes, negatives where the domain has
them) and a large-n complexity case. Every expected answer is computed from the
reference solutions: Go and Python must agree with each other and with every
other runnable variant, and Java is certified later by the exact gate.

```sh
npm --prefix web run generate-hidden-cases            # keep the seed, add missing problems
npm --prefix web run generate-hidden-cases -- --only <plugin-id>
npm --prefix web run generate-hidden-cases -- --reseed # new secret seed, new cases
npm --prefix web run build:judge                      # public bundle + hidden bundle
```

`build:judge` writes the public bundle (samples plus the SHA-256 pin of the hidden
set, committed). With the private corpus available, it also generates
`judge-hidden.json` in the local `private/` directory under `web/server/judge`.
That file is ignored by Git and is absent from a fresh checkout.
The judge loads the hidden bundle from that path or `JUDGE_HIDDEN_BUNDLE_PATH`
and only when its digest matches the pin. Without the corpus (OSS clones, CI)
`build:judge` keeps the committed pin, Run still works on the public samples,
and the judge answers 503 `judge-hidden-unavailable` to every Submit. Run Studio
asks `GET /__runner/judge/v1?problem_id=…` before minting a challenge, so an
unavailable judge says so without spending a run.

Release images get the corpus from the build context: staging copies it to
`.release-private/judge/hidden-cases.json` and the image build runs with
`LINEARBITS_REQUIRE_JUDGE_HIDDEN=true`, which fails the build when it is absent
or does not load. The image then carries the hidden bundle, so it must stay in a
private registry.

Judge outcomes:

| Piston result | Judge answer |
| --- | --- |
| compile non-zero | 422 `compile-error` |
| run `TO` | 422 `run-timeout` |
| run non-zero, crash frame | 422 `runtime-error` |
| wrong output | 422 `wrong-answer` |
| `OL`/`EL`, response over the read cap | 503 `runner-output-limit` |
| `SG` + `SIGKILL` (memory) | 503 `runner-resource-limit` |
| `XX`, missing stage, compile fault | 503 `runner-internal-error` / `runner-compile-*` |

A 422 body carries the verdict `error.code` and `passed`/`total`, which Run
Studio shows; the message is never read. A 503 is retryable, is never cached
as a verdict for that challenge, and must not charge the run (the API refunds
it). Capacity: `JUDGE_MAX_CONCURRENT` (default: the sandbox cap) suites run at
once; up to `JUDGE_QUEUE_MAX` (24) more wait in FIFO order for
`JUDGE_QUEUE_WAIT_MS` (20000) before 429 `judge-busy`.

Challenges bind the source: the API signs `source_sha256` from the client's
hash, the judge answers 409 `challenge-source-mismatch` for any other source,
and a replay after a restart or on another replica can only re-judge the same
code. `JUDGE_REQUIRE_SOURCE_BOUND_CHALLENGE=true` refuses unbound challenges;
turn it on once every client sends `sourceSha256`.

The API side of the same contract:

- `POST /api/learning/run-challenges` takes an optional `sourceSha256` (64
  lowercase hex, the SHA-256 of the UTF-8 source; anything else is 400) and
  signs it into the challenge as `source_sha256`. A retry of the same `nonce`
  must name the same source (or none, if the first had none): otherwise 409.
- It issues challenges only for the problem's current content version,
  compared like the judge (`1`, `1.0` and `1.0.0` are one version). Any other
  version is 409 `{code: "content-version-stale", currentVersion}`, answered
  before the submit is charged.
- `POST /api/learning/run-challenges/release` `{nonce, code, retryAfterSeconds?}`
  refunds a submit the judge refused before judging it: `code` is the judge's
  `runner-*`, `judge-hidden-unavailable`, `judge-support-unavailable`,
  `judge-busy` or `content-version-uncertified`. The `submit:<nonce>` charge is
  refunded once, the challenge can no longer be re-issued (409) or redeemed
  (409), and a `judge-busy` `retryAfterSeconds` comes back as `Retry-After`.
  The answer is `{released, refunded, reason?, retryAfterSeconds?, quota}`;
  `reason: "daily-limit"` after 5 releases in 24 hours (the judge's refusal
  reaches the API only as the client's report, so the cap bounds a false one).
- `POST /api/learning/verify-run-v2` answers `assisted: true` when the learner
  viewed the reference solution before the challenge was issued (see below).

The web client (`web/src/platform/api/trustedRunApi.ts`, driven by Run
Studio's `useTrustedRunVerification.ts`) sends `sourceSha256` on every
challenge. On one of the releasable judge codes it calls the release route
with the submission nonce and the judge's Retry-After, then tells the learner
the submit was not charged, or with `daily-limit` that it was; a released
challenge is dropped so the next Submit mints a new one. A
`content-version-stale` issuance reloads the problem payload and the catalog
row and asks the learner to submit again. An `assisted` pass still completes
the item, and the verified message says it does not count toward
certifications.

A repeated request for a judged challenge re-signs a fresh receipt within the
challenge's life. Every accepted receipt names `judge_bundle_sha256`, the hidden
bundle the verdict was computed with.

The exact certification gate runs locally. To check the judge path itself on a
staging Piston (pinned versions, output cap, memory limits), run
`RUNNER_CERTIFY_PISTON_URL=https://piston.staging.example/api/v2 RUNNER_CERTIFY_PISTON_TOKEN=… npm --prefix web run check:runner-production-compat -- --piston`.
It judges every certified suite through the production executor, writes a
report, and never writes the attestation.

## Local development

Prefer the same Linode Piston production uses. After `make piston-linode-deploy`,
the protected `.local/piston-linode/state.env` is the local server-side source
for `CODE_RUNNER_URL`, `CODE_RUNNER_AUTH_TOKEN`, and a separate local
`RUNNER_SESSION_SECRET`. Keep that file mode `0600`; never print or commit its
values. The Railway session secret is never persisted there. In
`web/.env.local`, configure only the public route and language list:

```sh
VITE_PISTON_URL=/__runner/api/v2
VITE_PISTON_LANGUAGES=go,python,java,typescript
```

Vite loads the protected runner state and mounts the same three server routes
as `productionServer.mjs`: `GET /__runner/status`,
`POST /__runner/token`, and authenticated execution below
`/__runner/api/v2`. As in production, the SPA gets its run token from the pad
API (`POST /api/learning/run-token`), so run the local API with the same
`RUNNER_SESSION_SECRET`; the `/__runner/token` route answers `410 Gone` unless
you set `RUNNER_LOCAL_TOKEN_MINT=true` for a runner with no API in front of it.
Both secrets stay server-side. `make learn-doctor` verifies status and token
minting through the API without revealing either value. Do **not** set
`VITE_LOCAL_CODE_RUNNER` when using this path.

### Optional: macOS sandbox (no Piston)

```sh
VITE_LOCAL_CODE_RUNNER=true
VITE_PISTON_URL=/__runner/api/v2
```

Loopback-only `sandbox-exec` with local Go/Python/Java/TypeScript toolchains.
Vite serves `GET /__runner/status` for this mode and returns 503 when macOS
`sandbox-exec` is unavailable.

### Optional: local Docker Piston

Start the offline runner with `docker compose up -d piston` or `make piston-up`.
Keep its raw API bound to `127.0.0.1`. For a Learn server on another host, use
the authenticated HTTPS gateway described in the
[self-hosting guide](../linear-services/piston/README.md#self-hosting-elsewhere).

See also [DEPLOYMENT.md](DEPLOYMENT.md) for the Railway boundary and release flow.

## Generated harnesses

Most problem solutions are algorithm fragments. The Run node detects the target
function/method, maps testcase fields to its parameters, generates the language
entrypoint, and keeps that code hidden behind the **Harness** button. Learners
edit only the solution and testcase JSON.

When new judge cases make specific problems eligible for certification, run
`--discovery` on the pinned toolchains with one `--only-problem <id>` for each
new problem, then pass its report to
`scripts/runnerVariantSupportGeneration.mts --from-report` with the same IDs.
This focused bootstrap requires every selected variant to pass and preserves
previously certified rows. It is provisional: the full exact
`--write-attestation` gate still executes every certified problem and snippet
before release. For changes to existing certified problems, use full discovery
so its report covers the complete variant and snippet inventory. Run
`check:runner-compat-attestation -- --explain`
before the exact `--write-attestation` gate.

**Edit & Run** (lesson snippets, type-along, sample-code panels) opens the
snippet in Scratch (see [Scratch](#scratch)), which uses the same builders via
`prepareSnippetRun`:

- Go without `func main` / Java without `static void main` → harness wraps the
  helper and treats the scratch's input as JSON arguments
  (e.g. `{"numbers":[2,7,11,15],"target":9}`).
- Complete programs that already define an entrypoint run verbatim; their input
  stays raw stdin.

### Authoring a runnable lesson snippet

A lesson code block is default-denied until it is both marked and certified.

Mark it by giving the block an explicit `id` and a `run` object
(`web/src/content/lessons/types.ts`). `run.stdin` seeds the snippet
scratch's **Sample** row and its own input — a JSON argument object for a
harnessed fragment, raw stdin for a complete program. `run.expectedStdout` is compared after CR and one trailing
newline are normalized; for a harnessed fragment it is the harness's JSON
rendering of the return value, not a `fmt.Println` line. `run.challenge` is the
"Try this" prompt. The `id` is optional in the type but required in practice:
the certified key is `lesson-<lesson id>-<block id>` and falls back to the
block's array index without one, so inserting a paragraph above the snippet
would silently invalidate the row.

Then certify it on the pinned toolchains and write the support table:

```sh
PRODUCTION_COMPAT_REPORT_PATH=/tmp/snippets.json \
  npm --prefix web run check:runner-production-compat -- --snippet-discovery
cd web && npm exec -- vite-node \
  scripts/runnerVariantSupportGeneration.mts --snippets-from-report /tmp/snippets.json
```

Discovery covers snippet tasks only, so it is cheap next to the full gate. The
bootstrap writes only proven passers into `RUNNER_SNIPPET_SUPPORT`, and
`--write-attestation` cannot add rows on its own — it refreshes the rows that
already exist, so it has to run after the bootstrap to seal the plan digest.
Marking a block also changes the lesson body, so regenerate the content seed
with `npm --prefix web run export-content-sql`.

**The report must be clean before you bootstrap.** Because the bootstrap writes
only the passers, every certified row the report does not prove is deleted and
that lesson loses Edit & Run. The bootstrap therefore refuses an unclean report
rather than trusting it:

- A `Timed out after <n>ms` row, or any nonzero `infrastructureTimeoutCount`, is
  machine load rather than a verdict — the same trivial snippet passes on an
  idle machine — so the bootstrap always refuses, and no flag overrides that.
  Rerun discovery with no other heavy work running.
- Any other lost row (a real compile/run failure, or a certified id the report
  never ran) aborts with every id it would delete enumerated. Rerun discovery to
  confirm the failure is real, then re-run the bootstrap with
  `--allow-revocation` to accept the loss; it prints the revoked ids again as it
  writes. Use it when a block was legitimately unmarked or deleted, never to get
  past a flaky run.

## Scratch

Scratch (`/learn/scratch` and the Quick Scratch drawer, ⌘⇧S) is the only place
outside the Run page that edits and runs code. Every code scratch — a lesson
snippet, a problem's scratch, a blank tab — runs through the lesson run session
(`useLessonRunSession` + `useCodeRunner`), so it shares one executor with what
the retired Edit & Run dialog did: `prepareSnippetRun`, stdin, expected-stdout
checks, history, restore points, debug traces behind `debug_trace`, Stop, and
auto-run only for languages that never charge the sandbox.

- **Languages** come from the runner (`useRunnableLang` / `runEngineFor`),
  Java included. A language with no engine here keeps Run disabled with the
  studio's reason. TypeScript is a sandbox language: there is no
  strip-to-JavaScript fallback that could run it without the wallet.
- **Wallet.** A sandbox run shows its price on Run, asks
  `meter.allowRun('code_run' | 'debug_trace', lang)` first, and answers an empty
  wallet with the same notice as the studio. Browser JavaScript is never priced.
- **Lesson snippets.** Edit & Run creates or focuses the one scratch keyed by
  the snippet's certification key and language (`snippet:<itemId>:<lang>`) and
  binds the lesson, block, catalog gate item, and problem when they exist. It
  seeds from the authored source and `run.stdin`; a draft the dialog saved under
  `RUN_DRAFT` for the same authored source is adopted once and removed. Reset
  returns to the authored code. Uncertified snippets still only offer the Run
  page. Phones get a compact control when the snippet is certified and its gate
  is open.
- **Gate.** The practice gate asks about `gateItemId` (or a real catalog id),
  never the prefixed snippet key; a locked item shows the existing lock and its
  scratch cannot run.
- **Console.** The bottom of a code scratch is the Run page's instrument
  (`RunCaseConsole.tsx`): case rows, the selected case as input · expected ·
  output, and one quiet state line. Rows are the lesson's Sample (compared with
  `run.expectedStdout`), imported examples, a problem's published examples, and
  "Your input". A problem example runs through the Run studio's
  `buildRunnableProgram`; Scratch never grades it, never loads held-out cases,
  and links to the Run page for the full suite. A withheld sample keeps its input
  and not its expected result.
- **Import.** The import modal detects the language, a canonical problem, and
  test cases. The fragment is imported as written; detected cases become example
  rows. There is no generated harness.

## Run stage layout

The stage is a workbench of panes split by hairlines
(`web/src/surfaces/learning/panels/problem/run-studio/`, styles in
`web/src/styles/typealong/run-workbench.css` and `run-console.css`):

- **Problem column** (`RunProblemInfo.tsx`): title, chips, ask, bounds and
  examples, with Tags and Save on its header. It is the workspace's first child,
  folds to a slim rail (`⌘B`), and hides in focus mode and during a live mock
  assessment.
- **Bar** (`RunStudioToolbar.tsx`), at the head of the code column: the language
  or solution-method select, then the timer and code actions
  (`RunBarTools.tsx`), then the launch group. The launch group holds `Run`,
  `All N`, `Submit` when verified grading is available, and the dropdown
  (`RunMenuButton.tsx`, portalled `role="menu"`). The four workspaces (**Code**,
  **Debug**, **Guided typing**, **Assemble puzzle** with its three drills) and the
  draft actions live in the dropdown, because they are chosen once a session. The
  bar carries no verdict: that lives on the console. Exit focus stays on this bar
  because the console is hidden in focus mode.
- **Tool rail** (`RunToolRail.tsx`), down the editor's trailing edge: the reference
  peek, the study tools (`RunStudyRail.tsx`: outline, insight, run history,
  submissions, notes, scratchpad) and the editor settings (`RunEditorTools.tsx`).
- **Console** (`RunIoSection.tsx`), under the editor or beside it. Its head holds
  the Testcases toggle, one tab per case, Add, the verdict, and the placement,
  expand and fold controls. Every tab names its kind (Example, Check, Held out,
  Your input) and its status in words for assistive tech. Below are the JSON input
  (`RunInputPane.tsx`) and Result / Debug / Coach (`RunInspectorTabs.tsx`).
  Folding it (`⌘J`) keeps the head, with the verdict beside the toggle, so the
  console can always be brought back. It must stay immediately after the code
  column with `aria-label="Testcase runner"`; `RunStudioBody.test.tsx` pins that.
- **Status bar** (`RunStudioFooter.tsx`): where the draft is kept, caret position,
  indent, Vim, the command palette and the next-stage control. The verdict joins
  it in focus mode, when the console is away.

Result (`RunResultsPane.tsx`) leads with the selected case as input · expected or
worked outcome · your output, with the diff on a mismatch, then one state line per
outcome (running, stopped, compile error, runtime error, wrong answer, checks
unavailable; an ungraded run is never green). Predicate-only checks report
returned output, without claiming a correct answer or a passed case. A suite reads
as a passed / failed / not-run score when its cases can verify answers; a
shape-only suite reports returned / failed / not-run instead. Its rows select
their cases; a held-out row says it is held out and never prints its input or
expected value.

**Layout.** `runWorkspaceLayout.ts` keeps the divider positions, the console's
placement and whether it is open, on this device only. `RunSplitHandle.tsx` is a
focusable `role="separator"`: drag it, or use the arrow keys. The panes stack in
one scrolling column (problem, editor, console) on phones and tablets, and
wherever the studio leaves the stage about 920px or less.

**Commands.** `RunCommandCenter.tsx` lists every action on the page and
`RunCommandPalette.tsx` searches it, opened with `⌘⇧P` or `F1`. A command the
viewer's plan holds wears the Pro lock and opens the same prompt as its button.
Give a new Run control an entry there too.

**Your own testcases.** Add keeps the current input as a named case, up to 12 per
problem (`useRunSavedCases.ts`), with an optional expected output that a run is
compared against. They live in this browser under `run-cases:{itemId}`, are
cleared with the other Run records at sign-out, and are never graded: they do not
join `All N` or `Submit`, and a match is not completion evidence. A kept case
borrows the Custom input's buffer, which each solution method keeps separately, so
the Custom text is set aside per method (`scratch`) and handed back afterwards.

**Errors in the editor.** `runDiagnostics.ts` reads the runner's raw output, maps
it to editor lines, and `CodeMirrorEditor` prints each message at the end of its
line (`lineMessages`). It covers compiler errors in Go, Java, Python and
TypeScript, and crashes in Go, Java and Python. A crash inside a library or the
generated harness is pinned to the learner's own line that led there, or dropped.
The messages clear on the next edit or run.

The animation variant switcher occupies its own Studio strip so it cannot cover
book or Run controls. An active plan uses a right dock only when the workspace is
wide enough; otherwise its button opens a sheet and the Studio reserves room for
the collapsed button.

Persisted Run history is scoped to the account ID; guest and Free runs stay
transient. Do not adopt old unscoped local history because its owner is unknown.
A Pro account that saves to the account also syncs each history ring through
`/api/learning/run-history` (`store/persistence/syncedRecords.ts`), keyed without
the account segment so every browser maps it to its own signed-in key.
The Submissions panel keeps current-page runs visible beside account history.
Pro runs share an ID with their saved submission so the panel can replace the
local copy when the write appears; Free runs are never labelled as synced.
Shape-only suites stay in local Run history, without an accepted verdict or a
server submission. The history and Submissions views call older shape-only
accepted rows ungraded when the current cases reveal that they could not
verify a solve. These checks never trigger completion or an assessment pass.
Solution Review opens on the source from the accepted suite. Re-reading in Run Studio uses its
current editor buffer. Reflect reads the most recent saved Run Studio draft, including drafts saved
under the current recall keys. Only the source seen by the suite suppresses the full-test reminder.

Community acceptance counts and runtime comparisons use learner-reported
submissions from accounts with a recorded pass on that problem. The rollup
counts at most the first 100 submissions per learner and problem, across
languages; the runtime comparison uses the same cap and whole-suite wall time,
which includes compile and network delay. These figures describe community
runs and do not establish a verified solve or credential.

A signed-in learner reads a problem's reference solutions through
`GET /api/content/problems/{id}/solutions`, which records the first view on the
learner's progress before it answers (and answers 503 when it cannot record it).
A verified pass on a run challenge issued after that view is **assisted**: it
still marks the problem solved and counts toward course completion, but it is
not an attested solve, so it does not count toward certifications and cannot
mint a problem credential; a course credential lists it under `assistedItems`.
An unassisted pass of the same content version is never replaced by a later
assisted one.

The assemble drills (`RunPuzzleStage.tsx`) mount in the **code column**, never the
console. One strip switches Blocks · Rush, Fill blanks, and Structure. Each
drill is two columns once the puzzle pane is wider than 40rem — Blocks beside
Rush, the blank skeleton beside its tray, and the structure solution beside its
tray — and stacks below that. Each column scales its pieces down until the whole
set fits, and scrolls only if that would drop the type below a readable floor.
The console stays a strip under the boards. The
puzzle workspace is deep-linkable as
`?tab=run&drill=puzzle`, and is offered only when
`useCodeStudioPhase().hasReassemble` says the source can be cut into pieces.

## After an accepted suite

A solve (an accepted suite, or a trusted Submit) opens a compact **Go further**
bar at the top of `run-studio/RunResultsPane.tsx`. Each button opens the same
side sheet (`run-studio/RunStudioSheet.tsx`) on its own tab, so the results
pane stays one screen tall. `PostSolveProvider` (`run-studio/PostSolveTools.tsx`)
holds the sheet and the solve at the Run Studio body. Results survive closing
the sheet, switching console tabs, collapsing the drawer, and focus mode. The
solve is latched on a rising edge (a suite that just passed, a Submit that just
verified) for one problem and language. An edit toward a twist retires the
suite but not the tools. A language switch never files the old code under the
new language. Run Studio's shortcuts ignore keys inside the sheet, and the
backdrop closes on a click on itself, not on press.

Every tool runs through `run-studio/hostedLab.ts`, which `RunStudioBody`
provides with the Run button's own pre-flight (`meter.allowRun`), charge, and
denial seams. A tool builds its program first and asks the meter only for a
program that will run. Browser-local JavaScript stays free.

- **Interviewer follow-ups** (`run-studio/InterviewFollowUps.tsx`, content in
  `web/src/content/followUps/`, loaded on demand) list 2–3 twists.
  Questions, nudges and answers are public. A twist that keeps the function's
  name and inputs carries check cases. *Check my twist* builds the editor
  buffer into one suite program and grades it with `runnerCaseOutputMatches`;
  that is one hosted run. Empty results accept Go's `null` nil slice.
  `followUps.test.ts` proves every expected value against a reference
  implementation.
- **Performance lab** (`run-studio/PerformanceLab.tsx`, library
  `web/src/lib/run/perfLab/`) adds a guarded prologue to the entry
  function. On the first call it times the function on inputs grown from the
  largest visible example, doubling n up to 2^20 within about 1.2 s. It prints
  marker lines tagged with a per-build token, then lets the real call continue,
  so the example's output is unchanged. `fitGrowth` picks the growth class with
  the steadiest log(time / f(n)). Only a confident fit is compared with the
  published bound; a nanosecond-flat read says it is too fast to tell. It
  supports Java, Python, JavaScript and TypeScript entry functions over arrays,
  lists, strings and grids. Linked lists, trees, class APIs, custom types and
  inputs tied to a fixed node count bail with a reason. One measurement is one
  hosted run. The perfLab files sit outside the runner attestation's hashed
  closure.
- **Review my solution** shows the free rule-based checklist and the
  **Interviewer review** (`run-studio/AiSolutionReview.tsx`). The review sends
  the solved source to `POST /api/learning/ai` in `solution_review` mode, the
  only mode that accepts `code`. The cap is 5,600 UTF-8 bytes; longer code is
  refused, never cut. The code reaches the model as the untrusted
  `learner_solution` source inside fence lines whose token is a hash of the
  code, so the code cannot close the fence and a repeat review can hit the
  owner's reply cache. It is never echoed back. The client waits up to 30 s
  for a review. Fenced or code-shaped lines in a reply are withheld as
  leakage; phrases like "your full solution" are allowed in this mode. A reply
  spends one `ai_requests`, so Free (zero) sees a Pro lock. *Review again*
  forces a fresh reply. The control follows the `ai_coach` and
  `ai_coach_customers` release flags, both on by default.

### Auto-format

Run Studio formats code by default (`editorPrefs.autoFormat`, the
**Auto-format** switch in the editor tools), via `lib/editor/autoFormat.ts`.
It formats after a paste and when an edited editor loses focus, so a mouse Run
sees tidy code. The caret stays on the same code character. A keyboard run
(⌘↵) drops the pending format (`settleAutoFormat`), so a later click cannot
retire the result. Automatic formatting skips any document it cannot format
safely: multi-line, raw, or template strings, JS/TS regex literals, or any
change inside a string or comment. The Format button still formats on request.

## Debug mode (step tracing)

The Run node's **Debug** workspace records a step-by-step execution trace of the
solution and replays it like a debugger, even though execution happens on the
runner. `web/src/lib/run/debugTrace.ts` rewrites the entry function
before the normal harness build:

- **Go / JavaScript / TypeScript** — snapshot calls are injected after each
  statement (plus loop/branch entries and before returns), capturing every
  variable syntactically in scope at that line.
- **Python** — the draft is left untouched; a `sys.settrace` wrapper rebinds the
  entry function, so recursion and decorated entrypoints (via `__wrapped__`)
  trace correctly.

Each step prints one `__DBG__{json}` line to stdout; `extractDebugTrace`
separates those from the program's real output. Recording stops at 400 steps
(`__DBGCAP__` sentinel, surfaced as “capped” in the panel).

Safety properties:

- Debug runs are exploratory only — they never record completion evidence.
- The instrumenter is deliberately conservative: multi-line signatures or
  control headers, template/raw strings, block comments, `goto`, destructured
  parameters, and similar shapes make it **bail with a learner-facing reason**
  rather than risk emitting code that will not compile.
- After instrumenting, the harness is rebuilt and the run is aborted unless the
  chosen entrypoint is unchanged.
- One known divergence: a Go draft with an unused variable compiles under Debug
  (snapshots reference it) while a normal Run correctly rejects it.

UI state lives in `run-studio/useDebugSession.ts`; `run-studio/RunDebugPanel.tsx`
provides the transport, scrubber, autoplay, per-line visit filtering, and a
change-highlighted variable inspector, with the active line spotlighted in the
editor. It renders as the console's **Debug** tab (`embedded`), so entering the
Debug workspace keeps the testcases in view instead of replacing the column.
Both `debugTrace.goE2e.test.ts` and
`debugTrace.pyE2e.test.ts` exercise instrumented programs against real local
toolchains when `go` / `python3` are installed.
