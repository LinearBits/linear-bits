# Templates (`/admin/templates`)

Console access rules are in [docs/ADMIN-CONSOLE.md](../../../../../../../docs/ADMIN-CONSOLE.md).

- **Templates.** "Send test to me" mails the rendered sample, subject prefixed `[Test]`, only to the
  signed-in operator's own address; one per 15 seconds; Templates manage; audited. The test send
  includes the derived plain-text part. The design system, art pipeline and local preview gallery
  are described in [backend/shared/mail/README.md](../../../../../../../backend/shared/mail/README.md).
  Practice plan templates link to Content Studio's Plan templates section. Compiled memory-scene
  starters have no in-console editor.
- **In-app groups.** Every set of built-in templates people can pick from is listed in
  `inAppTemplates.ts` and its `inAppTemplates*.ts` parts, by id. `inAppTemplates.test.ts` compares
  each list with the module it describes, so adding a template there means adding its id here.
