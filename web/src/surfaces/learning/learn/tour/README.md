# Walkthrough and page tours

Coach marks over the real UI: a dim over the page, a spotlight cut out around
one element, and a card beside it. Two kinds share one engine and one overlay:

- **The first-run walkthrough** — once per browser, eleven steps across two
  screens: My Learning, then the Memory House foyer, then a room.
- **Page tours** — two to six steps on one screen, shown the first time a
  signed-in learner lands on it: Library, the problem page, Practice, BigO City,
  Collaboration, Certifications, My Scratch, Analytics, Mind maps, the Dojo,
  the Tech Encyclopedia, Jobs and Profile. `Help → Tour this page` runs the current
  screen's tour on demand.

It is a sibling of the welcome dock (`web/src/surfaces/account/onboarding/dock/`), not a
replacement. The dock is the cold visitor's onboarding: a non-modal card on the
free room (Two Sum) that rings the problem page's anchors without dimming
anything. This runs afterwards, inside the app, and teaches the shape of a
console the learner is now standing in. The one point of contact is
`setWelcomeDockActive` in `tourStore.ts`: an automatic page tour holds off while
the dock is up, and steps aside if it was already running; the dock also marks
the problem page's tour seen, so closing it does not start a second tour.

## Files

| File                    | Owns                                                                     |
| ----------------------- | ------------------------------------------------------------------------ |
| `tourAnchors.ts`        | The `data-tour` contract — anchor ids, the attribute helper, the lookup. |
| `tourScript.ts`         | The steps: route, anchor, side, copy. Content only.                      |
| `tourPlacement.ts`      | Pure geometry — spotlight box, card placement, scroll target.            |
| `useAnchorRect.ts`      | Resolves an anchor to a live rect and keeps it there.                    |
| `useTourRun.ts`         | The state machine: index, route hand-off, skip-on-missing.               |
| `TourOverlay.tsx`       | The dim, the spotlight, the card. Presentational.                        |
| `LearnFirstRunTour.tsx` | Decides whether the walkthrough runs at all.                             |
| `tourSurface.ts`        | Leaf: route + studio hub → screen id, and which screens have a tour.     |
| `pages/*Anchors.ts`     | One screen's anchor ids, spread into `TOUR_ANCHORS`.                     |
| `pages/*Tour.ts`        | One screen's steps.                                                      |
| `pageTours.ts`          | The page tour registry — imported only by the host.                      |
| `PageTourHost.tsx`      | Decides whether, and which, page tour runs.                              |
| `LearnTours.tsx`        | The lazy chunk `App.tsx` mounts: both hosts.                             |
| `tourState.ts`          | Seen flags and the page-tour mute (`LEARN_TOUR_SEEN`, `LEARN_PAGE_*`).   |
| `tourStore.ts`          | Replay / page-tour requests, walkthrough + welcome-dock bits (leaf).     |

## Pointing a step at something

Spread one attribute onto an element the surface already renders:

```tsx
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';

<section {...tourAnchor(TOUR_ANCHORS.learnToday)}>
```

`LearnWidget` takes it through `dataAttrs` instead, which is why the dashboard
widgets needed no markup change at all.

That attribute is the entire coupling. No page component imports the tour, and
the tour imports no page component — so an anchor is greppable from both ends,
which a CSS-class selector is not.

Anchors are advisory, and missing ones are handled at two scales.

A step that is merely absent — widget self-hid, drawer closed, flag off — is
skipped after ~1.5s, in the direction of travel. Back does not wait: it passes
over earlier steps on the same screen whose anchor is not showing, and a step on
another screen still navigates there first. Adding a step for a surface that
only sometimes exists is therefore safe.

A step that _opens a screen_ gets a much longer budget (~9s), because its anchor
has to outlast a navigation: `/memory-rooms` settles its entitlement, paints a
placeholder, and only then fetches a ~200 KB content chunk. The first Memory
House step is the foyer; advancing to the room writes `#p/{taste-window door}`
so the stage / key / house / walk anchors can mount. If that first anchor never
arrives, the whole leg is dropped at once rather than one timeout at a time —
otherwise the page would sit dimmed for the sum of every step on a screen the
learner turns out not to have.

While an anchor is resolving the card rests in the middle of the screen and then
glides onto its target. It is never hidden: a learner mid-navigation should be
reading the next step, not watching a dimmed page with nothing on it.

## When it runs

Auto-start needs all four: the learner is on `/learn`, the dashboard is actually
rendering (not the sign-in wall), `isFirstRunLearner` is true, and this browser
has no seen flag. Ending the run for ANY reason — finished, skipped, closed —
writes the flag, so a dismissal is permanent.

`Help → Replay walkthrough` calls `requestLearnTourReplay()` and navigates to
`/learn`. A replay ignores both the seen flag and the first-run predicate.

`App.tsx` mounts the overlay lazily and only on a screen with something to show,
so a browser that has been through everything it visits fetches nothing.

### Page tours

A page tour never changes screen; leaving it ends the run. It auto-starts once
per screen per browser, and only when all hold: the learner is signed in (same
predicate as the walkthrough), neither the walkthrough nor the welcome dock is
on screen, page tours are not muted, no `aria-modal` dialog is open, and the opening step's anchor is in
the DOM. The host polls for that anchor for ~12s and then lets ~0.6s of layout
settle before dimming, so a screen still loading — or showing a sign-in or plan
wall — is never toured, and its seen flag is not burned.

Any ending marks the screen seen except `unavailable` (the opening anchor never
arrived). The first automatic card offers "Don't show page tours", which mutes
every automatic page tour on this browser; `Help → Tour this page` still works,
for guests too, and ignores the seen flag and the mute. A request waits ~2.5s for
the opening anchor and otherwise says so in a toast rather than dimming a view
that has nothing to point at (a guest preview, a locked page, a problem on Run).

A screen shows only part of itself at a time — one Profile tab, Jobs Home versus
a Jobs section — so a page tour may list steps for parts that are not on screen.
Next goes straight to the next step whose anchor is rendered, and the card says
Done when none is left. `findTourAnchor` only counts elements that pass
`checkVisibility()`, so anchors under `hidden` or `display: none` need no guard
at the call site.

`tourSurfaceOf` splits `/learn/studio` into the screens it really shows:
`library` (hub `gallery`), `problem` (a focused problem — not a lesson or quiz,
which set the same focus flag), and `plans` (the studio's Practice hub, same
screen as `/learn/plans`).

## Adding a step

1. Add an anchor id to `TOUR_ANCHORS` (walkthrough) or the screen's
   `pages/*Anchors.ts` (page tour), and spread `tourAnchor(...)` on the target.
2. Add the step to `LEARN_FIRST_RUN_TOUR`, keeping each route contiguous —
   `tourScript.test.ts` fails a script that bounces between screens — or to the
   screen's `pages/*Tour.ts`, whose first step must be anchored.
3. Body copy is an array of plain strings. The overlay renders text nodes, so
   markup in a step is a test failure, not an escaping bug.

## Adding a page tour

1. Add the screen to `PAGE_TOUR_SURFACES` (`tourSurface.ts`), mapping it in
   `tourSurfaceOf` if it is a studio hub state rather than a route.
2. Add `pages/<screen>Anchors.ts` + `pages/<screen>Tour.ts`, spread the anchors
   into `TOUR_ANCHORS`, and list the tour in `PAGE_TOURS` in the same order —
   `pageTours.test.ts` fails a drift either way.
3. Pick an opening element that renders whenever the screen's real content
   does, not a skeleton and not data-dependent; later steps may be conditional,
   since a missing anchor is skipped.

## Analytics

Deliberately not wired. `track.ts` is a closed event set with a per-event
parameter allowlist, and widening it is a decision about the funnel, not about
this overlay. The seam is `useTourRun` — step changes and `onEnd(reason)` are
the two places an event belongs.
