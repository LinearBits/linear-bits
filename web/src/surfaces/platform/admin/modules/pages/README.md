# Pages & Docs (`/admin/pages`)

Console access rules are in [docs/ADMIN-CONSOLE.md](../../../../../../../docs/ADMIN-CONSOLE.md).
This module edits published help and marketing pages; the engineering handbook is the separate
[Docs](../docs/README.md) module.

- **Pages & Docs.** A full-height library (search, All/Live/Draft, one row per page with its slug);
  New opens the create form in the library, and an empty library opens it by itself. The open page
  keeps its actions (Details, Duplicate, Delete, View live, Publish/Unpublish, Save) in a header
  above the fields; the block outline and block fields sit in a right column from `xl`, below the
  page under that, with Edit blocks / Back to page to jump between them.
- **Start from** in the create form picks one of the page templates in `pageTemplates.ts`, or a headline
  only. It fills the new page and never the open one, and creating still asks before it drops unsaved
  edits. Text in `[[double brackets]]` is for the editor to replace; Publish lists what is left.
- Pages & Docs has a Details button for the open page (id, timestamps, public URL, block count,
  landing-hero use).
- **Duplicate** works as in Content Studio; see
  [Content Studio](../content/README.md#layout).
- Export CSV of the listed rows follows the console-wide rule in
  [the console shell README](../../README.md#exports).

Linear Apps Admin opens the Learn Pages & Docs editor, where page drafts and publishing are managed.
