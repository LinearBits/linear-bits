# 3D Rooms Studio and Animation Hub

The room scenes the studio draws live in
[`packages/rooms-3d`](../../../../../packages/rooms-3d/README.md).

Outside Quest, the index can limit the search to the selected floor and choose a random matching room. Previous match and Next match step through the filtered index. Clear filters restores the whole index and focuses search. Home and End focus the first or last matching room. Press / to open the search field.

Learn also owns the 3D Rooms Studio in `web/src/surfaces/learning/rooms-studio/` while Animation Hub
lives in `extensions/animation-hub/` (`/learn/animation-hub`, development builds only, and only for
accounts that can open the admin console; everyone else gets a 404). The five Linear Memory palaces (78
rooms) are stored as per-world files in `packages/rooms-3d/src/data/`, and the studio is open
without an account. World and map selections preserve the previously displayed room in browser
history. Next and Previous replace the current room entry. Authored room implementations live under
`rooms/` and register through `rooms/index.ts`. All 24 Algorithms House rooms have isolated folders
with their original animated anchors, and Algorithms Quest reuses those anchors. All twelve Data
Structures Cabin rooms also have isolated folders with their original animated anchors. Both Graph
Manor rooms also have isolated anchors. All sixteen Big O City districts own their original anchor
code and its cast within `packages/rooms-3d/src/big-o-city/`; the standalone city in
`../linear-memory-language/city` builds the same scenes from that source. All twelve original furniture
kits, reusable scene primitives, palace-derived placement helpers, and shell live under
`packages/rooms-3d/src/shared/`. Every room renders its original anchor inside its original
archetype kit. One `RoomScene` (`packages/rooms-3d/src/RoomScene.tsx`) draws the rooms for both
Rooms Studio and Big O City (`/learn/memory/city`) in one pooled WebGL canvas. Each host passes its
rooms, its class names, and an `onReady` callback; Rooms Studio counts `room_3d_activated` from it,
and Big O City pauses motion while its page is hidden or scrolled away. A room that fails to load
shows "This room could not be loaded.", and a renderer that cannot be created shows "This device
could not draw the 3D room." followed by the host's fallback (the room guide or the district guide);
choosing another room tries again. The room route follows Learn's flag independently of the legacy
Memory House flag. Both studios load through separate lazy routes. The legacy Memory deployment
remains until traffic and links can be cut over. Learn
does not import its source.
