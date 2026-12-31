# App navigation

The Learn landing lives at `/` for guests and members. Legacy `/home` links redirect there with their query and fragment. The company showcase remains at `/company`.


`web/src/lib/navigation/` owns learner URL state: the route manifest's generated tables
(`routeDefs.ts`, `routeManifest.generated.ts`), `appRoute.ts`, and the overlay helpers. Adding a page
is described in [the architecture](../../../../docs/ARCHITECTURE.md#adding-a-learner-facing-feature).

## Holding Back and Forward

A view with unsaved edits holds the browser's Back and Forward with `onBackForward`
(`backForwardGate.ts`), never with its own `popstate` listener: Chrome runs those in the order they
were added, so the router would leave the view first.

## URL-backed overlays

Dialogs and drawers keep their open state in the query string through
`src/lib/navigation/overlayRoute.ts`. A refresh or a shared link reopens them, and browser Back
closes the top one before it leaves the page. The hash belongs to the page (`#p/{id}`, `#g/{game}`,
`#plan/{id}`), so an overlay never writes it.

- `openOverlay(key, value)` pushes one history entry. `closeOverlay(key)` removes the key in place
  and pops that entry. It returns `true` when it did, so a navigation made in the same tick should
  replace instead of push. Closing a deep-linked overlay only rewrites the current entry.
  `updateOverlay` changes an open overlay's inside (a tab, a plate, a level) without adding an
  entry.
- The keys live in `src/lib/navigation/shareQuery.ts`. `PAGE_OVERLAY_KEYS` (`anim`, `animv`,
  `memroom`, `plate`, `similar`, `scribble`, `quiz`, `scene`, `house`, `extdrawer`) belong to the
  page that opened them and are dropped when the learner moves to another page. `GLOBAL_OVERLAY_KEYS` (`scratch`, `game`,
  `level`, `settings`) carry across pages, including links followed through `navigateToAppUrl`.
  Closing an overlay also removes its companion keys (`animv`, `plate`, `level`, and a room's
  Spatial `quiz`).
- The tab strip remembers each tab's page without its overlays, so returning to a tab never reopens
  a dialog that was open when the learner left.
- When several components can show the same overlay (a masthead button and a launcher inside a
  dialog), each reads its state with `useOverlayClaim(key, id)`, and only the most recently mounted
  one opens it. The `follow` option decides what happens when the owner's id changes while the
  overlay is open: the overlay either moves to the new id (paging the studio with a memory room
  open) or closes.
- Overlays whose state lives in a store sync both ways with a small hook instead of a claim:
  `useDojoDialogUrlSync` for the Game Dojo dialog and `useQuickScratchUrlSync` for Quick Scratch.
  The Dojo hub keeps the open session when its level hash changes. A signed-in Game Dojo launch
  waits for the initial progress read before choosing an unlocked level, with local play available
  after a failed read.

A new overlay adds its key to one of those lists and opens and closes only through these helpers.
`writeAppUrl` drops the page filters in `ROUTE_QUERY_KEYS` on every navigation, so a nav click
resets them. A page that keeps a filter across refreshes (for example `q`, `tag`, and `sort` on
`/learn/scratch`) writes it itself with `replaceAppUrl`.

## Page hashes

BigO City uses `#c/{characterId}` for its character viewer. Opening a portrait or following a
character link brings the viewer into focus and into the viewport. Returning to the gallery
restores focus to the portrait that opened it when there is one. Section anchors still scroll
to their own targets.

The retired Code to Pattern links at `/code-to-pattern` and `/learn/memory/code-to-pattern` redirect to the Memory dashboard at `/learn/memory`.
