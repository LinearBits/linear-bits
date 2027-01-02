# Scratch

Scratch (`/learn/scratch` and the global Quick Scratch drawer, overlay key `scratch`) is the one
place to edit and run a snippet, take notes, and sketch. The page and the drawer mount the same
[ScratchWorkspace](workspace/ScratchWorkspace.tsx): a
navigator on the left lists the library views (bookmarks, tags, problem notes, STAR stories, memory rooms,
comments) and every pad grouped by type, and up to three panes on the right show any of them side by
side; the navigator opens a tab in the focused pane (focus follows the tab, not the pane index), and
when the workspace itself is narrower than 760px the navigator slides over a single pane instead of
docking. Panes keep their content when panes are added or closed. A link into the page that names a
view (`?view=tags`, a restored `?tag=` or `?q=`, or the tag editor's "collected in My Scratch")
opens that view. Leaving Quick Scratch for another page closes the drawer first and, when the open
happens at once, replaces the drawer's history entry. Library views are tabs too: their reserved ids
(`view-bookmarks` and the rest, in
[scratchViews](../../../../store/persistence/scratchViews.ts)) are accepted wherever the
store takes a scratch id — the active tab, the panes, and `?scratch=` — and are never given to a
stored or imported scratch. Only the page writes the marks view (`q`, `tag`, `sort`) to its URL; the
drawer's hosts close it before they navigate. The pads are code, notes, and whiteboard scratches in
[multiScratchStore](../../../../store/persistence/multiScratchStore.ts), whose parser is the
only reader of stored rows: unknown fields and older rows still load, and a scratch can carry a
problem binding, a lesson binding (lesson id, title, block id), a snippet binding, and imported
example rows. There is one scratch per problem (`ensureScratchForProblem`) and one per lesson
snippet (`ensureScratchForSnippet`, keyed by the snippet's certification key and language); both can
be open as tabs, and their chips lead back to the lesson, the problem, and its Run page. A lesson's
Edit & Run opens its snippet scratch in Quick Scratch — there is no runner dialog — and the drawer
owns Escape, focus return, and the page's scroll lock. Code scratches run through the lesson run
session; see [Code runner](../../../../../../docs/code-run.md#scratch). Every note surface is the block editor: the
account-synced pad (`SCRATCH_PAD_ITEM_ID`) stores its plain-text projection first and the block
document after it, the way interview notes keep blocks beside text, and other note tabs store blocks
on the scratch; notes written before blocks are converted line for line on load.

Scratch tabs, code, notes, and whiteboards persist on this browser under separate guest and account
scopes. Signed-in Free and Pro accounts sync My Notes. Other Scratch pads stay in this browser. Guest
Scratch notes stay in the guest scope on sign-in and can be exported from Scratch. Pending note
edits flush before browser storage writes when a page is reloaded or closed. The older
browser-wide scratch keys remain untouched and never load automatically into another profile.
A signed-in learner can explicitly recover those unassigned tabs once from the Scratch navigator
after confirming that the tabs are theirs; the browser-wide copy remains for manual recovery if
needed.

My Scratch honors library links and restores marks filters while it remains open in browser
history. A delayed filter write cannot overwrite the URL restored by Back or Forward. My Notes'
save indicator tracks notes sync separately from the other learning stores, including whether
the server has acknowledged the save. Opening Quick Scratch starts learner sync even if the
page behind the drawer does not use it. Closing the drawer lets the note editor flush its final
change before sync pauses.

The pad filter matches words across titles, languages, tags and linked topics. Press Enter to open
the first match in the focused pane or Shift+Enter to open it beside that pane.

In Problem notes, search across titles and bodies, then sort by newest, oldest or title. Export
downloads the displayed notes as a text file in that order, and **Compile Cheat Sheet (.md)** builds
a single pattern-grouped Markdown study sheet from notes, confidence gotchas, and bookmarks. Open Archived to search or export
archived notes separately. Finish the current edit before exporting.

In **STAR stories** (`view-stories` / `?view=stories`), draft behavioral and technical leadership
answers across six interview prompts with live spoken-duration pacing, bar-raiser follow-up probes,
and Markdown export (`store/persistence/starStories.ts`).

In a code pad, open **Recent runs** to search code, input, output or errors. Filter by outcome and
order the runs by time or duration. Selecting a run replays its saved result without executing code.

## Pad templates

The six templates in [scratchTemplates](../../../../store/persistence/scratchTemplates.ts) load with
the app. The larger set in `templates/` loads when someone opens **Browse all templates** from the
New menu: notes with fields to fill in, boards that are already drawn, and code that runs. Picking
one always opens a new pad. A note template may use headings, lists, checkboxes, quotes and fenced
code. Tables, bold and backticks have no block, so a note would show them as typed characters, and
`templates/scratchTemplates.test.ts` rejects them.

**Save as template**, in a pad's options, keeps code and drawings exactly as they are. A note keeps
its blocks, and text such as `{{topic}}` in it becomes a field to fill in next time. A template holds
24,000 characters; a larger pad is refused with the reason.
