# Learning domain

The learning API (`learning/`, `content/`, `prep/` and the sibling packages in this folder) serves
every learner client: the web app and the native iOS and Android app in the sibling
`linear-mobile` repository. This file records the client contract they share and the learning
rules the server owns. Ownership and boundaries are in [the architecture](../../../../docs/ARCHITECTURE.md); native
builds and checks are in [Build](../../../../docs/BUILD.md#native-learning-app) and
[Testing](../../../../docs/TESTING.md#native-app-checks).

## Native learning app

The sibling `linear-mobile` repository hosts the standalone `apps/linear-learn` native iOS and Android client (Learn + Jobs, alongside standalone `apps/linear-erp` and `apps/drive-companion`), built with
React Native, Expo SDK 57, TypeScript, and Expo Router. It has its own repository and dependency
lockfile, so React 19 and the native runtime do not change Learn's React 18 dependency graph. Both
platforms use the same screens for course discovery and enrollment, structured lessons,
problem practice, checkpoints, saved items, scheduled review, account access, and progress. The
native Articles reader compiles the canonical article document, loads cover, figure, and room art
from the Learn host, and asks each room's probe before revealing its action and meaning. The
catalog, practice collection, and personal library use native virtualized lists. Course cards use
two columns on tablets and one column at phone widths or larger text sizes; shared primitives retain
native text scaling, keyboard handling, and accessible controls. The learning home resumes the most
recently active course with an available unfinished item. Home and progress share the published
course sequence: archived courses, topics, and items are excluded, repeated lesson IDs count once,
and reading completion remains separate from course completion. Practice modes describe their
learning purpose before opening a dedicated picker. A course enters discovery only with published
items in live topics belonging to that course; those same items determine its visible problem count
and required completion evidence. For aliased problems, a current verified run under either the
catalog item ID or canonical problem ID counts toward native course progress, matching the server's
course completion rule.

## Content, entitlements and progress

Published API content and account entitlements remain authoritative. Checkpoints submit answer IDs
to the server grader with the viewed content version; changed content is rejected before recording
an attempt. The grader also refuses, before recording anything, an answer naming a choice ID the
checkpoint does not offer, which is how a client that sends no version (the web app) learns that its
open payload is stale. Problem questions reveal the published explanation after the learner chooses
an answer; they do not produce a saved score or claim mastery. Reference solutions require an
explicit reveal. Reference solutions in the free languages (site config, Java by default) remain
public; the other languages and their animation replay require Pro through the server content
entitlement. Published checkpoints require 100% for completion in Learn, native Pad, and the API.
The default catalog opens authored problems, reference solutions, and Memory Rooms. Pro provides
hosted runs and verified submissions. Supported browser-local runs and recall practice are free.
Web Type Along Notes put a line note, drawn with a small role glyph
(`CodeRoleGlyph.tsx`), on matched code lines. A problem's doodle explainer is the primary source:
its final code step annotates the Go reference line by line with `note`, `role`, and `why`, and
`doodleCodeNotes.ts` lays those notes on the shown source through the gated doodles endpoint. Every
doodle spec, reference and alternate method, must annotate all control lines and 80% of working
lines (`scribbleCodeNotes.test.ts`); the doodle code scene draws the same glyph and opens a line's
`why` on click. Where no doodle note lands (other languages, locked solutions), the memory-room cues
speak instead: problem-specific cues first, then the Arrays, Graphs, and Dynamic Programming
fallback from `memorizeArrayData.ts`, `memorizeDpData.ts`, and `problemMemoryCards.ts`. Rebuild the
generated profiles after changing those sources with
`npm --prefix web run build:typealong-memory-profiles`, then verify them with
`npm --prefix web run check:typealong-memory-profiles`. The Pro line explainer shows the
active line's note and `why` above its generic read. On the Memory House page, `roomCodeCues.ts`
binds code cues to a published room ID. That room-scoped map drives the inline Type Along cards and
temporarily shows a cue scene in the main plate when its code line is hovered or focused. Another
painting needs its own cue mapping. Bookmarks, course enrollment, and progress persist through
account-scoped API requests. Scheduled reviews use the backend review card and repetition count; the
learner's rating controls scheduling and is not presented as a graded quiz. A restored review keeps
its repetition count when the scheduler rebuilds missing or older FSRS state. Reflect follows deck
updates and reopens a completed reflection when its next review comes due. Reflect resets its
visible draft and review state when the account session changes. Visit-only reflections stay with
their author. A guest draft can carry forward after a sign-in initiated in the same tab. Recall
drafts stay in the current screen session. The web review control can refresh an empty local deck
from the API. Before opening a session, it excludes retired items, memory-house cards, and cards
already advanced locally. It discards an in-flight due-card response when the account changes, before updating the
local deck, starting a review session, or opening a problem. The dashboard's resume step reads the
current last item after an account change, rather than retaining the previous learner's item in
mounted component state. Server recommendations are hidden while a different account's answer is
pending, and dismissing a recommendation applies only to the account that dismissed it. Bookmark
sync applies the server's returned set: newly locked items are dropped, while previously saved
locked items remain available after an access downgrade. Note sync applies accepted rows across
every successful chunk, removing notes the server rejects for locked items while keeping oversized
notes pending on the device. Learn Studio and the learning map request course completion when
required items are done; only a server-verified completed enrollment is recorded. Enrollment sync
applies the returned server rows, including stripped progress or completion fields, so rejected
local claims do not persist in the account view. A saved resume item that is currently locked is
omitted from enrollment responses; the enrollment and its server-side resume position remain for
later access restoration. Lesson-read writes echo only catalog-accessible rows. Learn reconciles its
local read state to that acknowledgement, and native requires the requested lesson in the response
before marking it saved. The native code editor reuses canonical Go, Python, Java, and TypeScript
harnesses. It reads live runner availability and token pricing, purchases only after an explicit Run
action, and retains the prepared request for retries. A successful process exit does not imply
completion: saved verified results require the backend challenge, judge, and proof-verification
flow. An interrupted verification can retry its cached execution without buying another run.
Interactive Studio visualizations still open explicitly on the website. Reward solve counts treat a
verified catalog item ID and its canonical problem ID as one problem, so runs from different clients
do not advance the solve ladder twice.

## Local code drafts

Only user-edited source and JSON input become local code drafts. Native drafts live in a dedicated
document directory, scoped by API origin, verified profile ID, and problem ID. Stored identity is
checked again when reading; writes are serialized and cancelled when their route or account scope
expires. Drafts restore only after current problem access is confirmed. The web preview keeps drafts
in memory and does not claim durable storage. These drafts are separate from server learning
progress and are not synchronized between devices.

## Guided native decks

Guided native decks use published API items and problems, the canonical Scene Book identity map, and
the pure code-piece algorithm. Supported data-structure courses start with the same public picture
questions, choices, and explanations as the website's mobile deck. A deterministic export binds
those questions to canonical catalog artwork on the public Learn host; the app does not import the
browser asset runtime. Full-content parity tests and the generated-artifact gate prevent drift. One
picture bank precedes the readings and memory scenes, followed by a final code-rebuild phase.
Picture selection is explicitly checked; session answers survive card navigation, and restart clears
them and shuffles the choices. Missing pictures can be retried or skipped; artwork supports an
enlarged view with zoom and panning. Picture answers never submit a checkpoint or award mastery. The
scene decoder strips content from locked payloads and rejects unsafe picture URLs; authored drawn
scenes that lack a native renderer retain their text without pretending to display the art. Deck
resume stores only a card key and language, scoped by API origin, account, course, and topic; fresh
access checks still precede restored content. Deleting an account clears its native resume data.
Full interactive Studio still requires native adapters.

## Native TypeAlong

Native TypeAlong reads a fresh published item and its accessible problem solutions or structured
lesson code blocks. Its pure adapter imports the canonical typing engine and section splitter rather
than a browser session store. It preserves character matching, elastic whitespace/comments, and
function-name jumps. The native input adapter consumes appended text changes, so both software and
hardware keyboards can advance the same engine; deleting input does not rewind accepted characters.
Recall mode masks untyped source until an explicit peek. Focus compacts the screen and follows the
caret, with a punctuation row above the system keyboard. Account changes unmount the whole session.
Best typing progress uses the existing authenticated `GET`/`PUT /api/typealong-progress` contract.
The client sends live progress at bounded intervals and offers retry on failure; it displays only
the fraction acknowledged by the server's soft latch. A session-bound save queue flushes the final
small increment on route exit and when the app leaves the foreground. It waits for an existing save
before sending newer progress. Account changes abort the old queue, including work awaiting an
acknowledgement; callbacks cannot move old progress into the new account. Failed exit saves persist
to a durable, monotonic offline queue on device storage that flushes automatically when the app
becomes active or recovers connectivity. Typing progress is cosmetic and does not award mastery, XP,
or a verified code run. Completed runs also save native device records in a dedicated document
directory. Account/API identity is embedded and checked on every read; paths hash that identity and
the example's code-version/flow/recall key. The record retains independent lifetime speed, accuracy,
and time bests, the last twelve runs, and cumulative missed-key counts. Run IDs make retried
completions idempotent. The canonical pure achievement function supplies completion badges. Writes
use serialized temporary-file replacements and cancel when the account changes; account deletion
invalidates queued writes and clears that account's records. Flow, recall, line numbers, larger
code, and calm-display preferences share the same account boundary. Native reloads restore these
local records; a web preview keeps them only in memory. These records do not synchronize across
devices. The current typing pass remains transient. The native code guide imports the canonical line
explanation, section map, and concept helpers. Current-line and section context follow the typing
unit; concepts use the full example and sanitized authored problem metadata. Opening the guide blurs
the input and pauses the clock. Section browsing never changes the run; closing preserves the caret.
Recall hides guide content until an explicit peek, reset when closed. Native modals establish their
own safe-area boundary. Sound and haptic cues provide mechanical, chiptune, soft, or off auditory
feedback paired with native micro-haptics.

## Recall Dojo

Native Recall Dojo eligibility intersects the published problem catalog with a generated plugin-ID
index. This index carries no prompts or answer keys and grants no access. The canonical web seed
loader and builder also generate server-only `backend/internal/domains/learning/learning/recall_dojos.json`,
preserving all five stages, option IDs, answers, explanations, and a SHA-256 content version. The
generation check and full-content parity test cover both the server definitions and native
eligibility.

`GET /api/learning/recall-dojo/{problemId}` requires a verified account, a currently published
problem with full problem access, and a separate `dojo_session` grant or unlimited token
entitlement. It returns prompts/options and the saved stage prefix, withholding answers and
explanations. The matching `/grade` POST accepts `contentVersion`, `levelId`, and `optionId`; the
server checks the canonical answer and returns feedback for that stage. Only the next correct stage
advances saved progress; replaying a passed stage returns correct or incorrect feedback without
another save. Stale content and attempts to skip ahead to a future stage fail closed. The current
stage stays visible in the horizontal stage selector. Selecting a choice uses a radio indicator;
correctness appears only after a graded response. Returning to an existing Dojo refreshes its access
and saved stages, and signing in dismisses back to the requested learning screen. Account- and
content-version-scoped assessment records establish completion after all five stages; they do not
set problem mastery or verified-run progress. The routes use private, non-cacheable responses and
fresh access checks. A generated eligibility match alone cannot bypass publication, problem
entitlement, or Dojo access, and the compatible backend release is required.

## Pattern Quests

Pattern Quests discover authored summaries through `/api/content/pattern-quests`, read current
checkpoint content, and submit the complete bank with its content version to the existing server
grader. Choices may shuffle, but question and answer IDs remain authoritative. Choice IDs are opaque
and position-free: for a choice without an authored ID they are derived server-side from the item,
content version, question, and the choice's own text. The API lists choices in an order unrelated to
authoring (the checkpoint endpoint, the quiz body of `GET /api/content/items/{id}`, and the AI
coach's grounding alike), since authors tend to put the right answer first. Served content versions
carry an id-scheme suffix (`1.0.0+ids2`), so a payload cached under another scheme is rejected as
changed. The native result shows the server aggregate and the learner's selected answers; it does
not fabricate per-question correctness or explanations withheld by the API.

## Problem unlocks, the token wallet and code runs

Native problem unlocks use the existing token wallet and lasting-access endpoint. Wallet capability
`price_confirmation` gates the action; the native client sends the learner-confirmed `expected_cost`
and the server compares it to the same effective price used for the debit. The web wallet quotes the
price its snapshot showed when the spend was requested; callers that predate the field may omit it.
A stale quote is rejected before a charge, and existing grants remain idempotent. Paid plan access,
disabled token actions, expired grants, and insufficient balances follow server state. Queued web
purchases are abandoned if the account changes before dispatch; an in-flight response cannot grant
access or paint a wallet for the next account. The web spend sends the account ID shown at the
click, which the API checks against the cookie before any debit. On a mismatch, Learn clears the
stale wallet and revalidates `/api/auth/me` before loading the new account's balance. An in-flight
code run paints its post-debit token balance and daily run allowance only for the account that
started it. If a read fails after a daily run or monthly token refill, Learn drops the expired
balance and lets the server decide the next run instead of showing the previous period's exhausted
wall. A successful run then paints its returned allowance and reloads the wallet even when that
expired wallet snapshot was discarded. The lesson snippet runner (a code scratch in Quick Scratch)
cancels in-flight work and clears output when the authenticated session changes, before it can
record the old run under the new account. On an account change it masks the prior account's input,
history, and snapshots; pending local writes from that account cannot restore its cleared data. The
draft itself is a scratch, which the sign-out sweep clears with the rest of the pad. The web Run
workspace keeps Free code drafts and custom test input in the current account's visit memory; only
viewers with personalization access persist those edits. It clears and masks single-run output,
in-memory run history, and activation follow-up when the authenticated audience changes, and
discards that audience's in-flight run and retry charge keys. The submissions popover reloads
account rows and drops expanded source when that audience changes.

## Learning streak and activity days

The server owns the day streak. Every learning write it accepts records the day in
`learning_activity_days` (`learning/activity_days.go`): a lesson read it stored for the first time,
a graded checkpoint or review, a verified run (and a run-token mint), a recall-dojo answer, a
practice attempt or a push that moved a practice counter, type-along progress, memory-room recall
or drills, the daily challenge, and a server-graded problem-quiz answer. Clients never report a
day; only the onboarding room and recall pings are client-sent kinds.

`GET /api/learning/streak?tz=<IANA zone>` (`learning/learning_streak.go`) is the one streak every
surface reads — web dashboard, habit strip, Analytics and mobile: `{timeZone, today, streak,
bestStreak, activeToday, activeDays30, lastActiveDay, days: [{date, count}], freezes: {dates,
monthlyAllowance, usedThisMonth, tokensAvailable}}`. `streak` has freezes applied (a frozen day
bridges a gap and is not counted), `days` is the heatmap for the last 400 local days. The zone a
client sends is remembered (`learning_activity_time_zones`), so a caller without `?tz=` and the
certificate day-streak evidence (`RewardEvidence.StudyDayStreak`) count the same local days; with
no zone ever sent, days are UTC. The streak numbers on
`/api/learning/streak-freezes` are the same computation. `PUT /api/activity` remains a guest-era
mirror of client-pushed days and is not a streak source.

`PUT /api/reads` announces `LessonCompleted` (with the lesson's canonical `CourseID`, which the ERP
training sync keys on) only for reads the push inserted, never for re-pushed history.

## Practice counters across devices

`PUT /api/progress` rows may carry `attemptsDelta`, `correctDelta` and `incrementId` (a UUID): the
attempts and correct answers made since the client's last acknowledged push. The server adds them
under the per-push soft latch (one attempt and one correct per row per push, three stars on a
dojo row) inside one per-learner transaction, records the id in `learning_progress_increments`,
and answers `applied: [{problemId, incrementId, attempts, correct}]`; a retried id adds nothing and
is answered with what it added. The client keeps the remainder for its next push under a new id.
Rows without an increment (older clients) keep the `greatest()` merge of absolute counts.

## Problem quiz grading

The public problem payload strips quiz answer keys. `POST /api/content/problems/{id}/quiz/answer`
`{questionId, choiceId, attemptId?, durationMs?}` grades one pick under the problem page's paywall
(402 with the unlock hint when locked, 401 for guests, 409 when the quiz no longer offers the ids,
120 answers per 10 minutes per learner) and answers `{problemId, questionId, choiceId, correct,
correctChoiceId, explanation?, recorded}`. For a plan that saves practice it records a `quiz`
attempt (detail source `server-quiz-grade`) and the day's activity through
`content.PracticeAnswerRecorder`, which `internal/app` composes from the learning repository.

## Streak freezes

Streak freezes (`learning/streak_freeze.go`) bridge missed days without counting them as studied.
Current daily streaks ignore future-dated entries and retain the grace period through yesterday.
A freeze is charged to the calendar month it is spent in (in the `?tz=` zone the web client sends
from the browser, UTC when absent), whichever day it covers, so the summary's `tokensAvailable`
is the allowance the next freeze meets.
The repository checks that month's allowance under a per-profile lock in the same transaction
as the insert; repeating the same date is free. Malformed requests never record a freeze, and an
activity-history read failure returns an error instead of reporting an invented zero streak.
An entitlement lookup failure also returns an error rather than substituting the free allowance.

## Mistake journal

Mistake-journal updates lock the owned entry while reading and advancing its review schedule, so
concurrent takeaway edits cannot overwrite completed reviews. Create and update requests reject
trailing JSON before writing an entry or advancing its review count.

## Python gateway and retired models

The Python gateway serves the Pad utilities and resume parsing. Learn's signed-in Pro
insights are `study_time`, which uses the learner's own activity timestamps, and `plan_pacing`,
which uses the learner's plan dates and completions. The signed-in tools route handles language
detection locally and offers code approach, complexity, and tagging through a configured
external LLM. Staff can use deterministic anomaly detection, feedback rules, and batch duplicate
comparison.

The existing API paths for retired models return an unavailable outcome. Direct requests to
retired Pad predictions return HTTP 410. FSRS uses its local scheduler defaults, and mastery,
recommendations, and prep sessions use existing learner records and deterministic rules. Review
reminders retain their opt-in, local window, quiet hours, and per-day delivery ledger. When study
history is sufficient, the deterministic study-time utility can suggest a time within that window.
