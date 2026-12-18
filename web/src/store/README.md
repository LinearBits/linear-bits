# Store layer

Pick the lightest tool that fits the data lifetime:

| Tool                  | Use when                                                                                                         |
| --------------------- | ---------------------------------------------------------------------------------------------------------------- |
| **`createSyncStore`** | Small persisted local state with subscribe/get/set (progress, SRS, prefs). Cross-tab via storage events.         |
| **Zustand**           | Rich client UI state with selectors, actions, and optional middleware (canvas history, workspace slices).        |
| **React context**     | Tree-scoped wiring (auth, catalog, collab) that must remount with providers — not a global bag of mutable state. |

Prefer ports/adapters in `store/study` (or similar) when shell UI should not import persistence modules directly.

`store` sits below `shell` and above `domain` / `content` / `platform`. How a new
learner page is registered lives in [the learner-facing page checklist](../../../docs/EXTENDING.md#checklist-for-a-learner-facing-page).

Workspace `enter*` hops are split by product family: `useLearnFamilyEnters`
(Learn hubs, rooms, maps, dojo) and `useInterviewFamilyEnters` (the interview
console). Billing store/pricing hops stay on `SIMPLE_ROUTES` in
`useAppNavigation`. The chrome sidebar splits the same way: Continue, Library,
and Dock.
