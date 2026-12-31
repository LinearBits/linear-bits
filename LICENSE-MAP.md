# License map

Linear Bits LLC operates LinearBits. See [NOTICE](NOTICE) for copyright attribution, the [Contributor Assignment Agreement](CLA.md) for contributions and [commercial licensing](COMMERCIAL-LICENSE.md) for separate permissions.

## Application code

[BUSL-1.1](LICENSE) covers this version of the first-party application software that Linear Bits LLC has authority to license. The application includes the Go API, database logic, web client and premium features in `backend/` and `web/`. Independent regression tools in `backend/regression/` and web tooling in `web/scripts/` retain their separate terms. The Canvas rules below also cover the specified tests.

Exclude [Canvas](#canvas), separately licensed files and packages, creative and educational content, data, brand assets, third-party material and contributions for which the licensor lacks the necessary rights. Apply those materials’ own terms, including any applicable terms for embedded or generated material. Where rights are unresolved, obtain clearance before distribution.

The additional production permission is limited to personal noncommercial study and the specified no-fee nonprofit classes. Other production uses require independent permission before conversion. For each version the change to [AGPL-3.0-only](LICENSE-AGPL) occurs on the earlier of December 15, 2030 and four years from first public distribution of that version under BSL. See [commercial licensing](COMMERCIAL-LICENSE.md) and [earlier grants](#earlier-grants).

## Software, content and other materials

The [designated Canvas paths](#canvas) use the [proprietary Canvas license](LICENSE-CANVAS.md). These paths include parts of the interview and collaboration features. The table below identifies the licenses for other software and materials. Access to a hosted service or paid plan is separate from the right to use the source code. Earlier grants and specific file or package licenses remain in effect. Third-party materials keep their own terms.

| Files | License |
| --- | --- |
| First-party application software as [defined above](#application-code) | [BUSL-1.1](LICENSE) |
| First-party software outside that scope, except separately licensed material and Canvas, including `extensions/`, `ml/`, `linear-services/workers/`, `packages/anim-animations/`, `packages/recording-tools/`, documentation tooling and independent tests | [AGPL-3.0-or-later](LICENSE-AGPL) with the applicable [notices](NOTICE) |
| `packages/anim-runtime/`, `packages/arch-tools/`, `packages/block-editor/`, `packages/code-puzzle/`, `packages/credentials-contracts/`, `packages/design/`, `packages/draft-editor/`, `packages/realtime/`, `packages/rooms-3d/`, `packages/sdk/`, `packages/shared/`, `packages/shell-kit/`, `packages/typealong/` | `MIT`, per each package's `LICENSE`, so extension and course authors can build on them freely |
| Lesson content: `web/src/content/`, `web/content/`, and data built from sibling [LinearBits Courses](https://github.com/LinearBits/linear-courses) & [Tech Encyclopedia](https://github.com/LinearBits/linear-encyclopedia) | [`CC-BY-NC-SA-4.0`](LICENSE-CONTENT.md) |
| Artwork: `web/public/assets/` (except its `fonts/`), `web/public/articles/`, `web/public/catalog/`, `web/public/og/`, `web/public/default-images/`, and every image, audio, video or 3D model file (`.png`, `.jpg`, `.jpeg`, `.webp`, `.avif`, `.gif`, `.mp3`, `.mp4`, `.wav`, `.glb`, `.gltf`) outside the third-party paths below | [`CC-BY-NC-ND-4.0`](LICENSE-CONTENT.md) |
| Brand: `docs/brand/`, `web/public/brand-mark.svg`, `web/public/favicon.*`, `web/public/apple-touch-icon.png`, `web/public/og-image.*` | All rights reserved; see [TRADEMARKS.md](TRADEMARKS.md) |
| Third-party: `web/public/THIRD-PARTY-NOTICES.txt`, `web/public/logos/`, `web/src/components/shared/company-logos/`, `web/public/product-images/`, `web/public/fonts/`, `web/public/assets/fonts/`, `web/public/erp-apps/price-tags/fonts/`, `web/scripts/data/company-interviews/`, `ml/services/voice/licenses/`, any file recorded in a sources or credits manifest, and all npm, Go and Python dependencies | Their own terms; see [ATTRIBUTIONS.md](ATTRIBUTIONS.md) and the notices beside them |

A file-level SPDX header or notice overrides this table for that file. Files generated from the [Memory Language](https://github.com/LinearBits/linear-memory-language) sources carry that repository's content and artwork licenses.

## Canvas

The [Canvas license](LICENSE-CANVAS.md) covers first-party implementations in the paths below. A trailing slash includes descendants. An asterisk matches within one path segment. Preserve earlier grants and independent third-party and package licenses. These designations apply only to rights the licensor controls.

| License | Component | Paths |
| --- | --- | --- |
| Canvas | Workspace and live editing | `web/src/surfaces/collaboration/canvas/`, `web/src/surfaces/collaboration/board/`, `web/src/surfaces/collaboration/collab/`, `web/src/surfaces/collaboration/realtime/`, `web/src/modules/learning/learn-collab/` |
| Canvas | Interviews, study boards, ideas, sharing, presentations and whiteboards | `web/src/surfaces/career/interview/`, `web/src/lib/interview/`, `web/src/store/interview/`, `web/src/hooks/interviewSession*`, `web/src/hooks/useInterviewBoardLimitPrompt*`, `web/src/shell/prefetchInterviewBoard*`, `web/src/store/workspace/useInterviewFamilyEnters*` |
| Canvas | Layout, history and session state | `web/src/lib/canvas/`, `web/src/store/canvas/`, `web/src/store/canvas-layout/`, `web/src/lib/session/subdocProtocol*`, `web/src/lib/session/systemDesignElement*`, `web/src/lib/session/workspaceBridge*`, `web/src/components/shared/canvas-console.css` |
| Canvas | Launch links and navigation | `web/src/lib/navigation/ideaBoardInbox*`, `web/src/lib/navigation/openInterviewCanvas*`, `web/src/lib/navigation/problemCanvasUrl*`, `web/src/surfaces/learning/learn/tour/pages/collaboration*` |
| Canvas | Problem studio and personal study canvas | `web/src/surfaces/learning/learn/studio/canvas/`, `web/src/surfaces/learning/learn/studio/CollabCodeStudio*`, `web/src/surfaces/learning/learn/studio/collab-code-studio.css`, `web/src/surfaces/learning/learn/studio/chrome/studioCanvasToolsStore*`, `web/src/surfaces/learning/learn/studio/visibility/useInterviewVisibility*`, `web/src/surfaces/learning/learn/studio/components/typealong/TypeAlongSessionCanvas*` |
| Canvas | Hub, scratch and panel integrations | `web/src/surfaces/learning/learn/hub/*Canvas*`, `web/src/surfaces/learning/learn/scratch/workspace/ScratchWhiteboardWorkspace*`, `web/src/surfaces/learning/panels/CollabCodePanelNode*`, `web/src/surfaces/learning/panels/visualize/WhiteboardPanelBody*`, `web/src/surfaces/learning/panels/visualize/BoardCoachStrip*` |
| Canvas | Problem board tools and layout | `web/src/surfaces/learning/panels/problem/OpenProblemCanvasLink*`, `web/src/surfaces/learning/panels/problem/ProblemCanvasMenu*`, `web/src/surfaces/learning/panels/problem/problemCanvasMenu*`, `web/src/surfaces/learning/panels/problem/studioCanvasBodies*`, `web/src/surfaces/learning/panels/problem/DesignBoardBody*`, `web/src/surfaces/learning/panels/problem/designBoardTabs*`, `web/src/surfaces/learning/panels/problem/studioSplitLayout*`, `web/src/surfaces/learning/panels/problem/MemorySceneCardCreatorCanvas*` |
| Canvas | Administration | `web/src/surfaces/platform/admin/shell/console/AdminConsoleCanvas*` |
| Canvas | Board persistence, versions, session lifecycle and relay | `backend/internal/domains/collab/`, `backend/internal/domains/career/interview/`, `backend/internal/domains/learning/problemcanvas/`, `backend/internal/app/subsystem_collab_career*`, `linear-services/hocuspocus/` |
| Canvas | Schema, queries and generated database adapters | `backend/db/migrations/007_collab_and_interviews.sql`, `backend/db/queries/canvases.sql`, `backend/db/queries/problem_canvases.sql`, `backend/db/queries/interview.sql`, `backend/internal/platform/database/postgres/canvases.sql.go`, `backend/internal/platform/database/postgres/problem_canvases.sql.go`, `backend/internal/platform/database/postgres/interview.sql.go` |
| Canvas | Product tests and scenarios | `backend/regression/04-collaboration/`, `backend/regression/90-contract-surface/canvas/`, `backend/regression/90-contract-surface/collab/`, `backend/regression/90-contract-surface/interview/`, `backend/regression/90-contract-surface/problemcanvas/`, `backend/regression/07-platform/*collab*`, `web/scripts/smoke/workflow-audit/collabClient*`, `web/scripts/smoke/workflow-audit/steps/collab*` |

## Combined builds

Public source visibility does not authorize combined commercial builds. A BSL grant cannot supply missing rights in AGPL dependencies or Canvas. Check separate permissions for the combined work, including any embedded code and corresponding source. A distribution containing Canvas requires separate permission covering all affected components. For an open-source release, exclude the proprietary implementations, establish an open-source grant for any BSL material and verify the source history, build inputs and packaged output.

The [AGPL](LICENSE-AGPL) applies to the covered program as a whole. Preserve notices and provide the required corresponding source when distributing a build. If you modify the program and users interact with it remotely, offer them the corresponding source of your version under section 13. See [commercial licensing](COMMERCIAL-LICENSE.md#combined-editions) for separate agreements.

Check the terms of embedded ERP and Jobs components, extensions, sibling repositories, generated catalogs and other build inputs before distribution. Use compatible material, replace restricted assets or obtain the necessary permissions.

## Mixed files and generated catalogs

Software terms apply to executable logic such as loaders and rendering code. Content terms apply to the designated teaching text and artwork. A TypeScript wrapper, SQL migration or compiled bundle may contain both. Preserve source versions, attributions and prior permissions, including those for the earlier AGPL course release at `linear-courses` revision `a207251e1c9d88586f67e4f0a845647702651ae8`.

## Earlier grants

Earlier private and pre-BSL revisions of LinearBits carried AGPL-3.0-or-later terms for covered software (and an initial revision included Canvas under AGPL-3.0-or-later before Canvas was designated separately). Anyone who lawfully received material under an earlier grant keeps those rights subject to its conditions. Check the exact material, version and notice. A new label does not cancel earlier permissions or extend them to new code.

The [AGPL text](LICENSE-AGPL) serves two purposes. Existing AGPL-3.0-or-later components retain the option to use a later version and the applicable [section 7 notices](NOTICE). BSL conversion grants AGPL-3.0-only for the covered version. The earlier attribution terms do not attach by default to that conversion.
