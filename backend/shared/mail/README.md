# Outbound mail

Every email the platform sends is rendered here, including plain candidate correspondence. [catalog.go](catalog.go) lists each template and
each concrete message with sample data; the admin console's Templates module reads it live. An
embedded product describes its own messages with `RegisterMessages` from an `init` function: Jobs
registers its notifications, letters, saved-search digest and team invitation from
`../linear-job/backend/internal/jobmail`, so a build without Jobs lists none of them.

## Design system

- **Brand.** The Sampled Line (`docs/brand/README.md`): dark tile, near-white ink, teal and green
  bits. Tokens live in [theme.go](theme.go).
- **Shell.** Top to bottom: the mark, the wordmark and a product breadcrumb ("LinearBits / Learn"),
  then one card — hero, the Sampled Line rule, the message, the signature, and the progress-line
  band — then the app dock (Learn, Practice, Jobs, Help) and the footer.
- **Chrome follows the hero** ([signature.go](signature.go)). The hero picks the breadcrumb, the
  signature, and whether the dock shows. Security, code, billing and alert mail leave the dock out,
  so the one action stands alone. Mail with no hero is internal, with no band, dock or signature.
- **Signatures.** Customer mail defaults to the LinearBits team. Explicit guide signatures remain
  available for callers that request them; security and billing always resolve guides to the team.
- **Learning and careers.** Welcome and lifecycle mail include curated problem recommendations
  with difficulty badges, complexity chips, descriptions, interview focus callouts, and direct
  `/learn/memory/rooms#p/:id` or `/learn/studio?item=:id&focus=problem` links. Four topic sets (`StarterPracticeProblems`,
  `WindowAndGreedyPracticeProblems`, `TreeAndBacktrackingPracticeProblems`, and
  `CycleAndSortPracticeProblems`) keep onboarding and lifecycle mail fresh across steps.
  These are suggestions to practice or revisit, not personalized unfinished assignments. Access
  still depends on the recipient's plan. Reminder and weekly-summary text includes the starter set.
  `practice.go` owns this content; notification and digest templates render it as spaced, rounded
  problem cards. Keep IDs and descriptions aligned with `backend/db/seeds/content_seed.sql`. Account
  and security actions remain focused.
- **Growth and engagement templates.** [templates_growth.go](templates_growth.go) and
  [catalog_growth.go](catalog_growth.go) add seven dedicated customer-engagement templates
  (`feature_spotlight`, `problem_challenge`, `weekly_digest`, `interview_playbook`,
  `milestone_celebration`, `reengagement_spark`, and `product_launch`) with 11 previewable
  campaign messages covering Interview Canvas, Memory Rooms, Visual Replay, Problem Dojo, Linear
  Job, weekly coding challenges, momentum digests, interview playbooks, streak milestones,
  5-minute comeback sparks, and product drops.
- **LinearBits world templates.** [templates_world.go](templates_world.go),
  [components_world.go](components_world.go), and [catalog_world.go](catalog_world.go) add four
  signature templates (`memory_room_tour`, `pattern_similarity`, `character_guide`, and
  `visual_animation_walk`) with eight illustrated campaign messages showcasing handcrafted 1:12
  Memory Room dioramas, Memory Language v3.1 Human Inference blocks (`Visual Paradox` →
  `Constraint Question` → `Invariant Rule` → `Code Mapping`), Code-to-Pattern similarity clusters,
  the Big O City character cast, and frame-by-frame Visual Replay / Complexity Stairs walkthroughs.
  Every growth and world template implements `ListUnsubscribeURL()` for RFC 8058 one-click opt-out.
- **Light and dark.** Light is the base every client renders. Dark mode is layered on with
  `prefers-color-scheme` (Apple Mail, iOS, Outlook for Mac) and `[data-ogsc]`/`[data-ogsb]`
  (Outlook.com). Give every colored element a class from `darkModeCSS`.
  `TestPaletteMeetsTextContrastInBothThemes` holds every text color to WCAG AA in both palettes.
- **Components.** [components.go](components.go) and [components_world.go](components_world.go)
  build the eyebrow chip, headings, callouts, quotes, stat tiles, steps, the capability grid, job
  initials, dark feature showcase cards, terminal-style coding prompt cards, 7-day activity strips,
  clickable quick-start option cards, milestone banners, launch feature cards, handcrafted scene
  illustration plates, v3.1 Human Inference causal cards, Code-to-Pattern similarity clusters,
  Big O City character spotlight and cast roster grids, animation keyframe strips, and bulletproof
  buttons. Buttons ship as a table button for most clients and a VML roundrect for Outlook for
  Windows.
- **Notification blocks.** `NotificationData` carries the generic message. Its optional fields
  (`Preheader`, `Hero`, `Tone`, `Stats`, `Highlights`, `Steps`, `CalloutTitle`/`CalloutBody`,
  `Problems`, `SecondaryURL`, `Capabilities`, `PreferencesURL`, `Reason`, `Signature`) each add or
  change one block, and an empty field adds nothing. In `Message`, a blank line starts a paragraph,
  a `- ` or `1. ` block becomes a list, a block of `> ` lines becomes a quote, `**bold**` and
  `` `code` `` apply safe inline styling after HTML escaping, and URLs become links.
- **Plain-text mail.** `WrapPlainText` infers the layout from the text's shape, so the text part and
  the HTML say the same thing:
  - A `Label:` line over a bare link becomes the button, as does a fact whose value is a link. Only
    the first one does, and only when it points at LinearBits (this deploy's app or a
    `linearbits.com` host). Any other link shows its raw URL in a link panel, so text someone else
    wrote can never wear the branded button.
  - One to three short `Label: value` facts closing a block become stat tiles. "See you at 9:00" is
    not a fact. Internal mail keeps facts in the table.
  - A short, unpunctuated heading of two or more words, over prose, becomes a section label.
    Greetings, names over addresses, and "Thanks" over a signature do not.
  - A closing sign-off (`— LinearBits`, `-- The LinearBits team`, or the `--` separator over a name)
    gives way to the signature row, and the lines after it move to the footer. Mail without a
    signature row keeps its sign-off as written.
  - A closing "… by LinearBits." line becomes small print.

## Art

Heroes, inline handcrafted diorama scene plates, signature avatars, the skyline band, dock icons,
capability icons and the mark are built by
[build-email-art.mjs](../../../web/scripts/generators/build-email-art.mjs) and rasterized under
`web/public/assets/email/<version>/`. Version 5 expands the library to 23 heroes (adding
`similarity`, `characters`, `animation`, and `room`), 8 inline 16:9 handcrafted diorama and
character scene plates (`two-sum-room`, `linked-list-cycle`, `trap-rain-water`, `lca-tree`,
`sliding-window`, `morris-inorder`, `complexity-logn`, `bfs-gigabyte`), and all 11 Big O City
character avatars (`buffer`, `bitty`, `dex`, `leo`, `gigabyte`, `bruno`, `ness`, `link`, `h`,
`quest`, `tya`) alongside the team avatar and progress-line band. Heroes and scene plates are JPEG;
avatars and icons are PNG. The hub serves that directory immutable with
`Cross-Origin-Resource-Policy: cross-origin` (`isEmailArt` in `staticServing.mjs`). Mail references
the rasters only, because Gmail and Outlook strip inline SVG.

```bash
npm --prefix web run build:email-art
```

Never redraw a shipped version in place. Bump `VERSION` in the generator and `EmailArtVersion` in
[art.go](art.go) together, so mail already in inboxes keeps its art. `TestEmailArtFilesExist` pins
every key to a file. Deploy the hub before the backend, or mail sent in between shows broken
images.

## Delivery

- Every send is `multipart/alternative`. The text part is derived from the HTML by
  [textpart.go](textpart.go). `SendPlain` and `SendFrom` with `Text` send the plaintext as the text
  part.
- Template data that implements `ListUnsubscribeURL()` gets the RFC 8058 one-click headers.
  `NotificationData` implements it, so set `UnsubscribeURL` only to an HTTPS link that accepts a POST.
- SMTP messages are RFC 2047 encoded and quoted-printable, with `Date` and `Message-ID` headers.

## Configuration

| Variable | Effect |
| --- | --- |
| `APP_URL` | The deploy's app origin. Every mailed link uses it: action buttons, the logo, Help center, the plain-text footer, and the catalog samples sent by "Send test to me". As a result, development mail links to development and production mail to production. `PUBLIC_APP_URL`, then `APP_BASE_URL`, are fallbacks. |
| `MAIL_ASSET_BASE_URL` | Origin serving `/assets/email/`. Falls back to the app origin, then `https://linearbits.com`. Only HTTPS is accepted, or loopback http for local previews. |
| `MAIL_OPERATOR_NAME` | Optional organization named in the service mail footer. |
| `MAIL_SUPPORT_EMAIL` | Optional public support address included in HTML and plaintext mail. Set `CONTACT_TO_EMAIL` separately for contact form delivery. |
| `MAIL_POSTAL_ADDRESS` | Postal address printed in every footer. CAN-SPAM requires one on the onboarding drip and win-back mail. |

The delivery variables (`RESEND_API_KEY`, `SMTP_*`, `MAIL_DAILY_SEND_MAX`) are listed in
[backend/.env.example](../../.env.example).

## Checks and preview

```bash
cd backend/shared && go test ./mail/
```

`quality_test.go` is the inbox gate. Every catalog sample must stay under Gmail's clip size, and
must have alt text and fixed dimensions on each image, HTTPS-only links and images, a preheader, no
inline SVG and no leftover markers. Drip mail must have an unsubscribe link in both the body and the
footer.

To render every sample at desktop and phone width, with its text part, into one gallery:

```bash
cd backend && go run ./cmd/mailpreview -out /tmp/mail-preview -assets http://localhost:8765 -art ../web/public/assets/email
```

```bash
python3 -m http.server 8765 --directory /tmp/mail-preview
```

## Candidate careers addresses

`CAREERS_MAIL_DOMAIN` selects new candidate addresses (default `careers.linearbits.com`).
`APPLY_MAIL_DOMAIN` remains a receive-only compatibility setting for previous aliases. If an older
configuration supplies an `apply.*` domain, the preferred sender uses the corresponding `careers.*`
domain. The shared transport rejects an explicit `apply.*` From or Reply-To. Transactional mail
uses its independently configured `SMTP_FROM`.

Verify the careers domain for **sending and receiving** in Resend and install the provider-issued
DNS records before deploying this change. Keep the legacy domain's receiving records and signed
webhook active. Do not change the root domain's MX. Both domains use the existing signed
`POST /api/mail/inbound/webhook` route. Public DNS alone does not prove provider verification.

The identity worker and inbox provisioning promote old preferred addresses while retaining their
local parts. Existing employer-site login emails stay unchanged; new sign-ups use the careers
address. Replies and personal forwards reject both platform inbox domains as destinations to avoid
loops. Pending application payloads from `apply.*` are quarantined for delivery review rather than
rewritten under a previously used idempotency key: confirm their provider outcome in the existing
review flow before submitting a fresh application. Confirmed-sent operations still finalize normally.

`candidate_letter` is deliberately an unbranded letter: the application, compose, and reply previews
use the same escaping and line-break renderer as actual employer correspondence. Jobs notifications
and personal-inbox copies use the branded career layout; their catalog entries live in linear-job. The catalog also includes progress summaries,
product updates, all support statuses, referral rewards, feedback digests, and operational alerts.
