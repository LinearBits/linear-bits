# Practice hub and plans

Practice brings **Companies**, **Problem sets** and **Sessions** together at `/learn/plans`.
Company cards show real collection members and open a right-side sheet with the ordered problems,
difficulty mix, progress, playbook and available actions. Problem sets includes the Free Practice
Plan, illustrated LinearBits collections, and the **Instant Mock Interview Launcher** (45m SWE, New Grad, 60m Senior, and 20m Warm-Up blind mocks). Plan detail headers summarize difficulty & confidence triage counts and offer a 1-click **Drill next flagged** CTA. Sessions puts saved runs first and opens the drill
builder and multi-week scheduler in sheets. Search, archive, study tools and custom lists live
alongside the queue. A fundamentals profile or a mock-interview entry opens Problem sets first.

The selected template (`practiceSet`) and section (`practiceView`) stay in the Practice URL.
Starting practice opens the normal studio. Direct collection runs keep the collection’s order
without creating a saved plan; saved runs use Plan Runner and the existing progress repository.
The workspace queue opens on demand to jump to a problem or return to the collection.
Locked items retain their access prompts.

**Playbook** opens the company interview loop in a sheet
(`/learn/plans?company=<id>&level=junior|mid|senior`).
Filter by remaining or high-cut rounds, highlight the highest-cut priority round, export the full loop brief as Markdown, check the remaining time, and save notes on blur
or with Ctrl or ⌘ + Enter. The playbook is
backed by database-seeded `company_interview_playbooks` / `company_interview_rounds` and per-learner
`company_loop_progress` (`/api/learning/company-loops`). Junior rounds open in full for every
viewer while Mid and Senior & Staff rubrics, high-cut diagnostics, candidate tips, and prep links
gate on `company_loops` (Pro). Under `20261220033129_pro_gate_six_features.sql`, the `plans`
entitlement is Pro-only (curated sets, company problem sets, custom session builder, saved plans,
and non-Free-Practice Plan Runner runs), while the 24-problem **Free Practice Plan** and **Junior
company playbooks** remain open to guests, Free, and legacy Starter accounts. Saved company plans also render a compact loop context strip inside
Plan Detail. Sessions includes
[PlanStudyTools](PlanStudyTools.tsx), which loads a selected
saved plan through the current plan repository without changing the active practice run. It shares
the authorized print controls and timed-assessment flow with plan detail; selection changes and
account changes discard stale requests. Printable packs and timed assessments retain their feature
gates, server authorization, and upgrade-resume intents; assessment candidate data loads only when
the feature is available. The same section hosts
[ScratchPadCard](../scratch/ScratchPadCard.tsx) — My Scratch — so
bookmarks, tags, and notes sit with the other practice tools.
Saved-plan links wait for the plan repository to resolve and stay in the URL if the read needs a
retry. Opening another plan hides the previous plan's controls while the requested plan loads.

## Free Practice and saved sessions

In a plan, search by title, ID or position such as `#7`. Combine words in any order and
press Escape in the search field to clear it. Practice starts at the first accessible
unfinished match and keeps the full filtered sequence in the pager. Collapse or expand all
visible topic or week groups together. Problems added outside a saved schedule appear under
Unscheduled in the weekly view.

The published Free Practice template keeps its full signed-in set in authored order; the guest taste
window only changes which rows can open before sign-in. A live catalog's `locked` field is a viewer
verdict, so a `requires_auth` hint with a Free plan is not an authored Pro paywall. Older saved Free
Practice clones can append missing published items through
`POST /api/prep-plans/{id}/refresh-free-set`; the server checks template membership and item access,
then preserves completion inside a row-locked transaction. Ordinary `PUT /api/prep-plans/{id}`
remains completion-only. `POST /api/prep-plans/{id}/archive` and `/restore` flip the owner's
`archived_at` (404 for any other owner) without touching items, progress, or `updated_at`; list
reads carry `archivedAt`. The Practice hub hides archived sessions under an Archived filter where
they still open and restore, the study-tools picker and curated-set reuse skip them, and starting
Free Practice restores its one archived copy. Guest and temporary plans keep the flag in their own
store, and guest migration carries it to the account. Session previews, saved plan details, and the
runner show problems in their authored order, including locked or unavailable problems, so grouping
and row numbers match the run sequence. Starting a saved plan skips an inaccessible position when
another problem can open, preferring the next incomplete problem. Practice stores pending completion
deltas under the current account in browser storage. It retries them on reconnect or after a reload,
including after a plan is closed; a later click keeps its local choice while an earlier save
response arrives. Guests and learners without personalization access keep progress temporary. A
definitive missing-plan response discards its pending completion.
