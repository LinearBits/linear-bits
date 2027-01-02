# Interview rooms, study boards and the Ideas board

`web/src/surfaces/career/interview/` owns the `/interviews` library, interview rooms, peer study
boards, the Ideas board (`board/`), the Session Toolkit (`toolkit/`) and Planning Poker. Live
documents go through the Hocuspocus relay (`linear-services/hocuspocus/`) and the games hub
(`backend/realtime/hub`); their storage and retention are in
[the collab domain README](../../../../../backend/internal/domains/collab/README.md), and session lifecycle in
[the career domains README](../../../../../backend/internal/domains/career/README.md).

## Interview rooms and study boards

The `/interviews` library now opens both structured interview rooms and peer study boards. Both use
the same authenticated session, invite, admission, and room transport; the immutable
`interview_sessions.purpose` value (`interview` or `study`) chooses the experience when a room is
created, listed, resumed, or joined. Canvas Start session also opens a durable study board, so it
uses the same live capacity and admission rules. A study board is shared through a durable session
and Yjs transport. Until a new room syncs, the host keeps the idea board and Shared Desk in a
device-local Y.Doc, which seeds the empty room on first sync; reopening a room this device already
synced (`surfaces/collaboration/collab/yjs/joinedRooms.ts`) waits for the room instead of staging.
The relay supports ten active editors per room. Free hosts can keep one active board and admit one
guest per board. Pro can keep ten active boards and admit nine guests per board. The host's
allowance governs a guest's seat. Device-local Canvas editing and export are available without a
live session. The canvas graph and subdocuments stay in the room document, while the isolated
`surfaces/career/interview/study/` slice stores the shared brief, agenda, problem references and
progress, memory cards with collaborative text and tags, and threaded discussion in versioned Yjs
types. Card search, private recall practice, progress summaries, and Markdown export derive from
that document. The device-local copy uses the same Yjs types and is not a second schema. Interview
preparation, evaluation, and debrief panels are excluded from study boards. Room members admitted
through a study invite can edit the shared study content and arrange board cards; the host controls
room admission. Cards and posts record their author's participant id; a post can be removed by its
author or the host, and each collection is capped (`STUDY_BOARD_LIMITS`). Removing a problem
re-homes its cards and threads to the whole session.

## The Ideas board

Interview and study rooms have one shared board — the Ideas board
(`surfaces/career/interview/board/IdeaBoardSurface.tsx`) — plus the collaborative **System Design
Studio** (`SystemDesignCollabSurface.tsx`, `?view=design`, syncing architecture nodes and vector
strokes via per-element Yjs CRDT on the `collab-system-design` subdocument alongside live
multiplayer cursors and a one-click **Pin to Board** bridge) and the Session Toolkit; the session
bar switches between **Board**, **System Design**, and **Tools**. (The older docked interview canvas
is retired; `?view=canvas` links open the board.) The board operates across five first-class modes
registered in
`boardModeRegistry.ts` (`interview`, `retro`, `study`, `workshop`, `freeform`), selected via a mode
menu (`BoardModeControl.tsx`, `useBoardMode.ts`), persisted locally per board, and published in the
room session envelope. Rather than cluttering the collaborative canvas with private interviewer
evaluation cards, private interviewer workflows and facilitator controls live in the bottom mode
dock (`BoardModeDock.tsx`): setup, plan, launch and room access, agenda and clock, question bank,
private notes, résumé analysis, scorecard, coverage, recap, and timeline. The rubric and question
bank have a permanent home in the Interview dock panel picker, removing the need to toggle between
Board and Tools views. In Retro mode, facilitator controls (reveal, tally, export, timer) reside in
the dock; in Study mode, the brief and recall notes dock there. Each form renders against the
durable interview session or toolkit store, saving to the session rather than the room Yjs document.
Legacy `interview`-kind cards on the canvas are automatically migrated off the canvas on load
(`removeInterviewCardsFromBoard`) in an atomic transaction without data loss. The bottom mode dock
is strictly private: it auto-hides with zero inset for candidates, audience previews, screen-safe
views, and presentations (`html[data-board-presenting]`). During host editing it reserves space for
the board controls and minimap; in Study mode the canvas extends behind the pinned dock so the dock
remains inside its bottom edge.

## Problem cards

A catalog problem on the board is the problem page in miniature (`IdeaProblemCardBody.tsx`): the
card's header carries difficulty and the companies it was reported at, and its body has three faces
the room shares through card `meta` (the Brief with its labelled points and bound chips, the test
Cases one at a time, and the team's Notes), read through the same `useProblemBrief` and
catalog-access verdicts as the page, so a walled problem shows only a lock line. A spread row along
the card's foot adds or jumps to the page's other panels as linked cards: the `animation` kind
(`IdeaAnimationCardBody.tsx`) plays the Studio replay in the card on the same plugin, frames and
transport as the replay dialog and shares the chosen example and the current frame through `meta` so
editors drive and everyone follows; the reference solution is a `code` card that stores only the
problem id, and each viewer whose gate opens loads the code from the plugin
(`ideaReferenceCode.ts`), so the shared doc never carries it (an entitled editor strips code an
older board embedded); the memory room is the `room` kind; and the hands-on game is an `app` card on
the `dojo` adapter, which opens the problem's own arcade instance over the board. "Lay out like the
problem page" places them all at once. The problem page's own "Pin to Board" (replay dialog) and the
older canvas hand-offs land through the board inbox (`ideaBoardInbox.ts`, `useIdeaBoardInbox.ts`). A
new interview board starts from the "Interview room" template (Prepare, Interview, Debrief lanes)
once per browser, containing only shared cards and zero private interview cards; the solo prep board
is copied into the room when the host starts it. First-class Save and Open buttons on the action bar
allow lossless JSON export and import (`exportBoardJson`, `parseBoardJson`, `applySharedBoard`),
strictly excluding private layers and stripping legacy interview cards. Component search and the
canvas add menu create Note, Section, Code, Sketch, Image, and Problem cards. The left rail keeps
select, pan, connect, lasso, eraser, and laser in one mode picker; the top Board menu holds
templates, the outline, and slide editing. Snapping guides align cards to both neighbouring cards
and container sections (`useIdeaBoardDragSnap.tsx`). Every board menu shares one compact stylesheet
(`idea-board-menu.css`, 24px rows), one row component (`MenuItem`) and one arrow-key handler
(`menuKeyDown`); the empty-canvas menu leads with catalog quick-insert tiles, and a card's
right-click menu shows the same action list as its toolbar overflow (`allNodeActions`) plus colour,
status, connect and delete (`IdeaBoardContextMenu.tsx`). Board settings
(`IdeaBoardSettingsDialog.tsx`, ⌘, or the header gear) is one dialog with vertical tabs: Canvas and
Connections (this viewer's background, density, overlays and new-link look, kept with the per-viewer
appearance in `ideaBoardAppearance.ts` together with per-kind default colours), Shortcuts, the
selected card or section, a tab per card kind (a kind module's optional `Settings` component renders
its per-card options from `IdeaSettingsControls.tsx`), and a tab per Session Toolkit tool. Any card
can be locked (`meta.lock`, ⇧L): it stays put, cannot be resized or deleted, and is left out of
group selections; "Copy link to card" makes a `?card=<id>` link that selects and frames it. Card
`meta` values are capped at `IDEA_META_VALUE_LIMIT`; a longer write is refused rather than
truncated. The board document is re-read once per Yjs transaction through a per-item cache, so
untouched cards keep their objects and memoised cards skip the render; only kinds whose bodies read
other cards (`kindReadsBoard`) re-render on every change.

## Pages and the Similarity tab

A board holds several pages, shown as tabs beside the zoom pill, or at the top left of a Study
canvas (`IdeaBoardPageTabs.tsx`, `ideaBoardPages.ts`): the page list lives in the document
(`idea-board-pages-v1`, inside undo), a card or section belongs to the page in its `page` field
(none means the first page, so older boards are their own first page), and links show when both ends
do. Each viewer picks their page (remembered per board) and keeps a camera per page; new cards from
any path land on the viewer's page, cards dragged onto a tab move there, search reaches every page,
and the shared viewport presence carries the page so cursors, lasers and follow stay on the right
page. Study canvases for the eight linked Two Sum, frequency, prefix-sum, tree, and first-unique
problems name their first page **Study**, with the problem, replay, its highlighted animation code
beside the replay in one section, scratch work, recall and practice in reading order. Sections flow
three across with the remaining sections below. Every problem Study canvas opens on its first row at
80% zoom; narrow screens anchor that view to the first section. Study omits the standalone Similar
problems card. Saved layouts regroup the existing animation-code card and remove the extra reference
and Similar problems cards while preserving learner cards. Every Study canvas's second page,
**Similarity** (`problemCanvasFamilyTabs.ts`), holds a similarity tree (`similarityTree.ts`): the
canvas's problem is the root `problem-tree` card (marked Main), and the one branch point on a card's
foot opens the next level — the Similar dialog's neighbours (path neighbours when it has none; the
eight linked problems for a curated family root) — as cards linked from it. A problem appears once
per tree, counted by its resolved catalog item so a plugin id and its curated item are one problem.
The tree stands vertical by default (each level stacked under its card, indented past the branch
point, links running down a spine) or horizontal (each level a centred row); the tab's layout switch
turns it, the root stays put and the tree follows the root when it moves. A card shows its memory
room, gated reference code or problem through those kinds' own bodies; its header switch picks that
card's view and the tab's **Show** switch sets the whole tree. Views and layout live on the root and
cards (`similarityTreeView.ts`) so collaborators see one tree; a read-only viewer can switch views
for themselves. While the tab is open, `SimilarityTreeControls.tsx` sizes every card to its content
(`similarityTreeSize.ts`: scene aspect for rooms, line count and longest line for code, a compact
notice when walled) out of undo, keeps a size dragged by hand until the card's view changes, and
lays the tree out again when its shape changes. Canvases that had the earlier **Similarity Rooms**
and **Code** pages fold them into this tab once: laid-out room and code cards and their sections are
removed (a room card with mnemonics stays), learner cards move above the tree, and the Code page is
retired. Reference code is loaded per entitled viewer and is not stored in the board document.
`IdeaTypeAlongNode.tsx` embeds the reusable Type-along snippet in code and animation-code cards.
Off-stage code cards defer its first mount; writable cards keep inline source editing, and ad-hoc
canvas code does not record learning progress. Animation-code cards start in Type-along and can
switch to replay-following source. The problem animation dialog also embeds Type-along and selects
its Walk Through code tab when playback starts. Study page tabs carry distinct icons, and the Study
and Session notes dock is pinned over the canvas bottom while the board controls sit above it. The
debrief's saved copy, share links and file exports lay the pages side by side. A show presents the
page on screen: the deck scopes its overview, loose-cards slide and saved views per page, and the
live show record carries the page so followers move to it. A card on a page that no longer exists
shows on the first page.

## Who sees what

Candidates never see interviewer forms or private dock tabs: their snapshot leaves them out
(`withoutInterviewCards` with `isInterviewerCard`), and their board refuses private cards. Who is
viewing (`ideaBoardViewer.ts`) comes from room membership, not relay status, so a reconnecting guest
stays a guest; it also carries the host's candidate settings (code edits, hidden hints, hidden
solution links). Code cards add an interviewer lock and a shared text size. The board shows
teammates' cursors and follows the host's view when "follow me" is on. `IdeaBoardCollab.tsx` adds an
avatar bar (click to follow someone's view; their own pan or zoom releases a follow), a Spotlight
that asks everyone to follow one screen, cursor chat (T), emoji reactions, peers' selections and "is
typing" marks on cards with a soft per-card edit lock, and peers' views on the minimap; these ride
presence ops (`chat`, `react`, `editing`, `summon`, sized `viewport`) on the room relay. The
camera-follow state is exported (`useBoardCameraFollow`, `setBoardSpotlight`) for other board
features.

## Comments and the session envelope

Comment threads pinned to cards (replies, resolve, @mentions with a notice for the person mentioned)
live in the room document's `ideaComments` map, outside board undo (`ideaBoardComments.ts`). A
thread on a private or host-only card lives in that browser's local layer instead and moves with its
card between layers (`moveThreads`); the comments panel lists only threads on cards the viewer can
see. While in a room the host keeps an in-memory copy of the room's board (`trackRoomBoard`), which
the debrief shows after the room's document is gone; finishing the debrief returns the host to their
own board. The host publishes the session envelope (timer, lock, follow, settings) with
`useRoomSessionPublish`.

## The tool rail

Session Toolkit tools are never board cards: they integrate natively into the board's flush
right-edge dock (`boardToolRail.ts`, `IdeaBoardToolRail.tsx`, `IdeaBoardDockTabs.tsx`) built on the
shared `CanvasEdgeDock` primitive (`components/shared/canvasEdgeDock/`). When idle, the dock collapses
to a single vertically-centered edge pill button (showing live dot, running timer clock, or unread
badge) that peeks open on mouse hover and pins docked on click, publishing `--idea-right-inset` so
the minimap and collaboration bar stay clear. Inside the dock, `Tools` pairs the horizontal pinned
tool strip with the active tool panel on the same toolkit store the Tools view and pinned HUD use;
`View`, `Layers`, `Live`, and `Info` bring zoom/fit/appearance, searchable cards/sections, live
people/cursor-chat/ping controls, and stats/shortcuts directly into the canvas shell. The palette's
"Session tools", "Pin to rail" in the Tools view and "open the timer" requests (`requestToolPanel`)
all land there; the panel's "Open full size" goes to the Tools view.
Going live, joining and leaving go through one hook (`toolkit/useToolkitSession.ts`) for the Tools
view, the rail and the auto-live bridge, with one room start per tab; drafts a tool keeps in this
browser (the scorecard, question-bank stars) are one shared store, so the Tools view and the rail
panel never save over each other. Personal pins and the panel width live in this browser
(`linear-pad:board-tool-rail`). On a shared (study) board the host can pin a tool for everyone and
"Show everyone" (each panel opens on it); those pins, the request and the host's live toolkit
session code live in the board document's `idea-board-tool-rail-v1` map, outside undo. An
interview's candidates get no rail and no session code. The picker opens any tool beside the board,
including one already pinned; unpin is a separate control. Tool views load their own styles on a
direct rail open and use a single-column layout inside the narrow panel. Tool cards on older boards
move to the rail when their host opens the board. Planning Poker keeps its state in its component,
so `pokerMountLock.ts` lets only one table mount. While the board is live,
`boardToolkitAutoLive.tsx` starts the host's toolkit session once a tool is pinned for everyone (and
rejoins it after a reload) and brings teammates into the advertised session; someone who leaves it
is not pulled back, and candidates are never brought in. Rail buttons show the live timer, a dot
while a tool is running and an unread mark when someone else changed a closed tool; the rail's
session button holds people, chat and reactions. A panel's "Results to board" puts the tool's output
(poll tallies, retro actions and top cards, decisions, the timer log, a pulse round, the picker's
order, revealed calibration) on the board as cards (`toolkitResults.ts`); a live interview's board
refuses panel calibration and a hire-call poll (`isInterviewerResult`), with a notice. Those
results, and every item a tool can send to the board (a note, a retro card, a poll tally, a
question), also drag onto it (`TOOL_CARDS_DND_TYPE` in `boardPushEvents.ts`): dropped on the canvas
they land where they fall (inside a section they join it), dropped on a card they are placed beside
it and connected from it. Host clocks wake at the deadline a tool reports (`ToolDef.due`) instead of
polling, and fields the room sees (stage names and lengths, votes each) commit on Enter or blur
(`DraftInput`). Owners and the picker's hat offer the people on the board as well as the toolkit
session's (`toolkit/useBoardPeople.ts`). The board follows only its host on its own: a toolkit
session another peer advertises is offered, never auto-joined, and a "show everyone" spotlight from
anyone else is ignored (`followsBoardHost`); session codes must match the realtime server's alphabet
(`isToolkitRoomCode`); `by` is not signed, so this stops steering from the app, and the host's tab
takes down a session or spotlight in its own name that it never sent. Tools the host hides from
guests are filtered from a guest's rail pins, picker and spotlights, and a tool card is hidden by
the tool it actually renders (`toolCardOf`). A tool's push goes to the board on screen; when none
takes it, a board behind the Tools view does (`deferred` / `anyBoard` in `boardPushEvents.ts`).

## Presenting

The board presents itself as slides (`ideaBoardPresentation.ts`, `IdeaBoardPresenter.tsx`): by
default an overview, sections in reading order, then loose cards. The slide deck
(`ideaBoardDeck.ts`, edited in `IdeaBoardSlideSorter.tsx`) lives in the board's Yjs doc
(`idea-board-deck-v1`, outside undo) and records only changes: order, skipped or added slides
(single cards, saved camera views), renames and per-slide framing. Speaker notes, and the title and
framing of a slide that shows a private card or section, stay in the presenter's local layer
(`useIdeaBoardDeck.ts`; notes an older client left in the shared deck move there). The camera fits
each slide to the safe area and flies between slides along a smooth-zoom path; that math sits in the
board's one camera module (`ideaBoardCamera.ts`) with the zoom, wheel and history code, and the
flight runs through the camera hook's `fly`, so a slide flight, a follow and a zoom share one
motion. A click on a card zooms into it. The show has a spotlight, laser, blank screen, overview
grid, slide strip, full screen with an in-window fallback, and a presenter view
(`IdeaBoardPresenterConsole.tsx`: notes, next slide, timers) in a pop-up window. Editing is off
while it runs. In a room the presenter publishes the show's place (`ideaBoardPresentLive.ts`,
`idea-board-present-v1`) and everyone else follows it, fitted to their own screen, until they stop
following (`useBoardAudience.ts`). The published place never carries speaker notes, and a private
slide reaches the room as a blank slide with no title.

## Board chrome

On pointers that can hover, the app header, tab strip and studio transport hide until the top edge
is touched or focused (`BoardChromeAutoHide.tsx`, toggled from the transport). The board reserves
their measured height while they are visible, keeping its controls clear. The board's action bar
rests as search · Present · status. Buttons that open something preview its output on hover
(`useHoverPeek.tsx`, `boardPeeks.tsx`).

## Guests, ownership and room access

Guest invite links open the standalone `/interview` page; older `/learn/studio` invite links keep
working through the studio route. A first-time guest gets an anonymous profile before the admission
request, waits in the gate until the host admits them (the relay refuses the seat until then and the
gate keeps retrying), and a reconnect blip never re-raises the join dialog once they have been in
the room. A collaboration board in a freeform room (a room code no interview session holds) is for
signed-in accounts only: the collab token mint refuses an anonymous profile, and the client joins
its games-hub room with `members=1`, which makes the hub refuse every joiner without an account,
seated or watching, for as long as the room lives (`JoinOptions.MembersOnly` in
`backend/realtime/hub`). An interview's code ignores the flag, so its candidates still join
anonymously with their invite. The first signed-in member to open a code with no document yet owns
the board (`crm_ops.collab_boards`): the hub keeps the host seat for the owner whoever arrives
first, the owner always writes, the lock the owner publishes outlives the room, a member the host
removes (`{"t":"kick","d":{"id":…}}`) stays out (`collab_room_bans`, checked at the `/ws` join, the
token mint and the relay re-check), and `POST /api/collab/rooms/{code}/close` (`/reopen`) shuts
everyone but the owner out. Boards from before the record keep the old rule: the code is the
capability. Each hub peer carries `pid`, its profile id (never a guest's reconnect token); canvas
comments are stamped with it and their authors shown from the roster, since connection ids restart
with the hub. Only the host's summon is relayed or honoured. When a host follows the room link from
a new tab, the app resolves the active saved session by room code before joining so Yjs uses the
same durable document identity across tabs and reloads. Both entries hide the global learner
sidebar. An active study board uses its own navigation bar and hides the app header and tab strip to
give the board more height; the study desk stays mounted when hidden, and narrow screens switch
between the board and study tools without discarding unsent local drafts.

## Layout, card kinds and editing

On narrow screens the Ideas board moves secondary actions and filters into anchored menus, while the
top control rows collapse into a compact floating actions island. A floating creation toolbar docked
on the left provides drag-and-drop insertion for sticky notes (with color palettes), section frames,
collaborative code cards, sketch whiteboards, images, and problem/room references, while
double-clicking any empty canvas area opens a cursor-anchored context menu. Notes, code cards,
whiteboards, images, sections, and labeled connections live in separate versioned Yjs maps inside
that room's document; note dimensions are stored directly in the note record for interactive
resizing, while titles and text projections are `Y.Text`. Rich note blocks use stable IDs in a
`Y.Map`, a `Y.Array` for order, and `Y.Text` for each block's content. Every card kind is a node
module (`ideaNodeTypes.ts`, registered in `ideaNodeKinds.ts`) that supplies its body, header badge,
and actions; `IdeaNodeCard` owns the shared shell (compact header, status dot, meta row, `+` knobs
that add a linked card on click or draw a connection on drag, resize) and lists each kind's actions
in the selection toolbar, its overflow, and the right-click menu. Cards drag from any point that is
not a control; editing happens in place: a click on the body of the selected card, a double-click,
Enter, or simply typing starts the kind's inline editor (text cards use a compact Draft.js editor
whose raw document lives in the note's `rich` `Y.Text`, mirrored into the plain `body` for search,
far zoom and summaries; `doc` cards are block-editor pages, `IdeaDocCardBody.tsx`, kept in the block
`Y.Map`/`Y.Array`), and "Open in editor" gives either engine a full dialog. Per-kind settings live
in a small synced `meta` map; image cards keep pictures in `media` (never the capped text body) and
sketches keep normalized strokes in a `Y.Array`. Cards that are one card seen different ways form
families (`ideaNodeFamilies.ts`): Note, Question, Decision, Document and Code (the note family,
`ideaNoteFamily.ts`, carries the Draft or block document, the whole code text and the card's links
across; a code card keeps the page or Draft document it was turned from, written in its own body
(page writes, such as a copy's, skip it; shares send only the code), and gets it back if switched
before the code changes; a page with pictures, tables or embeds stays a page; a guest who may not
edit code cannot switch a card into code); the five problem views (Problem, Animation, Animation
code, Similar problems, Doodles — one `referenceId`, offered as the problem card's spread offers
them, with missing replays and doodles learnt when the picker opens); the six algorithm tools; and
the variants of metric tiers (`meta.tier`, the rollup following through `metricTierPatch`) and
interview panels (`meta.panel`, interviewer only; a revealed tool turns private again). Every card's
header type chip (`IdeaNodeTypeSwitch.tsx`) switches it within its family in place (one undo step; a
default title and a default size follow the type), picks the text notes' paper (`meta.paper`; lined
by default, or grid, dots, plain) and sets the size through the same `IdeaNodeSizePicker.tsx` as the
toolbar (S/M/L/Wide/Tall presets, exact width × height, fit, maximize); a card outside any family
gets the chip with size alone. Header tools (annotate, collapse) stay hidden until the card is
hovered, focused or selected, and maximize until it is selected.

## Keyboard navigation and the dock

Navigation is keyboard-first: `.`/`,` walk cards in reading order, `<`/`>` follow connections, `X`
pins a card (`meta.pin`) into the pin tray at the bottom of the board where `1`–`9` jump straight to
it, `D` completes a card and `⇧D` completes it and moves to the next open one
(`ideaBoardNavigation.ts` holds the pure ordering helpers); `J` opens the jump palette (the search
box: `↓`/`↑` walk matches, `Enter` goes there) and typing on a selected text card starts editing it
in place. The left dock (`IdeaBoardFloatingToolbar.tsx`) holds the canvas-mode picker, one
whole-problem import, component search (`A`), Arrange and history. Import uses the problem's study
blueprint as one Yjs set of cards and sections, with a blank shared scratch card rather than the
learner's private local Scratch draft; the library removes that set and its incident links together
on request. Individual card kinds remain available from component search and the canvas add menu.
Four visual card previews surround the welcome on a spacious, editable empty board; choosing one
adds its card, and the previews disappear as soon as content exists. They never enter the shared
document by themselves. Session tools stay on the right-edge tool rail and interviewer panels in the
mode dock. Live collaboration controls sit in a slim left-edge rail above the board footer, with
comments opening beside it. The left tool rail stays one column; collapsing it hides secondary
actions while keeping every canvas mode in the picker. The top board bar keeps search, filters,
views, and status visible, with other actions behind an explicit More button. The bottom dock uses a
grouped panel picker and remembers the selected panel per mode; the zoom percentage stays in a short
bottom-left pill; its menu holds zoom steps, the slider, fit, grid snap, and view history. A
selected text, document, or code card's type picker converts it in place; a selected section's
Arrange menu tidies, fits, sorts, and selects its member cards. Every toolbar menu (dock flyouts,
card and section colour pops and overflows) opens on a short mouse dwell and closes a beat after the
pointer leaves, while a click pins it (`useHoverMenu.ts`); floating surfaces share the
`--idea-elevated` token (`idea-board-surfaces.css`) so menus lift off the canvas in dark themes;
View options includes grid snap. Cards reach the Session Toolkit through `boardToolkitBridge.tsx`:
they send intents (timebox, notes, asked question, poll, retro card or action) that a bridge inside
the toolkit store folds into the shared tools, the reverse of the tools' push-to-board events.

## App entity cards

App entities are native cards too. Problems and memory rooms keep their own kinds; lessons and
quizzes, courses, Scene Book spreads, articles, tech skills, Dojo games, glossary terms and study
plans share one `app` kind (`IdeaAppCardBody.tsx`) with one adapter per type
(`appEntities/*Adapter.ts`). An adapter loads the card face lazily, names its in-app URL, searches
its type and recognises its own links. Cards store only a reference (`meta.entity` + `referenceId`),
so each viewer loads the entity under their own access. Catalog-backed entities take the Library's
verdict: a locked card shows its label and the standard lock, never its body. There are three ways
in. "From the app…" in component search and the library searches every type. An in-app link that is
pasted or dropped becomes the native card, not a text note. The shared `AddToBoardButton`
(`shell/chrome`) on app surfaces goes through `lib/navigation/ideaBoardInbox.ts`: an open board in
the tab takes the card at once; otherwise the request waits in a small localStorage inbox, and the
board places it when it opens.

## Add menu, links, metrics and appearance

The board borrows from node-graph editors: one catalog (`ideaNodeCatalog.ts`, every category in the
`basics` or `business` family) feeds the left-rail **Add card (`+`)** categorized side flyout, the
category-filtered component search palette (`A`), and a focused spatial radial add menu that opens
on empty-canvas right-click, on a connection dropped in empty space, and on a link's `+` button
(which splits the link around the new card). The radial wheel stays uncluttered with core spatial
categories (`Quick`, `Basics`, `Shapes`, `Decide`, `Algorithms`, `Interview`), while secondary
categories (`Learning`, `Measure`, `Video Creatives`) and board cleanup actions (`Select all`,
`Remove empty sections`, `Clear board`) live in the left-rail side menus and component palette.
The radial's hub and floating pill name the item under the pointer; it leads with the viewer's
favourites and recent picks and leaves out anything `opensOwnSurface` (tools and interviewer panels). Links carry an optional relation and a signed −1…1
weight shown as a coloured badge. The selected link keeps its label, reverse, delete, and Done
controls visible; its Properties button reveals route, colour, line, arrowheads, animation,
relation, weight, and a style reset. The inspector stays readable at any canvas zoom and flips to
fit the stage. Metric cards roll weighted inputs up into KPIs and a north star (the hiring evidence
tree). A flow runner keeps its state in its own Yjs map (`idea-board-run-v1`, outside undo) and
plays the linked cards as a timed agenda — active, queued, done and skipped cards — and can push the
plan to the Session Timer. Sections carry a phase tag and description. Per-viewer appearance
(background, density with a mini icon-tile view, snapping, link focus) lives in localStorage, never
the room document. The default Space background (`IdeaBoardStarfield.tsx`, sky geometry in
`ideaBoardSky.ts`) is a canvas sky — night in dark mode, dawn in light — whose stars drift with the
camera by depth and lean away from and brighten around the pointer; it animates only while the tab
is visible and holds still under reduced motion. The empty board welcome offers problem import in
Interview and Study modes, the template gallery in Retrospective and Workshop modes, and a new note
in Freeform mode. A teammate's selection hangs a name tag in their colour off the card's corner.
Each card's badge and body render inside `IdeaNodeErrorBoundary`, so one malformed value a peer
wrote fails that card, not the board. A commenting guest's cards other than its own read the board
as view-only (`board.mayEditNote`), as does a memory room a candidate may not see named under hidden
hints.

## Concurrent edits and limits

Concurrent edits: a list card's per-row value lives in its own `row-<id>` meta key
(`ideaRowFlagKey`, a boolean or short text, own cap of 64; shares and exports keep them), so
test-case ticks and trace steps edited on different rows merge; every new card starts with its meta
map, so two peers' first writes cannot each create one; the inline rich editor, decision options,
image caption and alt take in a teammate's edit while open (`useIdeaNoteDraft`) instead of writing
the old text back. A shared metric totals shared cards only (`metricInputs`, its summary too), and
app-card faces are cached per signed-in viewer (`setAppEntityViewer`). A doc page may not grow past
`IDEA_PAGE_LIMIT` (6 MB) or grow the board past `IDEA_BOARD_BYTES_LIMIT`, under what the room server
keeps per board (`HOCUSPOCUS_MAX_DOCUMENT_BYTES`, 8 MiB). Reference solutions: verdicts live in
`ideaReferenceAccess.ts`, written by mounted code cards and a lazy `IdeaReferenceAccessProbe` that
checks every referenced problem on the board, so off-screen copies, exports and summaries agree; a
candidate under hidden hints exports, outlines and shares memory rooms nameless
(`withoutRoomHints`). Board templates, `#board=` share links, JSON import/export and a bottom
outline panel complete the chrome.

Board templates (`ideaBoardPresets.ts`, one data file per group) open in the shared template gallery
(`IdeaBoardTemplateGallery.tsx`, loaded when first opened): search, groups, stars, recent use and
the person's own templates, kept in their account library `learn` / `idea-boards`. A pick lands to
the right of what is on the page as one undo step and never replaces cards. "Save this board" (or
"Save selection") keeps the current page's sections and cards through `ideaBoardOwnTemplates.ts`:
owners, statuses, answers, ticks, comments, run output, live-session keys, uploads and private cards
stay behind, and a board that would pass 24,000 characters is refused with the reason. Template text
is never filled in with `[[variables]]`, because code cards hold nested lists. A board mode may only
name templates that exist in `featuredTemplates` (`boardModeRegistry.ts`).

## Private layers and sharing

What a live session shares: a Yjs room sends its whole document to every peer, so anything private
stays out of it. Cards and sections marked Private (only me) or Host only live in a second,
never-connected Y.Doc per board in this browser (`ideaBoardPrivateLayer.ts`, keyed `room:<code>` or
`solo`), merged into the view with a badge; `useIdeaBoardDocument` routes each write to the document
that holds the item and replays both undo histories (and layer moves) in one order. With
"interviewer cards stay with you" on (default), interview cards go to the host layer when the room
is seeded and whenever one appears in the room's document. The host's choices — guest access Edit or
Comment, cursors on or off, hidden toolkit tools — ride in the session envelope
(`interviewRuntime.boardShare`, `boardSharePolicy.ts`), which only the host publishes. There is no
view-only choice: a stored or published `view`, or a session saved with the old `guestCanEditBoard:
false`, reads as Comment until the host's next share change, and Lock is how a host has guests only
look; a guest's writes are checked against it in `useIdeaBoardDocument` (comment access changes only
cards stamped with the guest's id), and the host never publishes hidden tools' toolkit state or
folds guest actions on them. The Share popover holds these controls (`IdeaBoardLiveSharePanel.tsx`)
plus two local modes (`boardShareView.ts`): Audience view renders exactly a guest's board, and
Screen-share safe hides the local layer, interview cards and notifications
(`html[data-board-screen-safe]`, `useScreenShareSafe()`). Share links, JSON, Markdown and PNG
exports carry the shared layer only; the debrief copy saved to the host's session keeps host-only
cards but never private ones.

## Relay enforcement

Ideas-board Edit and Comment are enforced in clients: a commenting guest writes its own cards into
the same document, so its relay connection stays writable. The canvas graph is enforced on the
relay: a guest the host has not let move panels (`interview.guestCanMoveNodes`) gets a token and
re-check answer with `deny: ["edges","meta","nodes"]`, and the relay holds a connection read-only
once it sends an update touching those root types (`updateWritesRoots` in
`linear-services/hocuspocus/policy.mjs`) until its next re-check. Such a guest also inserts only
under Yjs client ids it owns, so it cannot take the host's next clock and make the relay drop the
host's edit: a user owns an id from its first live update under it, owners outlive a document unload
but not a relay restart, and after a restart a guest adopts an unowned id only if everything stored
under it lies in roots it may write (`createClientOwnership`). View is enforced on the relay: a
spectator, or anyone but the host while the board is locked (the live envelope's lock, else the
board's stored one), is minted a read-only collab token (`ro`; `roomAccess` in
`backend/internal/domains/collab/collab/documents.go` reads the live hub room), the relay opens that
connection with Hocuspocus `readOnly`, and its authorization re-check (`readOnly` on `POST
/api/collab/authz`) carries a later lock or unlock to open sockets in both directions: a definite
answer from the API decides read-only even against the token's `ro`, which applies only while the
API cannot answer (`connectionReadOnly` in `linear-services/hocuspocus/policy.mjs`). Lifting
read-only resyncs the connection so edits refused meanwhile reach the room. An interview board's own
lock is stricter: the Pad API stops issuing guests a document token while `canvas_locked` is set,
and the relay's authorization sweep closes their open sockets. Ending or locking an interview, a
kick, a rotated invite, a change to a board's lock or to whether guests may move panels, and a
closed board also ask the relay to re-check that document at once (`POST /revoke` on the relay,
authenticated with `HOCUSPOCUS_AUTH_SECRET`; the embedded relay is reached on loopback, a standalone
one at `HOCUSPOCUS_REVOKE_URL`). The games hub caps relay payloads at 256 KiB and meters them per
sender and per room, gives presence its own budget and answers a dropped edit with `throttled`, caps
retained state at 256 KiB (1 MiB for members-only or owned rooms) within a hub-wide 256 MiB, and
lets one address open 64 rooms and one account 16.

## Notes, the Shared Desk and templates

The existing block editor opens in a wide dialog, while cards show a readable preview. Section moves
carry their member notes, and note moves assign membership by position. The board offers search,
layout, zoom, and Markdown export. Shared edits wait for a live, admitted room and Yjs sync; until
then the host of a new room edits the device-local board, which seeds the empty room. A host
rejoining a room this device already synced waits for it instead, and a guest (including a
`?canvas=` guest, who has a canvas of their own for the problem) never stages. The room's existing
invite and admission rules apply. Hocuspocus persists the full document in PostgreSQL, so the ideas
board recovers with the session after a reconnect or reload. The board and Tools remain mounted
while the room switches views, retaining local editor state, search, and viewport position. The
Shared Desk stays mounted beside study boards, can fold into a right-edge tab or be pinned open, and
lists everyone in the room. Its four study surfaces — plan, problem shelf, memory deck, and
discussion — read the live problem catalog for search, pattern filters, suggested starters, related
problems, and memory-room links, and they keep shared notes, the current focus problem, and
discussion reactions in the same versioned Yjs document. Regular room chrome also offers the full
participant list beyond its compact avatars. The same room document also holds typed problem and 3D
memory-room references, card status, owner, tags, focus priority, participant votes, and a shared
timer. Problem and room pickers use the canonical catalogs and open existing learner routes; room
catalog data loads when its picker opens. Problem-solving and memory-room review templates seed
sections and cards. Filters, the section and vote guide, and enriched Markdown export derive from
this shared state. Shared canvas notes use the same block editor in a dialog when Blocks mode is
selected. Host-only interview scratch notes store block data beside their plain-text projection and
timestamped entries; quick notes preserve both when they add a timeline observation.

## Lists people add their own templates to

Scorecards, console setups, stage schedules, retro columns, polls, prep objectives, run-of-show
plans and study session plans all work the same way: built-in ones beside the person's own, with
search, stars, recent use, edit, duplicate, delete and Undo. `templates/` holds the shared parts
(`RowTemplates` for lists, `TextTemplates` for text with variables, `lazyTemplates` so a gallery is
fetched when it is first opened). Own templates sync with the account through
`useTemplateLibrary('learn', …)` under `interview-rubrics`, `interview-console-profiles`,
`interview-timers`, `interview-retros`, `interview-polls`, `interview-objectives`,
`interview-agendas` and `study-plans`. A person's own schedule or columns travel to the room as
content (`applyStages`, `setColumns`, host only), because nobody else has that template. Console
setups saved in the browser before this move into the account once, and each stays in the old
storage key until the account list holds it. A poll about a candidate has the kind `hire`, which
keeps its result off a board the candidate can see; the editor has a switch for it.

Data files are `xTemplates.ts` and dialogs are `XTemplateDialog.tsx`: two names that differ only in
case are one file on a Mac.

## The Session Toolkit

Both rooms also offer a Tools view: the Session Toolkit
(`surfaces/career/interview/board/InterviewToolsSurface.tsx`). One realtime game room backs every
tool there; the interview or study document remains mounted separately. Planning Poker
(`surfaces/career/interview/planning-poker/`) keeps its commit-reveal protocol under
`RoomState.poker`. Every other tool — the stage timer, live polls, retro board, session notes,
icebreakers and pulse, the random picker, and scorecard panel calibration — is a pure reducer under
`surfaces/career/interview/toolkit/` folded by `ToolkitStoreProvider` into `RoomState.tk`: the host
reduces its own actions and guests' `{ __tk, a }` relay frames, then publishes each tool's `publish`
projection of its state; guests mirror it. Guest frames are relayed to the host alone
(`{"t":"relay","to":"host"}` on the games hub), and the projection keeps unrevealed calibration
scores, blind retro text and anonymous poll and pulse voters on the host; a guest reads its own
blind or anonymous entries back from a per-tab echo (`privateEcho.ts`). Spectators and peers off the
roster never write. Without a room the same reducers run locally and persist to `localStorage`, and
a host entering a fresh room seeds it from that local session. Permission rules (host-only controls,
author-or-host edits, per-person vote caps) live in the reducers so both paths behave identically.
Joining or leaving a room re-keys the local placeholder identity to the seat and back, so
solo-authored cards, votes and check-ins keep their owner, and the tab remembers its live room so a
reload rejoins it. The toolkit always mounts its own game room (`ToolkitRoomScope`), never the
canvas hub room that `CanvasCollabProvider` holds above it. Toolkit share links open
`/interview?poker=CODE` directly for teammates, including guests, with an optional `&tool=` that
lands them on the tool the host was using; legacy `/?poker=CODE` links redirect there. A toolkit
link carries only its game room code and no interview invite token. The candidate scorecard itself
stays private on each interviewer's device; only an explicit calibration submit shares the rollup.

When mounted inside a study or interview board, `IdeaBoardToolRail` omits duplicate toolkit session
controls (`SessionButton`/`SessionPanel`) in favor of the unified room identity surfaced through
`CollabInlineCapsule` (inside board/console bars), the right-edge slide-over `CollabHubModal`
dialog sheet (`⌘⇧L`, built on `SidePanel`, merging Overview, Boards & Rooms, Scheduling, Room &
Share, People & Access, Chat & Feed, Comments, and Toolkit & Saved into one entry point), and the
horizontal bottom-center `.idea-collab__bar` micro-pill. `/interviews` and `/interviews/scheduling`
open directly into the same sheet instead of rendering separate intro pages. Standalone
`/interview?poker=` and `/interview?tool=` routes retain their independent `ToolkitRoomScope`
sockets.

In Scheduling, combine search terms across invitees, roles, companies and event titles. Select
**Linked boards** to see bookings with an interview. Status counts and CSV export follow the active filters,
including every matching loaded page.

The stage timer shows the remaining schedule and next stage. Arrow keys move focus through stages,
and Enter selects a stage. In the stage editor, Enter adds a named stage with a whole-minute duration
from 1 to 180. Each schedule supports up to 12 stages.
