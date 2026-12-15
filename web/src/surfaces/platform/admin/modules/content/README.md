# Content Studio (`/admin/content`)

Content Studio grants and the role model are in
[docs/ADMIN-CONSOLE.md](../../../../../../../docs/ADMIN-CONSOLE.md). This file describes what the
module and its staff-only controls on learner pages do. Article publishing (`/admin/articles`) is in
[articles/README.md](articles/README.md).

## Layout

- **Content Studio → Catalog.** A bounded tree rail beside an editor that takes the rest of the
  width. With nothing selected the editor shows the catalog overview: counts, then Create content
  (guided create and bulk import side by side) for operators with create access. Overview in the
  catalog header goes back there, behind the unsaved-changes guard. Refresh sits once, in the studio
  header.
- Content Studio's Scene Book filters to problems with no published scene, and Plan templates'
  Publish button says why it is disabled.
- **Pages & Docs / Content Studio.** "Duplicate" creates a draft copy at `<slug>-copy` (or
  `-copy-N`) and opens it; the source must be saved first. Content duplication covers reading and
  quiz items; a problem item's content lives on its linked problem and is not copied.

## Admin-only record details

The information button on Memory Room pages, problem room dialogs, admin room cards, and problem
illustration galleries appears only to a signed-in platform owner or delegated admin with Content
Studio view access. It loads on demand through `GET /api/admin/content/metadata`, with a room or
illustration identifier. Where records exist, the panel shows creation, update, status-change, and
indexing times, plus status, editor, version, and source. Indexed room specs can show their source
digest. Uploaded illustration assets can also show the asset's creation time, uploader, dimensions,
byte size, and original name. Static source-authored assets do not have a recorded creation
timestamp; the panel labels it unavailable instead of inventing one.

## Image uploads

Scene Book artwork and lesson image blocks accept a WebP, PNG, or JPEG through the picker, drag and
drop, or paste. The Content Studio edit permission gates the upload API. Images are stored by
content hash and lessons save the portable `/api/learn/scene-images/` URL; the web and native
readers resolve it against their active API origin. Lesson save stays blocked until an in-progress
image upload is serialized into the draft, and a failed upload must be corrected instead of silently
dropping it.

## Video and audio uploads

Lesson blocks accept MP4 or WebM video and MP3, M4A, OGG, or WAV audio. Content Studio edit
permission gates `POST /api/admin/lesson-media`; the raw upload is capped at 50 MiB or the lower
configured media limit. The API checks the declared type, file extension, and file signature before
storing it in the configured media bucket. Lessons save the returned `/uploads/public/` URL and
resolve it against the Pad API origin. Public media responses support byte ranges so video seeking
works; hosted uploads require S3 storage rather than an ephemeral local path.

Lesson video and audio blocks accept MP4 or WebM video and MP3, M4A, OGG, or WAV audio through the
picker, drag and drop, or paste. The same block can use an HTTPS URL. Uploaded files are limited to
50 MiB (or a lower configured server limit), stored in the media object store, and saved as portable
`/uploads/public/` URLs. The reader resolves them against the active Pad API origin; web lessons
play them inline, while native lessons link to the website for playback. The editor previews the
file and blocks lesson save until an in-flight upload is serialized or its failure is corrected.

## Live defaults on learner pages

A signed-in platform owner or admin with Content Studio manage can set a published Memory Room as a
problem's site default directly in the room viewer. The inline action requires a 3–500-character
reason and saves through the audited, version-checked
`POST /api/admin/memory-rooms/{itemId}/{roomId}/default` route. A successful save updates the open
room immediately. Pro members' personal room choices take precedence over the site default; the
viewer labels both choices when they differ.

The problem illustration gallery has a separate **Set platform default** action for its front
illustration and published Scene Book plates. It uses the audited, version-checked
`POST /api/admin/memory-scenes/{problemId}/{sceneId}/set-default` route, then refreshes the
displayed scene. Pro members' personal illustration pins take precedence over the platform choice.
These actions are hidden during impersonation and from view-only operators and legacy editor roles.

## Staff controls and verification on problem pages

Problem mastheads, console problem headers, and problem room dialogs show a shield **Staff
controls** button to the platform owner and to admins with Content Studio view access. Legacy editor
and support roles keep their console reach but do not get these controls, and the verification and
default-room routes refuse them. Its chunk loads only for those staff. View-only admins see state;
Content Studio manage is needed to change it.

- **Verification** marks a problem reviewed and verified, or removes the mark, through
  `PUT /api/admin/problems/{itemId}/verification` (version-checked, audited as
  `problem_verifications`). An optional review note is stored with the record. `GET` on the same
  path returns the reviewer, date, note, and version. The key is the problem's curated item id, so a
  legacy alias id shows and edits the same record.
- **Memory rooms** lists every room in the problem's published art, including unpublished and
  in-review rooms that learners cannot see. Each row can be published or unpublished, or a published
  room can be made the platform default, through the room `/status` and `/default` routes. The
  **Default** chip marks the room a learner with no choice of their own opens, by the learner rules:
  hidden rooms drop out, a pin counts only when exactly one room holds it, and otherwise the art's
  default or the first remaining room stands. A tab keeps the room states it last wrote or read over
  any later mirror fetch. Locally authored depth previews in the room dialog are outside this
  lifecycle and are not listed.
- **Access** is shown to the platform owner only. It switches the problem's own Free/Pro plan
  paywall through `PUT /api/admin/learn/content-access`. Course paywalls and rows sold separately
  are reported without being changed.

Room and access changes need a separate 3–500-character reason, which goes only to the audit log.

Learners see a green **Verified** seal next to verified problem titles, in console headers, and in
library rows. They do not see an unverified mark. The seal reads the public
`GET /api/problem-verifications` mirror (item id and date only). The mirror is fetched the first
time a seal mounts; a failed fetch is retried by a later mount, at most every 30 seconds. Browsers
revalidate it, and the public `GET /api/memory-room-overrides` mirror, on every load; shared caches
may hold either for 60 seconds. `problem_verifications` lives in the learning migration (`004_learning_and_content.sql`). Removing a mark keeps
the row with `verified = false`, so the last reviewer stays on record. Audit snapshots of a
verification omit the reviewer's address, and account erasure clears the reviewer columns.

## Memory rooms and the Memory Language review

Content Studio's Memory Rooms panel offers the private Problem Memory Rooms PDF only to the platform
owner or an `admin` with Content Studio view access. The API independently checks that permission
for every download and refuses impersonated sessions. Clearing a room's plate dots, by
`DELETE /api/admin/memory-rooms/{itemId}/{roomId}/annotations` or by a `PUT` that would leave a
dotted plate with none, needs the content delete permission, which the legacy editor role lacks;
editors still place and move dots. The Memory Language authoring review is also limited to the owner
or a content-granted `admin`: its dated rules, source manuscripts, room specs, and version gallery
are served by `/api/admin/memory-language/review-2026-10-24/*` with a fresh server-side check on
every request. The Learn build excludes the historical public book PDF, manifest, cover, and
diagrams; the public Memory Language route remains a learner quiz path without the full authoring
guide or gallery.

## Catalog rules

- **A full admin may delete the only active memory scene for a problem.** The learner scene catalog
  omits that problem until an admin restores or creates a scene; the retirement and its audit record
  remain transactional and restorable.
- **Content Studio saves are version-checked.** Admin reads of courses, items and problems carry
  `updatedAt`; the editor sends it back as `expectedUpdatedAt` on `PUT`. If someone else saved
  first, nothing is written (409, with the stored item or problem as `current`) and the editor
  offers Reload theirs or Keep mine. A `PUT` without the field is accepted and logged. Topics have
  no revision column yet. Creates refuse an existing id (409) inside their own transaction, so two
  editors creating the same id cannot overwrite each other. Hard-deleting a course or topic answers
  409 while any topic or item under it is unarchived: archive it first. Restoring a course, topic or
  item brings back what its own archive took down (the rows stamped with the same `archived_at`);
  anything archived separately stays archived.
- **Content Studio → Tech skills uses the database after the first edit.** A fresh database serves
  the embedded `tech_skills.json` bootstrap exported from `web/src/content/techSkills/*`.
  Before the first edit, the server copies that catalog to `public.tech_skills` and records the
  bootstrap in `seed_runs`; subsequent reads use the database even if every skill is deleted.
  `/api/admin/tech-skills` lets content editors read and edit the catalog while the public `tech`
  flag is off. The learner page accepts the API catalog as written, including empty fields and
  deletions, and refetches on navigation. Static SEO assets omit per-skill entries because console
  edits can change those URLs without a frontend build. The authored bundle remains a bootstrap
  source for new databases; it does not overwrite an initialized catalog. View access permits
  inspection of skill and category details; create, edit, and delete controls follow their action
  permissions. Creating a category whose id already exists answers 409; editing goes through
  `PUT /api/tech-skills/categories/{id}`.
- **Content Studio → Browse taxonomy owns learner tracks and categories.** Categories store their
  content mode (problems or full curriculum) and completion rule (teach/practice/assess or lesson
  only) alongside sources. A successful browse API response is authoritative, including an empty
  catalog or deleted authored entries. Admin edits appear on the next learner refresh; bundled
  taxonomy is only a fallback when the API is unavailable. View access permits inspection of track
  and category details; create, edit, and delete controls follow their action permissions.
- **Content Studio → Patterns owns the learner pattern cards.** Admin edits, archives, and deletions
  are read from the database on each learner refresh. A deletion remains hidden after the enrichment
  seed runs again, and the authored bundle is used only while the pattern API is unavailable. View
  access permits inspection; creation, editing, and deletion follow their action permissions.
- **Content Studio → Structure → Library order sets the Library's lead rows.** It saves the
  version-checked site-config field `libraryPins` (catalog item ids, at most 100), so saving needs
  Site Config edit. The Library's default _Recommended_ sort lists the pins first, then the rest of
  each pinned problem's family, then every other row with rows the learner can open first and each
  problem's family right behind it. Families are curated in code
  (`web/src/content/problemFamilies.ts`), not in the console. An absent field uses the
  built-in default (Two sum, Two sum II, 3Sum); an empty list pins nothing. On the learner Library
  itself, a company operator with Site Config manage can make a problem the first Recommended pin or
  remove the current lead. The row control reads the latest config version, saves through the same
  API, and refreshes the visible Library order.
- **Content Studio → Catalog creates problem items atomically.** Guided creation and the catalog
  editor use one item request. With `createProblem: true`, the API creates the linked problem and
  item in one database transaction; a failed item write leaves neither row. New items remain drafts
  until published. Operators with Content Studio view access can browse the catalog, item details,
  linked problems, and revision history. Creation, editing, and permanent deletion require their
  respective action permissions.
- **Content Studio → Create imports new catalog rows.** Editors can upload a CSV file or JSON array
  with `type`, `id`, and `title`, plus `courseId` for topics and both `courseId` and `topicId` for
  problems. Optional fields are `summary`, `difficulty` (problems only), `access` (`pro` or `free`,
  problems only; when omitted, Easy problems default to `free` and Medium/Hard default to `pro`, and
  guided create syncs its "Free problem" box with the chosen difficulty until manually toggled), and
  `sortOrder`. Download the CSV template from Create, select one file, review the
  preview, and choose Import. The API accepts 1–100 rows in a 1 MiB request; the file picker caps
  files at 512 KiB. It creates courses, then topics, then linked problem/item pairs in one
  transaction regardless of file order. Existing IDs and invalid placement reject the full file
  without changing content. New problem items remain drafts until published. A network error or
  incomplete success response can hide a committed write, so refresh the catalog before retrying
  that file.
- **Content Studio → Course health checks the active catalog.** A published prerequisite can belong
  to another active course. Bulk publishing orders the selected required drafts by their
  prerequisite links; a prerequisite cycle blocks the batch before any item is published. The API
  checks prerequisite visibility through the same public-item rule learners use, including archived
  parents.
- **Content Studio → Coaching follows learner consent.** The learner can grant progress,
  assessments, reviews, assignments, and coaching notes separately. Educators see assignment and
  note controls only for the matching active scopes; refreshing clears loaded detail and reloads the
  current share. Educators can set assignments to assigned or in progress, while terminal statuses
  belong to the learner.
- **Content Studio → Prerequisite audit reports its sample.** The audit uses attempt outcomes from
  the last 180 days and caps a response at 50,000 learner-item outcomes. The report includes the
  sample size and whether it was truncated; the console marks truncated verdicts as partial. Empty
  edge and suggestion lists are JSON arrays.
- **Content Studio → Calibration needs model metrics.** A connected difficulty model without metrics
  reports unavailable instead of displaying missing values as failed performance. The console
  renders only complete, finite calibration bins and labels an absent baseline comparison unknown.
  Operators can train the difficulty model with `uv run linear-ml-pad train difficulty --source db`
  and connect the service through `LINEAR_ML_PAD_BASE_URL`.
- **Content Studio → Misconceptions counts learners, not attempts.** The API samples one recent
  wrong answer per learner. A cluster and each answer shown in its label or examples need at least
  five learners, so repeated attempts or rare wording cannot expose a learner's answer. Missing
  analytics data returns an error rather than an empty report.
- **Content Studio → Free access shows the fixed v1 policy.** The ordered Free Practice list,
  ten-problem guest window, and empty category rules are frozen with the public preview contract.
  The API reports `editable: false`; the console displays the policy and catalog health without
  offering changes. Reading it (`GET /api/admin/learn/free-set`) needs Content Studio view or Site
  Config manage; the write route stays Site Config manage. The backend rejects writes and reports an
  availability error if it cannot verify which curated problems are public.

Which courses and problems are Pro is edited in Billing Catalog → Content access
([billing/README.md](../billing/README.md#content-access)); Content Studio shows _Pro paywalls_ only
to the owner.
