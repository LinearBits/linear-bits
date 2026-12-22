# Workspace canvas

The React Flow workspace canvas (`surfaces/collaboration/canvas/CanvasStage.tsx`) shares its graph through the same
room document. Saved canvas creation checks the 500-canvas account limit under a per-owner
transaction lock, so concurrent saves cannot exceed it. Its wires (`edges/RemovableEdge.tsx`) take
per-edge overrides from React Flow's
`EdgeToolbar` (route incl. floating, colour, dash, arrowheads, motion, label; `lib/canvas/edgeAppearance.ts`),
kept in edge `data` and covered by `docSignature`, so a restyle publishes like any other edit. The wire
format strips each viewer's `selected` flag (`sharedEdge`, `mergeRemoteEdges`); selected edges ride the
presence selection list as `edge:<id>` and glow in the peer's colour, and a wire being dragged streams
as the `connect` presence op (`ConnectionPresenceBridge.tsx`, drawn by `CanvasCollabOverlays`); the
relay hub lists it as presence (`backend/realtime/hub/viewonly.go`), so a new presence kind needs both.
Toolbar edits are undo steps (`useCanvasHistory` signs edge ports and appearance); the toolbar opens on
a single selected wire and never while presenting. A wire
dropped on empty canvas opens the add menu there and wires the picked panel
(`useConnectDropToCreate.ts`); "Remove, keep connections" bridges a panel's feeders to what it fed
(`useRemoveNodeKeepingFlow.ts`).

The `UnifiedRightSidebar` uses the shared flush right-edge dock (`components/shared/canvasEdgeDock/`):
collapsed to a single vertically-centered edge pill button that peeks open on mouse hover (140ms dwell,
260ms close grace, focus-safe) and pins docked on click or `⌘]`, resizable and persisted. It renders six
canvas-focused tabs (`Tools`, `Canvas`, `Inspect`, `Layers`, `Live`, `Info`), adding zoom/fit/minimap/grid-spacing
controls (`canvasPrefs.ts`), searchable layers with bulk align/distribute, live peer follow/chat/ping/comments
feed, and searchable shortcuts + health stats. Live room management, overview/onboarding, saved boards & rooms,
scheduling, peer follow, room chat/@mentions, pinned comment threads, and the Session Toolkit continue to live
in the unified `CollabHubModal` (`⌘⇧L`) triggered via `CollabInlineCapsule` / `CollabHeaderCapsule` and the
spatial live-only `LiveStageMicroPill` (embedded inside the stage, portaled reactions popover, real viewport
center pings/reactions). Cross-surface route presence rides the `location` presence kind
(paired in `collabProtocol.ts` and `backend/realtime/hub/viewonly.go`).
